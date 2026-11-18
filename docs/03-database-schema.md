# Housemate — Database schema (PostgreSQL / Supabase)

Status: **Built in Phase 1 slice 2.** The SQL in `supabase/migrations/` is the
source of truth; this document explains it. Tests: `supabase/tests/` (pgTAP).
Money columns are `bigint` poisha;
dates that mean "a day in Dhaka" are `date`; moments are `timestamptz`.

Every household-owned table has `household_id uuid not null` (FK → households)
and RLS. All tables have `created_at`; mutable ones have `updated_at`.

## Deviations from the brief's entity list (and why)

| Brief                              | Here                                                                                                                                                              | Why                                                                                                                   |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `users`                            | `profiles`                                                                                                                                                        | Supabase owns `auth.users`; we keep display data in `profiles` (1:1).                                                 |
| `daily_meal_logs` + `meal_entries` | `meal_entries` only                                                                                                                                               | One row per resident per day is the whole fact. A row's absence _is_ "not recorded". A day-level table added nothing. |
| `contributions` + `settlements`    | `payments` (with `kind`)                                                                                                                                          | Same shape (from, to, amount, method, status). One table = one confirmation flow, one ledger query.                   |
| electricity recharges              | `expenses` with `kind = 'electricity'`                                                                                                                            | A recharge is an expense with a payer; only its allocation rule differs.                                              |
| `opening_balances`                 | `period_statement_lines.opening` + `starting_balances`                                                                                                            | Openings come from the previous snapshot; a small table holds balances from _before_ the app (go-live).               |
| — added                            | `period_members`, `recurring_expense_rules(+_shares)`, `period_statements(+_lines)`, `balance_origins`, `invitations`, `push_subscriptions`, `expense_categories` | Snapshots, rule history and push infrastructure required by the brief.                                                |

## Tables

### Identity and membership

**profiles** — `id uuid PK = auth.users.id`, `display_name text` (Bengali OK),
`theme`, timestamps.

**households** — `id`, `name`, `timezone text default 'Asia/Dhaka'`,
`currency char(3) default 'BDT'`, `uses_fund bool default true`, `fund_keeper_member_id`
(nullable FK), `created_by`.

**household_members** — `id`, `household_id`, `user_id` (nullable until the
person accepts the invite: the admin can add "Rahim" before Rahim has an
account), `display_name`, `role ('admin'|'member')`, `status
('invited'|'active'|'left')`, `joined_on date`, `left_on date`, `sort_order int`
(fixed; used for rounding tie-breaks).
Unique `(household_id, user_id)`, unique `(household_id, sort_order)`.
Members are never deleted, only `left`, so history keeps its names.

**invitations** — `id`, `household_id`, `member_id` (the placeholder to claim),
`email` (the Google account invited, lower-case), `expires_at` (14 days),
`accepted_at/by`, `revoked_at`, `created_by`. One pending invitation per email
per household. Bound to the email, so no secret link token is needed.

**app_creators** — `email`. The only people who may sign up without an
invitation and create a household. Filled in by hand with SQL; clients can't
read it.

### Invite-only access (two independent walls)

1. **No account without an invitation.** Supabase Auth calls
   `private.hook_before_user_created` before creating any account; it returns
   403 unless the email is in `app_creators` or has a pending, unexpired,
   unrevoked invitation. A random Google account never gets a user row.
2. **No data without membership.** Even a signed-in account (e.g. an invitation
   revoked after sign-up) sees nothing: every policy requires active membership
   of the row's household. Anonymous requests have no table privileges at all.

Flow: admin calls `invite_member(household, name, email)` → creates a
placeholder member + invitation → the person signs in with that Google account
→ `accept_invitation(id)` links their account to the placeholder and adds them
to open periods.

### Periods

**accounting_periods** — `id`, `household_id`, `month date` (always day 1),
`status ('open'|'review'|'finalized')`, `revision bigint` (bumped by trigger on
any change to a record in the period; used for optimistic concurrency at
finalize), `finalized_at/by`, `reopen_count`.
Unique `(household_id, month)`.

**period_members** — `period_id`, `member_id`, `weight` (1 each; the weight
for equal splits). PK `(period_id, member_id)`. The participant snapshot, taken
from active members when the period is created; admins can edit it.

### Expenses

