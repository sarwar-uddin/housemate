# Housemate — Accounting model

Status: **Implemented in `src/domain/` (slice 5, 2026-11-19).** Rules marked **[Q-n]**
use the proposed default from [06-open-questions.md](06-open-questions.md),
which stands unless changed.

This is the most important document in the project. The code in
`src/domain/accounting/` must implement exactly what is written here, and every
rule here must have a unit test.

---

## 1. Principles

1. **Money is an integer number of poisha** (৳1 = 100 poisha), stored as
   Postgres `bigint` and handled in TypeScript as `number` guarded by
   `Number.isSafeInteger` (safe up to ~৳90 trillion). No floats, ever. The UI
   converts taka text ↔ poisha at the edge only.
2. **Source documents are the truth; balances are derived.** We store what
   happened (an expense, its payer, its allocation, a payment, a meal count).
   Balances, shares and settlements are _computed_ from those by one pure
   function. We never store a running balance that could drift.
3. **Every split reconciles exactly.** The parts of any allocation add up to the
   source amount to the poisha. The engine asserts this and refuses to produce a
   statement if any check fails.
4. **Finalized is frozen.** When a month is finalized we store a snapshot of the
   full statement. Later changes to settings, members or rules can't change it.
   The snapshot records the engine version that produced it.
5. **Nothing financial is silently changed or deleted.** Edits in an open month
   are logged with before/after values. Removals are _voids_ (kept, marked, with
   a reason). A confirmed payment can't be edited, only reversed (the app
   calls it "undo"); "fix" reverses it and records the corrected one in one
   transaction (`correct_payment`).

## 2. Parties

Each household has:

- **Residents**: members who share costs in a period.
- **The household fund** (decided: **the normal way of paying**): a
  pseudo-account for money residents put in, held in practice by one resident
  (the _fund keeper_). Money in the fund belongs to the residents collectively,
  not to the keeper. Expenses are paid from the fund by default; a resident can
  still pay something personally (optional), and gets credit for it.
- **Outside parties** (landlord, ISP, shops): not modelled as accounts. An
  expense either has a payer (a resident or the fund) or is still **unpaid**.

### Monthly deposits (decided)

At the start of each month the **manager** (fund keeper) sets a **deposit
target** per resident, typed in as an amount (copied from last month as a
default). A target is _not_ an obligation: it is the advance each person is
asked to put into the fund, due by the 5th. The dashboard shows target, paid
(confirmed contributions this month), and remaining. The real shares are still
computed at month end; the difference is the closing balance, which carries
forward.

## 3. Accounting period

One period = one calendar month in Asia/Dhaka **[Q-2]**, identified by its first
day (`2026-11-01`). States: `open → review → finalized`, with `reopen`
(admin, logged) going `finalized → review`.

Every dated record belongs to exactly one period, chosen by its date:

| Record                                | Date that decides the period                                                                                                                                                       |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recurring bill instance (rent, WiFi…) | The month it is **due and paid** (decided). October's rent paid on 7 November counts in **November**; the instance keeps a `for_month` label ("Rent for October") for display only |
| Electricity recharge                  | Recharge date                                                                                                                                                                      |
| Grocery / other expense               | Purchase date                                                                                                                                                                      |
| Meal entry                            | Meal date                                                                                                                                                                          |
| Contribution / settlement             | Payment date                                                                                                                                                                       |

### Period participants

At period creation we snapshot who takes part (`period_members`) with each
resident's active date range inside that month. Shares are computed only for
participants.

Decided: nobody is expected to move in or out, so **no pro-rating**. Every
participant gets a full equal share of electricity and equal splits. If
membership ever changes, the admin sets the next period's participants and
fixed allocations by hand; meal share already follows meals actually eaten.
(Day-based pro-rating can be added later without changing past periods, since
the weights are stored in each snapshot.)

## 4. The splitting primitive (used everywhere)

`allocate(amount, weights[])` — split an integer `amount` in proportion to
integer `weights`, exactly.

1. `W = sum(weights)`; must be > 0, else **error** (never divide by zero).
2. For each resident: `base_i = floor(amount × w_i / W)`, `rem_i = (amount × w_i) mod W`.
3. `leftover = amount − sum(base_i)` (always `0 ≤ leftover < number of residents`).
4. Give 1 poisha to each of the `leftover` residents with the largest `rem_i`;
   **ties go to the resident with the lower `sort_order`**, a fixed per-household
   order that never changes.

