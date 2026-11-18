-- Accounting periods, expenses, meals, payments, deposits, to-buy list,
-- starting balances and finalize snapshots. Rules: docs/02-accounting-model.md.

create type public.period_status as enum ('open', 'review', 'finalized');
create type public.category_kind as enum ('fixed', 'electricity', 'grocery', 'other');
create type public.allocation_method as enum
  ('equal', 'fixed_amount', 'percentage', 'meal_pool', 'period_equal');
create type public.payer_type as enum ('member', 'fund', 'unpaid');
create type public.payment_kind as enum ('contribution', 'settlement', 'fund_payout');
create type public.payment_method as enum ('cash', 'bkash', 'nagad', 'bank', 'other');
create type public.payment_status as enum ('pending', 'confirmed', 'rejected');
create type public.shopping_status as enum ('open', 'bought', 'cancelled');

-- Upper bound for any single amount: ৳1 000 000 000 (in poisha). Catches typos
-- and keeps every sum far inside JavaScript's safe-integer range.
create domain public.poisha as bigint check (value between 0 and 100000000000);

-- ---------------------------------------------------------------------------
-- Periods
-- ---------------------------------------------------------------------------

create table public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  month date not null check (extract(day from month) = 1),
  status public.period_status not null default 'open',
  -- bumped on every change to a record in this period; finalize checks it
  revision bigint not null default 0,
  finalized_at timestamptz,
  finalized_by uuid references auth.users (id),
  reopen_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, month),
  unique (household_id, id),
  check ((status = 'finalized') = (finalized_at is not null))
);

-- Who shares costs in a period, snapshotted when the period is created.
-- weight = share of "equal" splits (1 each; no pro-rating, see accounting model §3).
create table public.period_members (
  period_id uuid not null,
  household_id uuid not null,
  member_id uuid not null,
  weight integer not null default 1 check (weight > 0),
  primary key (period_id, member_id),
  foreign key (household_id, period_id) references public.accounting_periods (household_id, id),
  foreign key (household_id, member_id) references public.household_members (household_id, id)
);

-- ---------------------------------------------------------------------------
-- Categories and recurring bills
-- ---------------------------------------------------------------------------

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  name text not null check (length(btrim(name)) between 1 and 60),
  kind public.category_kind not null,
  in_meal_pool boolean not null default false,
  active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, name),
  unique (household_id, id),
  check (not in_meal_pool or kind in ('grocery', 'other'))
);

create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  category_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  expected_amount public.poisha not null check (expected_amount > 0),
  due_day smallint not null check (due_day between 1 and 28),
  interval_months smallint not null default 1 check (interval_months between 1 and 12),
  active boolean not null default true,
  notes text check (length(notes) <= 500),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, category_id) references public.expense_categories (household_id, id)
);

-- Allocation rule history. A month's bill copies (snapshots) the rule in force,
-- so editing a rule never changes past months.
create table public.recurring_expense_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  recurring_expense_id uuid not null,
  effective_from date not null check (extract(day from effective_from) = 1),
  method public.allocation_method not null
    check (method in ('equal', 'fixed_amount', 'percentage')),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  unique (recurring_expense_id, effective_from),
  unique (household_id, id),
  foreign key (household_id, recurring_expense_id)
    references public.recurring_expenses (household_id, id) on delete cascade
);

create table public.recurring_expense_rule_shares (
  rule_id uuid not null,
  household_id uuid not null,
  member_id uuid not null,
  amount public.poisha,
  basis_points integer check (basis_points between 0 and 10000),
  primary key (rule_id, member_id),
  foreign key (household_id, rule_id)
    references public.recurring_expense_rules (household_id, id) on delete cascade,
  foreign key (household_id, member_id) references public.household_members (household_id, id),
  check ((amount is null) <> (basis_points is null))
);

