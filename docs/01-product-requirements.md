# Housemate — Product requirements

Status: **Phase 0 draft, awaiting review.** The original brief is the source;
this document condenses it into what we will build and test against. Accounting
rules live in [02-accounting-model.md](02-accounting-model.md).

## Who and why

A private app for one shared household (three residents to start; more
residents and more households supported). Used daily on Android Chrome by
people who are not technical. It replaces the notebook/WhatsApp maths of
"who ate how much, who paid what, who owes whom" with numbers everyone can see
and trust.

Priorities, in order: financial accuracy · very simple daily use · transparency
· reliable history · minimal maintenance.

## Roles

|                                                                                                 | Admin | Member |
| ----------------------------------------------------------------------------------------------- | :---: | :----: |
| View all records, balances, history                                                             |   ✓   |   ✓    |
| Log meals (own and others'), add expenses, record payments                                      |   ✓   |   ✓    |
| Confirm payments addressed to them                                                              |   ✓   |   ✓    |
| Set monthly deposits, confirm fund contributions (**Manager**, one resident chosen by an admin) |       |        |
| Edit/void own entries in an open month                                                          |   ✓   |   ✓    |
| Edit/void anyone's entries in an open month                                                     |   ✓   |        |
| Recurring expenses, allocation rules, categories, meal-pool categories                          |   ✓   |        |
| Invite/remove members, household settings                                                       |   ✓   |        |
| Move month to review, finalize, reopen                                                          |   ✓   |        |

More than one admin is allowed; the household creator is the first.

## Features (MVP)

1. **Accounts and household**: sign in with Google, create a household, invite by link,
   claim a pre-created resident profile, leave/remove (history kept).
2. **Recurring bills**: Rent, Water & Waste, WiFi, Maid (inactive when no
   maid), plus new ones. Expected amount, due day, per-bill allocation rule
   (fixed amounts or percentages) with history. Each month: enter the actual
   amount, mark who paid.
3. **Electricity**: log each prepaid recharge (amount, date, payer, optional
   reference/note). Month total split equally.
4. **Groceries and other expenses**: amount, date, category, payer (a resident
   or the fund), split method required for non-grocery categories.
5. **Meals**: one screen, today by default; per resident a personal counter and
   a guest counter with big +/− buttons; swipe/arrow date navigation; month
   calendar showing not-recorded / zero / count per day; daily and monthly
   totals; edits to past days logged. Taps save automatically half a second after the
   last one; the calendar's weeks start on Saturday.
6. **Payments**: contributions to the fund, settlements between residents,
   fund payouts; method (cash, bKash, Nagad, bank, other), reference;
   pending → confirmed/rejected by the recipient.
7. **Money tab**: my balance with a line-by-line explanation, everyone's
   balances, suggested transfers, personal ledger, payment history, aging of
   older debt.
8. **Month-end**: review checklist, statement preview, finalize, reopen
   (logged), carry-forward to next month automatically.
9. **Dashboard**: month, household spend so far, my obligation / paid /
   remaining, due date, who has paid, upcoming bills, recent activity; quick
   actions (log meals, add expense, record payment, view settlement).
10. **Notifications**: in-app list with read/unread; optional browser push;
    preferences per type (contribution due, outstanding balance, bill due soon,
    missing meal records, payment awaiting confirmation, month-end review).
11. **Activity log**: every create/edit/void/confirm/finalize/reopen, with a
    human-readable sentence and before/after values.
12. **To-buy list**: anyone adds items (groceries, gas cylinder, water
    purifier kit…), assigns them to someone (who gets a reminder), and marks
    them bought, which opens "add expense" prefilled and links the two, so the
    record shows who bought what on which day.
    12b. **Monthly deposits**: the manager sets each resident's deposit for the
    month (an amount, not a percentage); home shows target / paid / remaining,
    due by the 5th.
13. **PWA**: installable, app shell works offline, light/dark theme.

## Not in the MVP

Offline data entry · email sign-in · receipt photos · Telegram/WhatsApp/SMS · bank/bKash API
integration · Bengali UI translation (Bengali _names_ are supported) ·
budgets, charts, analytics · iOS-specific work.

## UX rules

- Bottom navigation: **Home · Meals · Expenses · Money · House**.
- Touch targets ≥ 48 px; meal +/− buttons larger. Logging today's meals for all
  three people takes under 10 seconds.
- Forms ask only for what's needed; sensible defaults (today, me as payer, the
  category's usual split).
- Amounts always shown as ৳ with thousands separators; negative balances say
  "owes ৳480" in words, not just a minus sign.
- Lists, not tables, on mobile. Every number can be tapped to see where it came
  from.
- Calm visual style: neutral palette, one accent, no gradients or gamification,
  minimal animation, WCAG AA contrast in both themes.

## Definition of done (MVP)

The 13 points of the brief §15, each verified end-to-end by three test
accounts on an Android phone, plus: all accounting tests pass, RLS isolation
tests pass, and one real month has been run and finalized in parallel with the
household's current method with matching results.