This is the _largest-remainder method_. It is deterministic (same inputs → same
output on any machine), never off by more than 1 poisha per person, and always
sums exactly. All splits reduce to it:

| Method       | Weights                                                                |
| ------------ | ---------------------------------------------------------------------- |
| Equal        | 1 each (or days present when pro-rated)                                |
| Percentage   | basis points; must total exactly 10 000 (=100.00%)                     |
| Meal pool    | each resident's meal units                                             |
| Fixed amount | not a split: amounts entered directly, must sum exactly to the expense |

Example: ৳100.00 equal between 3 → 3334, 3333, 3333 poisha (the first resident
in `sort_order` gets the extra poisha).

## 5. Obligation rules by expense type

### 5.1 Fixed recurring expenses (rent, water & waste, WiFi, maid)

- Each recurring expense has a **rule history**: `(effective_from_month,
  method, shares)`. Changing a rule creates a new version effective from a given
  month; old versions stay.
- Each period, an **instance** (a normal expense row) is generated with the
  _actual_ amount and a **snapshot of the allocation** taken from the rule in
  force. History never re-reads the rule.
- Percentage rules: `allocate(actual, basis_points)`.
- Fixed-amount rules: the shares are defined against the _expected_ amount. If
  the actual amount differs **[Q-5]**, the instance is flagged _needs
  allocation_ and blocks finalization until the admin confirms new amounts
  (proposed default; the alternative is automatic proportional scaling).
- Maid (or any recurring expense) can be inactive: no instance is generated.
- An instance is created at the start of the month in which the bill is due.
  While it is unpaid it already counts as owed in the live view. **A month
  can't be finalized with an unpaid bill** (`UNPAID_EXPENSE`): record who paid
  it, or move it to next month. (An earlier draft let the payer be credited
  later, but a finalized month is locked, so there would be nowhere to record
  that payment.)

### 5.2 Electricity (prepaid)

- Each recharge is an expense with kind `electricity`; its payer gets credit for
  the amount.
- At period level: `E = sum(recharges in period)`; shares =
  `allocate(E, participation weights)` — equal (weight 1) for full-month
  residents. Rounding happens **once on the monthly total**, not per recharge.
- Payer ≠ responsibility: paying a ৳1 000 recharge gives the payer +৳1 000
  credit; their share is computed separately.

### 5.3 Meal pool (groceries)

- Expenses whose category is flagged `in_meal_pool` (default: _Groceries/Bazar_
  only **[Q-6]**) go into the pool `P`.
- Meal units per resident = Σ over days (personal meals + guest meals hosted).
- `U = Σ units`. If `P > 0` and `U = 0` → **error `ZERO_MEAL_UNITS`**; the
  statement can't be produced and the UI says why. If `P = 0` → all shares 0.
- Shares = `allocate(P, units_i)`. The _cost per meal_ shown to people is
  `P / U` rounded to the poisha **for display only**; it is never multiplied
  back, so shares always sum to `P`.
- Guest meals cost the same as personal meals and are charged to the host.
- Meal counts are whole numbers (decided).

**Missing records.** For each resident-day inside their active range, a day is
`not recorded` (no row), `recorded zero` (row with 0+0), or `recorded`.
`not recorded` is never treated as zero. Days before the household's first day in the
app (`households.created_at`, Dhaka date) are not expected at all, so a
household that starts mid-month isn't asked about days before it existed. It is
deliberately _not_ each person's join date: someone who accepts their invite on
the 20th still ate meals from the 1st, and skipping those days would quietly
treat them as zero. Proposed default **[Q-8]**: a period
can't be finalized while any resident-day is unrecorded; the review screen
offers "mark all remaining days as 0 for X" (one logged action).

### 5.4 Other household expenses

Must carry an explicit method chosen at entry: `equal`, `fixed_amount`,
`percentage`, or `meal_pool` (only for categories allowed in the pool). Equal
splits use the period participants active on the purchase date. The allocation
is stored with the expense when it is saved. Nothing joins the meal pool by
default.

## 6. Payments

All money moving between residents and the fund is a **payment**:

| Kind         | From → To           | Effect on balances                        |
| ------------ | ------------------- | ----------------------------------------- |
| Contribution | resident → fund     | resident **+amount**                      |
| Settlement   | resident → resident | sender **+amount**, recipient **−amount** |
| Fund payout  | fund → resident     | recipient **−amount** (fund refunds cash) |

Methods: cash, bKash, Nagad, bank transfer, other. Status: `pending` →
`confirmed` | `rejected`. **Only confirmed payments count.** The recipient
confirms (the fund keeper or an admin for contributions) **[Q-9]**.

A settlement is never an expense and never a contribution. Paying the landlord
is not a payment in this sense; it is "paying an expense" (§7).

## 7. The period statement

For each resident _r_ in period _p_:

```
opening_r        = closing balance of r in the previous finalized period
                   (or an admin-entered starting balance for the first month)

obligation_r     = fixed_shares_r + electricity_share_r + meal_share_r
                   + other_shares_r

credits_r        = expenses r personally paid (incl. recharges, bills)
                   + confirmed contributions sent by r
                   + confirmed settlements sent by r
                   − confirmed settlements received by r
                   − confirmed fund payouts received by r

closing_r        = opening_r + credits_r − obligation_r
```

Sign: **positive = the household owes r; negative = r owes; zero = settled.**

The brief's formula "obligation + opening unpaid balance" is the same thing:
a negative opening adds to what r must pay. Carry-forward is therefore
automatic and the underlying expense is never duplicated: the next period only
sees one number, `opening_r`.

### Opening balances must be backed by cash

`Σ opening_r` must equal the fund's opening cash (`OPENING_IMBALANCE`
otherwise). Every taka someone is owed has to be somewhere: in the fund, or owed
by another resident. This matters when an admin types in starting balances from
before the app: "A owes ৳2 000" must say to whom.

### Two modes

- **Final** (month end): any problem is an error and no statement is produced
  until it's fixed. The month-end checklist is exactly this list of errors.
- **Provisional** (the live "this month so far" view): problems that only matter
  at month end become warnings. An expense that can't be shared yet (a bill
  that needs re-splitting, groceries with no meals recorded) is **set aside
  entirely**, both its cost and its payer's credit, so the numbers shown still
  reconcile exactly. Meal days after today aren't expected yet.

### Invariants (checked on every computation; failure = no statement)

1. Every allocation sums to its expense.
2. `Σ obligation_r = Σ all expenses in the period`.
3. `Σ closing_r = fund_cash_closing − unpaid_bills_outstanding`
   (residents as a group are owed whatever cash the fund holds, and owe whatever
   bills are still unpaid). Without a fund and with all bills paid: `Σ closing_r = 0`.
4. `fund_cash_closing = fund_cash_opening + contributions − fund-paid expenses − payouts`,
   and must not go negative (warning, since it means records are missing).

### Where an outstanding balance came from (aging)

To show "৳480 of your ৳1 200 debt is from October", each month's **credits pay
off the oldest debt first**, and only then are the month's new charges added
(strict FIFO, decision Q-10). So someone who paid a lot this month has cleared
their old debt, and what remains is this month's. The finalize snapshot stores,
per resident, the closing balance broken down by origin month. This is
reporting only; it never changes the balance itself. A balance never holds old
debt and credit at the same time.

## 8. Settlement suggestions

From the closing balances (and, during an open month, the live provisional
balances): repeatedly match the largest debtor with the largest creditor and
transfer `min(|debt|, credit)`. This produces at most _n − 1_ transfers (2 for
three residents) and is deterministic (ties by `sort_order`). Partial payment is
fine: whatever is left simply stays in the balance and carries forward.

**With the fund (our normal case)** the suggestion is simpler: anyone with a
negative balance is asked to **put that amount into the fund**. Anyone with a
positive balance keeps it as credit for next month (the fund still holds that
cash), or takes a payout from the fund keeper if the fund has enough cash.
Direct resident → resident transfers are only suggested when nobody uses the
fund.

Each suggestion links to an explanation: the resident's statement lines that
produced it.

## 9. Month-end workflow

1. Admin moves the period to **review** (members can still fix things; new
   entries are allowed but flagged).