**expense_categories** — `id`, `household_id`, `name`, `kind
('fixed'|'electricity'|'grocery'|'other')`, `in_meal_pool bool`,
`allowed_methods text[]`, `active`. Seeded: Rent, Water & Waste, WiFi, Maid,
Electricity, Groceries, Cleaning, Repairs, Kitchen, Miscellaneous.

**recurring_expenses** — `id`, `household_id`, `category_id`, `name`,
`expected_amount bigint`, `due_day smallint (1–28)`, `recurrence
('monthly')` + `interval_months smallint default 1`, `active`, `notes`.

**recurring_expense_rules** — `id`, `recurring_expense_id`,
`effective_from date` (a month), `method ('fixed_amount'|'percentage'|'equal')`,
`created_by`. Unique `(recurring_expense_id, effective_from)`. Never updated
once a period that used it is finalized.

**recurring_expense_rule_shares** — `rule_id`, `member_id`, `amount bigint`
_or_ `basis_points int` (check: exactly one set). Totals checked in the
domain layer and by a deferred constraint trigger (percentage = 10 000; fixed =
expected amount).

**expenses** — `id`, `household_id`, `period_id`, `category_id`,
`recurring_expense_id` (nullable: set for bill instances; unique
`(recurring_expense_id, period_id)`), `kind`, `description`, `amount bigint >
0`, `expense_date date`, `due_date date`, `for_month date` (label only, e.g. rent _for_ October counted in November), `payer_type
('member'|'fund'|'unpaid')`, `paid_by_member_id`, `paid_on date`,
`allocation_method ('equal'|'fixed_amount'|'percentage'|'meal_pool'|'period_equal')`,
`needs_allocation bool`, `reference`, `notes`, `created_by`,
`voided_at/by/reason`.
Checks: payer columns consistent with `payer_type`; `meal_pool` only if the
category allows it. Index `(household_id, period_id)`.

**expense_allocations** — `expense_id`, `member_id`, `amount bigint`,
`weight int` (the basis points / input that produced it). PK
`(expense_id, member_id)`. Present for `equal`, `fixed_amount`, `percentage`;
absent for `meal_pool` and `period_equal` (those are resolved per period and
stored in the statement). Sum = expense amount, checked by a deferred
constraint trigger as well as the domain layer.

### Meals

**meal_entries** — `id`, `household_id`, `member_id`, `meal_date date`,
`personal smallint ≥ 0`, `guests smallint ≥ 0`, `updated_by`, timestamps.
Unique `(member_id, meal_date)`. Index `(household_id, meal_date)`.
Upserted from the counter UI; each change writes an activity log row with
before/after.

### Payments

**payments** — `id`, `household_id`, `period_id`, `kind
('contribution'|'settlement'|'fund_payout')`, `from_member_id` (null = fund),
`to_member_id` (null = fund), `amount bigint > 0`, `paid_on date`, `method
('cash'|'bkash'|'nagad'|'bank'|'other')`, `reference`, `description`,
`status ('pending'|'confirmed'|'rejected')`, `decided_by/at`,
`rejection_reason`, `reversal_of_id`, `created_by`.
Checks per kind (e.g. contribution ⇒ `to_member_id is null`). Rules (trigger
`private.payment_rules`): every payment starts pending; you can only record a
payment you sent or received (the Manager/admin may record contributions and
payouts); the recipient confirms (the Manager or an admin for contributions);
deciding can't change anything else; a decided payment is frozen. A **reversal**
is a new payment of the same amount in the opposite direction (contribution ⇄
fund payout, A→B ⇄ B→A) pointing at a confirmed original, at most one per
payment. No negative amounts anywhere.

### Deposits and the to-buy list

**deposit_targets** — `period_id`, `member_id`, `amount bigint ≥ 0`,
`due_date date`, `set_by`, timestamps. PK `(period_id, member_id)`. Set by the
manager; not part of the balance calculation.

**shopping_items** — `id`, `household_id`, `name`, `quantity text`, `note`,
`category_id` (optional hint), `added_by`, `assigned_to_member_id`,
`status ('open'|'bought'|'cancelled')`, `bought_at`, `expense_id` (the expense
that paid for it), timestamps. Index `(household_id, status)`. Not financial.

The manager is `households.fund_keeper_member_id` (shown as "Manager").

### Starting balances and snapshots

**starting_balances** — `household_id`, `member_id`, `as_of_month`, `amount
bigint` (signed), `note`. Used only for the household's first period.