-- ---------------------------------------------------------------------------
-- Expenses (bills, electricity recharges, groceries, everything else)
-- ---------------------------------------------------------------------------

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  period_id uuid not null, -- set by trigger from expense_date
  category_id uuid not null,
  recurring_expense_id uuid,
  description text not null default '' check (length(description) <= 200),
  amount public.poisha not null check (amount > 0),
  -- decides the period. For bills: the date it is due/paid (accounting model §3)
  expense_date date not null,
  due_date date,
  -- label only: "Rent for October" counted in November
  for_month date check (extract(day from for_month) = 1),
  payer_type public.payer_type not null,
  paid_by_member_id uuid,
  paid_on date,
  allocation_method public.allocation_method not null,
  -- a fixed-amount bill whose actual amount differs from the rule; blocks finalize
  needs_allocation boolean not null default false,
  reference text check (length(reference) <= 100),
  notes text check (length(notes) <= 500),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references auth.users (id),
  void_reason text check (length(void_reason) <= 200),
  unique (household_id, id),
  foreign key (household_id, period_id) references public.accounting_periods (household_id, id),
  foreign key (household_id, category_id) references public.expense_categories (household_id, id),
  foreign key (household_id, recurring_expense_id)
    references public.recurring_expenses (household_id, id),
  foreign key (household_id, paid_by_member_id)
    references public.household_members (household_id, id),
  check ((payer_type = 'member') = (paid_by_member_id is not null)),
  check ((payer_type = 'unpaid') = (paid_on is null)),
  check ((voided_at is null) = (void_reason is null)),
  check ((voided_at is null) = (voided_by is null)),
  check (not needs_allocation
         or (allocation_method = 'fixed_amount' and recurring_expense_id is not null))
);

create unique index expenses_one_bill_per_period
  on public.expenses (recurring_expense_id, period_id)
  where recurring_expense_id is not null and voided_at is null;
create index expenses_household_period on public.expenses (household_id, period_id);

create table public.expense_allocations (
  expense_id uuid not null,
  household_id uuid not null,
  member_id uuid not null,
  amount public.poisha not null,
  -- the input that produced it (1 for equal, basis points, or the typed amount)
  weight bigint not null check (weight >= 0),
  primary key (expense_id, member_id),
  foreign key (household_id, expense_id) references public.expenses (household_id, id),
  foreign key (household_id, member_id) references public.household_members (household_id, id)
);

-- ---------------------------------------------------------------------------
-- Meals: one row per resident per day. No row = "not recorded" (≠ zero).
-- ---------------------------------------------------------------------------

create table public.meal_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  period_id uuid not null, -- set by trigger from meal_date
  member_id uuid not null,
  meal_date date not null,
  personal smallint not null default 0 check (personal between 0 and 20),
  guests smallint not null default 0 check (guests between 0 and 50),
  updated_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, meal_date),
  foreign key (household_id, period_id) references public.accounting_periods (household_id, id),
  foreign key (household_id, member_id) references public.household_members (household_id, id)
);
create index meal_entries_household_date on public.meal_entries (household_id, meal_date);

-- ---------------------------------------------------------------------------
-- Payments: contributions, settlements, fund payouts. Never deleted; a mistake
-- in a confirmed payment is fixed by a reversal (an opposite payment linked by
-- reversal_of_id).
-- ---------------------------------------------------------------------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  period_id uuid not null, -- set by trigger from paid_on
  kind public.payment_kind not null,
  from_member_id uuid, -- null = the fund
  to_member_id uuid, -- null = the fund
  amount public.poisha not null check (amount > 0),
  paid_on date not null,
  method public.payment_method not null,
  reference text check (length(reference) <= 100),
  description text check (length(description) <= 200),
  status public.payment_status not null default 'pending',
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  rejection_reason text check (length(rejection_reason) <= 200),
  reversal_of_id uuid unique references public.payments (id),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (household_id, period_id) references public.accounting_periods (household_id, id),
  foreign key (household_id, from_member_id) references public.household_members (household_id, id),
  foreign key (household_id, to_member_id) references public.household_members (household_id, id),
  check (
    (kind = 'contribution' and from_member_id is not null and to_member_id is null)
    or (kind = 'settlement' and from_member_id is not null and to_member_id is not null
        and from_member_id <> to_member_id)
    or (kind = 'fund_payout' and from_member_id is null and to_member_id is not null)
  ),
  check ((status = 'pending') = (decided_at is null)),
  check ((decided_at is null) = (decided_by is null)),
  check (status <> 'rejected' or rejection_reason is not null)
);
create index payments_household_period on public.payments (household_id, period_id);

-- ---------------------------------------------------------------------------
-- Monthly deposits (set by the Manager) and the to-buy list. Neither affects
-- balances.
-- ---------------------------------------------------------------------------