2. Checklist, each item blocking until resolved:
   unrecorded meal days · bills without actual amounts · fixed allocations that
   don't match the actual amount · bills not marked as paid · pending payments
   (confirm or reject) · `ZERO_MEAL_UNITS` · opening balances that don't match
   the fund · invariant failures.
3. The engine produces the statement; admin reviews it per resident.
4. **Finalize** — one database transaction: checks the period `revision` hasn't
   changed since the preview (otherwise "something changed, review again"),
   writes the statement snapshot, sets `finalized`, creates the next period with
   opening balances = closing balances, logs the action.
5. Records in a finalized period are rejected by a **database trigger**, not
   just hidden in the UI.

**Reopening** (admin, with a reason, logged): proposed rule **[Q-11]** — only
the **latest** finalized period can be reopened, and only while the next period
is still open. On re-finalize, the next period's opening balances are replaced by
the new closing balances (logged as a change). This keeps the chain consistent
without cascading recomputation.

## 10. Worked example (becomes a unit test)

November, residents A, B, C, no fund, all bills paid.
Opening: A −2 000 (from October), B +2 000, C 0.

| Item                                | Amount | Paid by | Allocation                                                   |
| ----------------------------------- | -----: | ------- | ------------------------------------------------------------ |
| Rent                                | 15 000 | A       | fixed 6 000 / 4 500 / 4 500                                  |
| WiFi                                |  1 200 | B       | 40% / 30% / 30% → 480 / 360 / 360                            |
| Electricity recharge                |  1 000 | A       | monthly total 1 500, equal → 500 each                        |
| Electricity recharge                |    500 | C       | (in the total above)                                         |
| Groceries                           | 10 000 | B       | meal pool 18 000, units 75 / 60 / 45 → 7 500 / 6 000 / 4 500 |
| Groceries                           |  8 000 | C       | (in the pool above)                                          |
| Settlement C → B (bKash, confirmed) |  1 000 | —       | C +1 000, B −1 000                                           |

|               |        A |        B |        C |                       Σ |
| ------------- | -------: | -------: | -------: | ----------------------: |
| Opening       |   −2 000 |   +2 000 |        0 |                       0 |
| Obligation    |   14 480 |   11 360 |    9 860 | 35 700 = all expenses ✓ |
| Expenses paid |   16 000 |   11 200 |    8 500 |                  35 700 |
| Settlements   |        0 |   −1 000 |   +1 000 |                       0 |
| **Closing**   | **−480** | **+840** | **−360** |                 **0 ✓** |

Suggested: A pays B ৳480, C pays B ৳360. A's ৳480 debt is **November's**: A's
credits this month (৳16 000 of rent and electricity paid) cleared October's
৳2 000 first, and then November's ৳14 480 of charges left ৳480 owing.

## 11. Worked example with the fund (our normal case; also a unit test)

November, B is the fund keeper. Opening balances 0, fund cash 0.

| Item                              | Amount | Paid by | Allocation                                                  |
| --------------------------------- | -----: | ------- | ----------------------------------------------------------- |
| Contribution A → fund (confirmed) | 10 000 | —       | A +10 000                                                   |
| Contribution B → fund (confirmed) | 10 000 | —       | B +10 000                                                   |
| Contribution C → fund (confirmed) |  7 000 | —       | C +7 000                                                    |
| Rent (for October, paid 7 Nov)    | 15 000 | fund    | fixed 6 000 / 4 500 / 4 500                                 |
| Electricity recharge              |  1 500 | fund    | equal → 500 each                                            |
| Groceries                         |  9 000 | fund    | meal pool 9 600, units 50 / 40 / 30 → 4 000 / 3 200 / 2 400 |
| Groceries (A bought personally)   |    600 | A       | (in the pool above)                                         |

|             |        A |          B |        C |                       Σ |
| ----------- | -------: | ---------: | -------: | ----------------------: |
| Obligation  |   10 500 |      8 200 |    7 400 | 26 100 = all expenses ✓ |
| Credits     |   10 600 |     10 000 |    7 000 |                  27 600 |
| **Closing** | **+100** | **+1 800** | **−400** |              **+1 500** |

Fund cash: 27 000 in − 25 500 spent = **1 500** = Σ closing ✓ (invariant 3).

Suggested: C puts ৳400 into the fund. A's ৳100 and B's ৳1 800 carry into
December as credit (the cash is still in the fund), unless they ask for a payout.