**period_statements** — `period_id PK`, `engine_version`, `computed_revision`,
`total_expenses`, `meal_pool`, `meal_units`, `electricity_total`,
`fund_cash_opening/closing`, `unpaid_bills`, `computed_at`, `inputs_digest`
(hash of the inputs, to detect later tampering/drift).

**period_statement_lines** — `period_id`, `member_id`, `opening`,
`fixed_share`, `electricity_share`, `meal_units`, `meal_share`, `other_share`,
`paid_expenses`, `contributions`, `settlements_sent`, `settlements_received`,
`payouts_received`, `closing`. PK `(period_id, member_id)`.

**balance_origins** — `period_id`, `member_id`, `origin_month`, `amount`
(the FIFO aging of the closing balance).

**settlement_suggestions** — `period_id`, `from_party`, `to_party`, `amount`,
`seq`. Stored at finalize so the record of "what we told people" is fixed.

### Notifications and audit

**notifications** — `id`, `household_id`, `member_id`, `type`, `title`,
`body`, `data jsonb`, `created_at`, `read_at`, `push_status
('none'|'queued'|'accepted'|'failed')`. "accepted" means the push service took
the message; the browser does not confirm display, so the UI never says
"delivered".

**notification_preferences** — `member_id`, `type`, `in_app bool`, `push
bool`, `frequency ('immediate'|'daily'|'off')`, `quiet_hours`. PK
`(member_id, type)`.

**push_subscriptions** — `id`, `member_id`, `endpoint unique`, `p256dh`,
`auth`, `user_agent`, `last_success_at`, `failure_count`, `disabled_at`.

**activity_logs** — `id bigserial`, `household_id`, `actor_member_id`,
`action`, `entity_type`, `entity_id`, `period_id`, `summary` (human sentence,
e.g. "Rahim corrected 17 Nov meals: 2 → 3"), `before jsonb`, `after jsonb`,
`created_at`. Append-only: no update/delete for anyone, enforced by RLS and a
trigger. Written inside the same transaction as the change it describes.

## Rules the database enforces (triggers)

| Rule                                                                                                                    | Where                                                        |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Records go in the period of their date; finalized periods reject inserts, edits, deletes; every change bumps `revision` | `private.guard_dated`, `guard_period_id`, `guard_allocation` |
| Expense shares sum exactly to the amount (deferred to commit)                                                           | `private.check_expense_allocations`                          |
| Rule shares: percentages total 10 000 bp, fixed shares total the expected amount                                        | `private.check_rule_shares`                                  |
| Electricity ⇔ monthly equal split; meal pool only for pool categories                                                   | `private.expense_rules`                                      |
| Voided expenses and decided payments are frozen                                                                         | `expense_rules`, `payment_rules`                             |
| Starting balances fixed once a month is finalized                                                                       | `private.starting_balance_rules`                             |
| At least one admin; the Manager must be an active member                                                                | `keep_an_admin`, `household_rules`                           |
| Every change to a financial or membership table is logged, with before/after                                            | `private.audit`; the log is append-only (`forbid_change`)    |

## Row Level Security

- Helper `is_member(hid uuid)` and `is_admin(hid uuid)`: `security definer`,
  `stable`, fixed `search_path`, checking `household_members` for
  `auth.uid()` with `status = 'active'`.
- **Select**: any active member of the household, every household-owned table
  (financial transparency).
- **Insert/update**: members for expenses, meals, payments they create;
  admin-only for recurring expenses, rules, categories, membership, period
  state. Payment confirmation: only the recipient (or fund keeper/admin for
  contributions).
- **Column privileges** as a second layer: clients can't write `period_id`,
  `created_by`, `decided_by`, the activity log or snapshots at all; members
  can only update `personal`/`guests` on a meal entry, `read_at` on a
  notification, etc.
- **Locked periods**: enforced by triggers (above), even if app code has a bug.
- Multi-step operations (create expense + allocations + log; finalize) run as
  `security invoker` Postgres functions called via RPC, so they are one
  transaction and still subject to RLS.
- The service-role key is used only by the scheduled reminder job on the
  server. It is never in client code or `NEXT_PUBLIC_*` variables.

RLS is tested with pgTAP / SQL tests that log in as members of two different
households and assert each can't read or write the other's rows.