create table public.deposit_targets (
  period_id uuid not null,
  household_id uuid not null,
  member_id uuid not null,
  amount public.poisha not null,
  due_date date not null,
  set_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (period_id, member_id),
  foreign key (household_id, period_id) references public.accounting_periods (household_id, id),
  foreign key (household_id, member_id) references public.household_members (household_id, id)
);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  name text not null check (length(btrim(name)) between 1 and 120),
  quantity text check (length(quantity) <= 40),
  note text check (length(note) <= 200),
  category_id uuid,
  added_by uuid not null default auth.uid() references auth.users (id),
  assigned_to_member_id uuid,
  status public.shopping_status not null default 'open',
  bought_at timestamptz,
  bought_by_member_id uuid,
  expense_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (household_id, category_id) references public.expense_categories (household_id, id),
  foreign key (household_id, assigned_to_member_id)
    references public.household_members (household_id, id),
  foreign key (household_id, bought_by_member_id)
    references public.household_members (household_id, id),
  foreign key (household_id, expense_id) references public.expenses (household_id, id),
  check ((status = 'bought') = (bought_at is not null))
);
create index shopping_items_household_status on public.shopping_items (household_id, status);

-- ---------------------------------------------------------------------------
-- Starting balances (debts from before the app) and finalize snapshots
-- ---------------------------------------------------------------------------

create table public.starting_balances (
  household_id uuid not null,
  member_id uuid not null,
  amount bigint not null check (amount between -100000000000 and 100000000000),
  note text check (length(note) <= 200),
  set_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (household_id, member_id),
  foreign key (household_id, member_id) references public.household_members (household_id, id)
);

create table public.period_statements (
  period_id uuid primary key,
  household_id uuid not null,
  engine_version text not null,
  computed_revision bigint not null,
  inputs_digest text not null,
  total_expenses bigint not null,
  meal_pool bigint not null,
  meal_units integer not null,
  electricity_total bigint not null,
  fund_cash_opening bigint not null,
  fund_cash_closing bigint not null,
  unpaid_bills bigint not null,
  computed_at timestamptz not null default now(),
  foreign key (household_id, period_id) references public.accounting_periods (household_id, id)
);

create table public.period_statement_lines (
  period_id uuid not null references public.period_statements (period_id),
  household_id uuid not null,
  member_id uuid not null,
  opening bigint not null,
  fixed_share bigint not null,
  electricity_share bigint not null,
  meal_units integer not null,
  meal_share bigint not null,
  other_share bigint not null,
  paid_expenses bigint not null,
  contributions bigint not null,
  settlements_sent bigint not null,
  settlements_received bigint not null,
  payouts_received bigint not null,
  closing bigint not null,
  primary key (period_id, member_id),
  foreign key (household_id, member_id) references public.household_members (household_id, id)
);

create table public.balance_origins (
  period_id uuid not null references public.period_statements (period_id),
  household_id uuid not null,
  member_id uuid not null,
  origin_month date not null check (extract(day from origin_month) = 1),
  amount bigint not null,
  primary key (period_id, member_id, origin_month),
  foreign key (household_id, member_id) references public.household_members (household_id, id)
);

create table public.settlement_suggestions (
  period_id uuid not null references public.period_statements (period_id),
  household_id uuid not null,
  seq smallint not null,
  from_member_id uuid, -- null = the fund
  to_member_id uuid, -- null = the fund
  amount bigint not null check (amount > 0),
  primary key (period_id, seq),
  foreign key (household_id, from_member_id) references public.household_members (household_id, id),
  foreign key (household_id, to_member_id) references public.household_members (household_id, id),
  check (from_member_id is not null or to_member_id is not null)
);

-- updated_at
create trigger accounting_periods_updated before update on public.accounting_periods
  for each row execute function private.set_updated_at();
create trigger expense_categories_updated before update on public.expense_categories
  for each row execute function private.set_updated_at();
create trigger recurring_expenses_updated before update on public.recurring_expenses
  for each row execute function private.set_updated_at();
create trigger expenses_updated before update on public.expenses
  for each row execute function private.set_updated_at();
create trigger meal_entries_updated before update on public.meal_entries
  for each row execute function private.set_updated_at();
create trigger payments_updated before update on public.payments
  for each row execute function private.set_updated_at();
create trigger deposit_targets_updated before update on public.deposit_targets
  for each row execute function private.set_updated_at();
create trigger shopping_items_updated before update on public.shopping_items
  for each row execute function private.set_updated_at();
create trigger starting_balances_updated before update on public.starting_balances
  for each row execute function private.set_updated_at();
