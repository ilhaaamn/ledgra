# Ledgra implementation roadmap

Start with **1.1**. Each checkbox is a separate assignment for a coding agent. Work in order unless a task names an independent path. The seven phases cover financial correctness, documentation, architecture, onboarding, everyday features, planning, and AI assistance.

This plan reflects checkout `b90f979`. Recheck the current code before editing. Paths describe starting points and may move during Phase 3. Proposed policies below are defaults for planning, not descriptions of existing behavior. Record decisions that affect existing data before migrating it.

## Prompt for a coding agent

> Read AGENTS.md and IMPLEMENTATION-ROADMAP.md. Implement only task 1.1. Check its prerequisites and inspect current callers, migrations, and tests first. Preserve unrelated edits. Add or update tests for the acceptance checks. Run the relevant checks listed below. Update this roadmap with the result, evidence, and any remaining blocker. Leave the task unchecked if acceptance is incomplete. Summarize changed files, verification, and any migration or deployment steps. Stop before the next task.

Replace **1.1** with the desired ID. For a planning-only session, replace “Implement” with “Propose a plan for” and request no edits.

## Working agreement

- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code, as required by [AGENTS.md](AGENTS.md). Use the installed Next.js version and the repository's pnpm scripts.
- For each task, reproduce the current behavior, make the smallest coherent change, then verify the result through its next reader. For example, reload Activity and check the wallet balance after recording an expense.
- For code changes, run `pnpm typecheck`, `pnpm lint`, and relevant tests. The baseline command is `node --experimental-strip-types --test tests/*.test.mjs` on Node 22.6+. There is no baseline `pnpm test` script. Run `pnpm build` for changes affecting routes, rendering, or build configuration. For documentation, verify links and commands.
- Use disposable local Supabase data for database tests. Run `pnpm test:financial` for the [financial fixtures](tests/financial/README.md). Add forward migrations under [supabase/migrations](supabase/migrations), preserve row-level security (RLS), and test with ordinary authenticated users. Document backfills, compatibility, and recovery. Keep hosted data untouched.
- Check the active [Supabase types](src/lib/supabase/types.ts) before relying on `pnpm db:types`. That command targets a separate generated file. Verify which types the client imports.
- For money changes, test BHD with three decimals and USD with two, a second household, duplicate submission, and failed writes where applicable. For UI changes, check narrow and wide screens, keyboard use, empty states, and errors.
- Mark a task complete only when its **Check** passes. Append evidence to the [work log](#work-log). Distinguish pre-existing failures from new ones. Keep the roadmap and documentation links current when files move.

## Starting map

| Question | First place to inspect |
| --- | --- |
| How is an expense saved? | [Transaction dialog](src/modules/ledger/ui/transaction-dialog.tsx) → [createTransaction](src/app/%28app%29/transactions/actions.ts) → [ledger service](src/modules/ledger/index.ts) → [money conversion](src/lib/money.ts) → Supabase transactions |
| What reads it back? | [Queries](src/modules/) including getRecentTransactions, getWalletsWithBalance, getEnvelopesWithSpend, getMonthlyTotals, and getTrend |
| What else writes transactions? | [Receipt approval](src/app/%28app%29/receipts/actions.ts), [debt payments](src/app/%28app%29/debts/actions.ts), and callers of these actions |
| How is scope selected? | [All-household Activity](src/app/%28app%29/transactions/page.tsx) and [household Activity](src/app/%28app%29/%5BhouseholdId%5D/transactions/page.tsx) |
| Where do automation and AI enter? | [Receipt processor](supabase/functions/process-receipt), [chat route](src/app/api/chat/route.ts), [chat tools](src/modules/assistant/tools.ts), [confirmation card](src/modules/assistant/ui/transaction-confirmation-card.tsx) |
| What was originally planned? | [Product brief](README-PRD.md). Verify actual behavior against current code and migrations. |

## Phase 1 — Protect financial records

Start here before adding new ways to post transactions. Tasks 1.1 and 1.2 can proceed independently. Use 1.2 for the remaining database checks.

- [x] **1.1 Report failed manual saves.** Inspect the Supabase insert result in createTransaction. Validate inputs on the server, return a safe error, preserve the form, and revalidate only after success. Check other callers for the same success assumption.
  - **Check** Force an insert rejection. No success toast, reset, or new row appears. Correct the input and retry. Exactly one expense appears after reload.
- [x] **1.2 Establish financial test fixtures.** Add a repeatable local setup with two households, a shared member, a nonmember, private and shared wallets, an envelope, a debt, and a pending receipt. Cover opening balances, income, expenses, and period boundaries. Document the test command.
  - **Check** Run twice from clean fixtures. The same totals result. A nonmember cannot read or write the other household's records.
- [x] **1.3 Define money, currency, and time rules.** Inspect profile settings, money parsing, date helpers, and reports. Decide where currency and reporting timezone belong. Preserve the meaning of existing minor units. Reject ambiguous input and incompatible writes. Define how mixed currencies appear in aggregate views before changing stored data.
  - **Check** 12.345 BHD stores as 12345 and 12.34 USD as 1234. Changing a viewer's preferences cannot rescale historical amounts. A transaction at local midnight belongs to exactly one reporting period.
- [x] **1.4 Enforce household and wallet permissions.** Map ownership, membership, and wallet sharing. Validate the actor, destination household, envelope, wallet, debt, and receipt together at the database boundary. Align UI selectors with those rules.
  - **Check** A member can use an authorized shared wallet. A forged reference to another household's envelope or an unshared wallet fails without creating a row. Repeat after membership removal.
- [x] **1.5 Make debt payments and reversals atomic.** Replace separate writes in recordDebtPayment and deleteTransaction with transactional database operations. Lock or conditionally update the debt, prevent duplicate retries, and define overpayment, partial installment, edit, and reversal behavior.
  - **Check** Paying 100 against 500 leaves 400 and one linked payment. A reversal restores 500 and the correct installment count. Inject a failure between writes and confirm neither change persists. Test concurrent submissions.
- [x] **1.6 Make receipt approval atomic and repeatable.** Inspect the existing duplicate guard and recovery path. Commit approval and all linked transaction rows together. Preserve legitimate split receipts and handle retries after a lost response.
  - **Check** Two simultaneous approvals produce one approved set of rows. A failed split leaves no partial expense and the receipt remains reviewable.

**Exit check** A fresh read confirms that manual entry, debt payments, and receipt approval preserve balances and permissions after both success and failure.

## Phase 2 — Write the contributor guide

Begin the map now. Incorporate Phase 1 decisions as they become available. Keep each guide short and link to executable examples.

- [ ] **2.1 Replace the starter README.** Cover Ledgra's purpose, prerequisites, package installation, environment variable names without secrets, local Supabase startup, migrations, receipt processing, optional AI configuration, development, and verification. Preserve the password recovery setup and link to the product brief.
  - **Check** From a fresh checkout, run the app locally with the approved Supabase Cloud development project. Sign in as an ordinary test user and reload Dashboard. Clearly identify optional external services and report local CLI verification separately.
- [x] **2.2 Write [docs/domain-model.md](docs/domain-model.md) and [docs/financial-rules.md](docs/financial-rules.md).** Define user, household, membership, wallet, envelope, budget period, transaction, transfer, receipt, debt, payment, savings goal, and report. Diagram ownership and sharing. Separate implemented concepts from proposals. Include worked balance, rollover, and reversal examples.
  - **Check** A reader can explain who owns a wallet, who may use it, and how one expense changes spending and balances.
- [x] **2.3 Write [docs/architecture.md](docs/architecture.md) and [docs/workflows.md](docs/workflows.md).** Trace manual entry, receipt processing and approval, debt payment and reversal, and chat confirmation from UI through persistence to the next reader. Include global versus household scope and failure paths. Distinguish current and target architecture.
  - **Check** Each walkthrough links to the actual caller, write boundary, and reader. Trace 12.345 BHD through to the displayed result.
- [x] **2.4 Write [docs/database.md](docs/database.md) and [docs/testing.md](docs/testing.md).** Explain migrations, RLS, storage access, database functions, type generation, fixture reset, and test commands. Provide an opt-in local demo household using synthetic data from 1.2.
  - **Check** A contributor can seed, inspect, test, and reset the demo twice without hosted credentials.
- [x] **2.5 Start docs/decisions/.** Record scope, currency, timezone, wallet sharing, atomic writes, and rounding decisions. Include alternatives, consequences, and links to tests. Link all guides from the README.
  - **Check** Every decision states whether it is proposed or accepted. No unresolved policy appears as implemented behavior.

**Exit check** A new contributor can run the project, locate a financial rule, and identify the tests for changing it using repository documentation alone.

## Phase 3 — Organize code by domain

Keep Next.js and Supabase in one application. Migrate one workflow at a time behind existing routes. Use Phase 1 tests to compare behavior before and after each move.

| Target module under src/modules | Owns |
| --- | --- |
| identity | Authentication, profile, preferences |
| households | Membership, permissions, scope |
| ledger | Posting, reversal, transfer, transaction history |
| wallets | Wallets, assets, balances |
| budgeting | Envelopes, allocations, periods |
| debts | Obligations, installments, payment workflow |
| receipts | Capture, processing, review, approval |
| reporting | Derived totals, comparisons, trends |
| assistant | Conversations, tools, proposed actions |

- [x] **3.1 Extract the ledger first.** Move manual posting into a ledger service with validated input, pure rules, queries, and tests. Keep server actions thin. Expose a small public API. Create files only when they have a responsibility.
  - **Check** The dialog still works at both routes. Financial rules can be tested without rendering Next.js.
- [x] **3.2 Connect other writers.** Route receipt, debt, and confirmed chat workflows through the same posting rules. Keep multi-row database operations atomic. Inventory direct transaction inserts, updates, and deletes, including SQL and background functions.
  - **Check** Each writer has a documented owner and tests. No shared helper breaks an atomic operation into independent requests.
- [x] **3.3 Split src/lib/queries.ts incrementally.** Move queries to their owning modules. Start with ledger and households, then wallets, budgeting, debts, receipts, identity, and reporting. Migrate chat readers too. Remove temporary re-exports once callers move.
  - **Check** Compare totals, ordering, membership filters, and empty results with the original fixtures. A query failure is distinguishable from a genuine empty result.
- [x] **3.4 Make financial scope explicit.** Represent all accessible households and one selected household as separate scope variants. Keep member filters separate. Require an explicit destination for writes when multiple households are available.
  - **Check** Switching scope changes only authorized results. A user with no memberships sees an empty state. A global write cannot silently target the first household.
- [x] **3.5 Consolidate duplicate route screens.** Start with Activity. After parity, migrate dashboard, envelopes, wallets, debts, receipts, and settings where behavior overlaps. Keep route parameter resolution in pages and shared rendering in feature components.
  - **Check** Existing URLs, receipt deep links, member filters, mobile dialogs, loading states, and refresh behavior still work in both scopes.
- [x] **3.6 Clarify shared code boundaries.** Keep reusable UI, money, dates, and validation in shared code. Isolate Supabase, AI, and storage adapters from pure rules. Move feature-specific components beside their owners when touched. Update import paths and Phase 2 diagrams.
  - **Check** Pure rules import no UI or infrastructure clients. No server credentials enter client code. Build and run the financial suite.

**Exit check** A contributor can locate a workflow's UI, validation, persistence, and tests within its module and follow explicit calls into other domains.

## Phase 4 — Make the first session understandable

Use the vocabulary from 2.2 and scope rules from 3.4. Keep existing accounts usable throughout rollout.

- [x] **4.1 Add guided setup.** Offer currency and timezone selection, create or join a household, add a wallet, choose envelopes, record an expense, and open the dashboard. Persist progress, allow optional steps to be skipped, and support resuming.
  - **Check** A new user reaches the dashboard with one real expense. Reloading or resuming creates no duplicate wallets or households. Returning users can dismiss setup.
- [ ] **4.2 Offer starter budgets.** Provide editable personal, family, shared accommodation, and student templates. Preview categories before saving. Never create sample financial activity in a real account.
  - **Check** Applying a template twice does not duplicate categories. A user can start from scratch.
- [ ] **4.3 Explain the money model.** Add contextual help and actionable empty states. Explain that wallets hold money, envelopes limit spending, and goals track savings. Use an example with 800 in bank and 200 in cash. Setting a 200 grocery limit leaves the combined wallet balance at 1,000.
  - **Check** Each empty state offers the next permitted action. Budget limits are never presented as cash movements.
- [ ] **4.4 Simplify navigation and labels.** Review [navigation](src/components/app-nav.tsx), household switcher, and mobile actions. Group available destinations into Overview, Money, Planning, Capture, Insights, and Workspace as useful. Clarify Activity as transaction history, envelopes as spending budgets, pending receipts as awaiting review, and rollover as carrying unused budget forward.
  - **Check** No links lead to unimplemented features. Existing deep links work. Users can identify the active household and create a transaction on mobile and desktop.

**Exit check** Walk through setup as a solo user and an invited member. Both can explain which household, wallet, and budget an expense affects.

## Phase 5 — Complete everyday money management

Requires the ledger and scope boundaries from Phase 3. Tasks 5.1, 5.2, and 5.3 can be scheduled independently.

- [ ] **5.1 Search all transaction history.** Replace client filtering of the latest 100 rows with authorized server-side search and cursor pagination. Support merchant, note, envelope, wallet, type, member, date, and amount filters. Use occurrence time and ID for stable ordering. Preserve filters in navigation and resolve deep links outside the current page.
  - **Check** Seed 150 records including equal timestamps. Find the oldest by search, open it directly, and page through all results without gaps or duplicates in both scopes.
- [ ] **5.2 Add wallet transfers.** Decide how linked entries are represented and reversed. Extend the current income/expense model, types, and readers together. Validate distinct authorized wallets and compatible currencies. Post both sides atomically and exclude transfers from spending, income, and envelope consumption.
  - **Check** Move 100 BHD from a 500 bank wallet to a 50 cash wallet. Balances become 400 and 150. Combined balance remains 550. Reports show no new income or expense. Retry and reverse safely.
- [ ] **5.3 Implement budget rollover.** Use the existing rollover setting. Define period boundaries, effective dates for limit changes, treatment of overspending, and recomputation after historical edits. Suggested default carries only unused positive amounts. Share the calculation across budgets, dashboard, reports, and assistant tools.
  - **Check** January limit 100 and spending 75 yield February availability 125 with rollover or 100 without. Spending 80 leaves 45 or 20. Edit January and verify February updates.
- [ ] **5.4 Export filtered CSV.** Reuse 5.1 filters and permissions across all matching pages. Include currency, precise amounts, dates, and recognizable names. Escape spreadsheet formula input and handle quotes, commas, and newlines.
  - **Check** Export over 100 matching rows. Compare counts and totals against the full filtered result. Excluded households never appear.
- [ ] **5.5 Import CSV with review.** After 5.4, add column mapping, currency and date validation, wallet and envelope mapping, duplicate warnings, preview, and explicit confirmation. Define batch failure and retry behavior. Use the ledger and preserve source provenance.
  - **Check** Preview writes nothing. Invalid rows have helpful errors. Reimporting the same file does not silently double balances. Linked transfers cannot become ordinary income and expenses.
- [ ] **5.6 Reconcile wallets.** Compare a statement balance at a chosen date with the computed balance. Show the discrepancy and contributing transactions. Require confirmation for a separately identifiable adjustment. Define how reports treat adjustments.
  - **Check** For a recorded 100 and statement 95, show −5. Cancel leaves history unchanged. Confirmation reconciles once and preserves the original entries.

**Exit check** A user can locate, export, import, transfer, and reconcile funds while dashboard, Activity, and wallet totals agree.

## Phase 6 — Add planning and shared finance tools

Build scheduling once for recurring entries, debts, and subscriptions. Keep proposed activity separate from posted activity. Tasks 6.5–6.10 can proceed independently of scheduling unless noted.

- [ ] **6.1 Add recurring transactions.** Model a schedule separately from its occurrences. Support salary, rent, bills, and savings contributions. Define timezone, month-end, pause, edit, cancellation, and missed-run behavior. Generate reviewable occurrences by default. Document how the worker runs and retries.
  - **Check** Run generation twice for the same period. Only one occurrence exists per schedule and due date. A January 31 schedule handles February predictably. Pending items do not affect actual balances.
- [ ] **6.2 Add debt schedules and reminders.** Use 6.1 for due dates. Link payments to obligations through 1.5. Handle partial, early, overdue, reversed, and final payments. Start with in-app reminders and user-controlled lead times.
  - **Check** A paid installment stops triggering reminders. A reversal restores the correct amount due. No duplicate expense appears.
- [ ] **6.3 Add a financial calendar.** Combine scheduled income, bills, and installments. Filter by household and status. Let users inspect, confirm, skip, or reschedule an occurrence.
  - **Check** A calendar confirmation appears once in Activity and immediately changes the occurrence status.
- [ ] **6.4 Forecast cash flow.** Project selected wallet balances from actual balances and future occurrences. Show assumptions and separate projected values from actual ones. Avoid double-counting posted occurrences or internal transfers.
  - **Check** Opening 500, expected income 200, and scheduled rent 300 project 400. Posting rent once preserves the end forecast.
- [ ] **6.5 Add savings goals.** Track target, deadline, contributions, withdrawals, and progress. Decide whether contributions earmark funds or transfer them via 5.2. Prevent a goal from duplicating assets.
  - **Check** Saving 1,850 toward 3,000 shows 1,150 remaining and 61.7% progress. Moving existing funds into savings leaves net worth unchanged.
- [ ] **6.6 Add budget alerts.** Use 5.3 availability, configurable thresholds, and household preferences. Define notification frequency and reset at period boundaries.
  - **Check** Crossing 80% creates one alert. Refreshing does not repeat it. Disabled alerts stay silent.
- [ ] **6.7 Build monthly reviews and reports.** Compare income, expenses, budget performance, and trends across periods. Provide drill-down to 5.1 filtered results. Handle missing history and zero baselines.
  - **Check** Category totals reconcile with Activity. Transfers are excluded. A zero comparison period produces no invalid percentage.
- [ ] **6.8 Calculate net worth.** Document treatment of cash, bank accounts, credit cards, physical assets, asset valuation dates, and debt. Avoid double-counting liabilities or shared wallets. Keep incompatible currencies separate.
  - **Check** Assets of 1,000 and distinct liabilities of 250 produce 750. A transfer leaves the result unchanged. Missing valuations are visible.
- [ ] **6.9 Track household settlements.** Model payer, participants, shares, and repayments. Define who may view and edit splits. Allocate rounding remainders deterministically. Keep repayments separate from spending.
  - **Check** Split 10.000 BHD three ways. Shares sum to exactly 10.000. Settlement clears the obligation without recording a second purchase.
- [ ] **6.10 Manage subscriptions.** After 6.1, allow users to identify recurring merchants, confirm subscriptions, review monthly cost and renewals, and pause tracking. Explain that stopping tracking does not cancel a vendor contract.
  - **Check** An existing schedule can be linked without creating a duplicate. A one-off merchant suggestion can be dismissed.
- [ ] **6.11 Offer optional automatic posting.** Only after 6.1 retries and reconciliation work. Require per-schedule opt-in, review of posting details, and immediate disablement. Recheck permissions and available references when posting.
  - **Check** Default schedules stay pending. Repeated worker runs post once. A revoked membership prevents posting and surfaces a reviewable failure.

**Exit check** Compare the calendar, forecast, actuals, and monthly review before and after confirming a scheduled payment.

## Phase 7 — Improve assistance, receipt insights, and offline use

Keep calculations deterministic and access-scoped. Use AI to interpret or explain verified data. Never allow model output alone to authorize a financial write. Offline entry can proceed after Phase 3 independently of AI work.

- [ ] **7.1 Detect possible duplicates.** Compare normalized merchant, currency, amount, date, and receipt identity across manual entry, import, and receipt capture. Separate retry prevention from similarity warnings. Let users confirm genuinely separate purchases.
  - **Check** A scanned receipt matching a manual expense triggers review. Two legitimate identical purchases remain possible. No other household's data is disclosed.
- [ ] **7.2 Remember merchant categories.** Suggest envelopes from confirmed selections within the permitted scope. Allow corrections, reset, and opt-out. Ignore archived or inaccessible envelopes.
  - **Check** A confirmed grocery selection is suggested next time. Changing households does not expose the original selection.
- [ ] **7.3 Extend natural-language entry.** Audit the existing chat confirmation card and tools before adding behavior. Prepare editable drafts with amount, currency, merchant, date, household, wallet, and envelope. Ask for ambiguous details. Confirm through the ledger.
  - **Check** “Spent 12.345 BHD on groceries” creates no transaction until confirmation. Editing and confirming twice produces one record with the corrected amount.
- [ ] **7.4 Explain monthly changes.** After 6.7, provide the assistant with scoped report totals and supporting transaction links. Explain major changes and missing data. Offer the deterministic report if AI is unavailable.
  - **Check** Every quoted amount matches the report. A missing previous month produces no invented comparison.
- [ ] **7.5 Flag unusual spending.** Establish a documented comparison window, minimum history, and threshold per category. Explain the baseline and allow dismissal. Never label an anomaly as proven fraud.
  - **Check** A fixture with a large outlier is flagged. Sparse history and transfers do not generate misleading warnings.
- [ ] **7.6 Add receipt item analytics.** Use confirmed receipt items. Normalize product names, quantities, units, and discounts before comparing prices. Expose the original receipt and allow corrections.
  - **Check** Compare equivalent package sizes by unit price. Incompatible units and unconfirmed items stay out of comparisons.
- [ ] **7.7 Support offline expense capture.** Inspect [service worker](src/app/sw.ts) and [offline page](src/app/offline/page.tsx). Design account-scoped local drafts, pending status, stable submission IDs, retry, conflict resolution, and sign-out cleanup. Recheck authorization online. Keep sensitive financial responses out of shared caches.
  - **Check** Create an expense offline, reload, reconnect twice, and verify one posted row. Test revoked access and switching accounts. A second user cannot see or submit the draft.

**Exit check** Demonstrate one AI-assisted entry, one offline retry, and one report explanation against the same authorized household. Verify the persisted record count and totals.

## Work log

Append one row per implementation attempt. Record actual results, including skipped checks. Roadmap creation does not complete any implementation task.

| Date | Task | Outcome and changed areas | Checks and evidence | Remaining work |
| --- | --- | --- | --- | --- |
| 2026-12-26 | 1.1 | Validated manual saves, checked insert results and guarded dialog and chat success. Added tests/manual-transaction.test.mjs. | Local authenticated Chrome checks at 1280 and 390 px forced a constraint rejection with no row, success or reset. Corrected double Enter and Activity reload showed one BHD 12.345 or USD 12.34 expense in separate households. Chat edit retry, cancellation and interrupted request checked. Node tests 5/5, typecheck and build passed. | Local test setup needed authenticated SELECT and transaction INSERT grants with RLS enabled. No migration or deployment. Existing lint errors in public/sw.js, sidebar-footer.tsx and emoji-picker.tsx. Check Activity before retrying an unconfirmed response. |
| 2026-12-26 | 1.2 | Added [local financial fixtures](tests/financial/README.md) and `pnpm test:financial`. | Two clean Supabase runs matched. Five ledger rows, June balances 112.655 BHD and 47.66 USD, July boundary expense 1.000 BHD. Authenticated nonmember reads and mutations denied. Node 5/5, typecheck and changed-file lint passed. | Three existing lint errors in public/sw.js, sidebar-footer.tsx and emoji-picker.tsx. Local grants only, no production migration or build changes. |
| 2026-12-28 | 1.3 | Fixed household currency and reporting zone, wallet units, decimal validation and per-currency reports. Added [upgrade and recovery guidance](docs/ledger-policy.md). | Two clean financial runs matched. BHD 12.345 → 12345 and USD 12.34 → 1234 persisted across preference changes. Bahrain midnight appeared only in July. Legacy rollback, chat grouping, DST, 390/1280 px Activity and Dashboard, Node 9/9, typecheck and build passed. | Existing lint errors in public/sw.js, sidebar-footer.tsx and emoji-picker.tsx. Legacy assignments require verified records. Local checks only, no hosted deployment or live AI call. |
| 2026-12-28 | 1.4 | Enforced [household and wallet permissions](docs/household-permissions.md) in SQL and scoped manual, chat, debt and receipt choices. | Legacy unlink, departure and rollback passed. Local upgrade preserved three baseline postings and blocked new invalid references. Same-currency controls, private and shared wallets, unlink, membership removal and rejoin passed. Two clean fixture runs matched. Chrome 390/1280 px checked destination reset, stale rejection, retry and reload. Node 9/9, typecheck and build passed. | Audit pre-existing memberships and shares before deployment. Three existing lint errors in public/sw.js, sidebar-footer.tsx and emoji-picker.tsx. No hosted changes. |
| 2026-12-28 | 1.5 | [Atomic debt payments and reversals](docs/debt-payments.md) lock the debt, preserve request identity and recalculate installment progress. Updated actions, forms, active types and financial fixtures. | Paid 100 against 500 and reversed to 500. BHD and USD Activity, wallets, reports, partial installments, overlapping requests, double reversal and injected rollback checked. Two clean financial runs matched. Chrome 390/1280 px, Node 9/9, typecheck and build passed. | Reconcile historical payments without verified request records before reversal. Coordinate migration and clients. Existing lint errors in public/sw.js, sidebar-footer.tsx and emoji-picker.tsx. No hosted changes. |
| 2026-12-29 | 2.1 | Replaced the starter [README](README.md) with local setup, optional receipt and chat configuration, verification and recovery instructions. | Fresh checkout, Node 24.22.3, pnpm 10.34.10 frozen install, 9/9 Node tests, recovery 1/1 and relative links passed. Applied all 15 migrations manually to disposable Supabase PostgreSQL with local GoTrue and PostgREST. Chromium created an account, rejected a bad password, redirected unauthenticated dashboard access to login, then accepted the corrected password and reloaded Dashboard without AI keys. | Unchecked pending a clean run of the documented CLI setup. Docker VFS exhausted the 8 GB workspace during Supabase initialization. Browser verification used separately started services and a local proxy. Full stack, financial fixtures, mail delivery and live AI untested. No hosted changes. |
| 2026-12-29 | 2.1 | Added the [hosted development setup](README.md#existing-supabase-cloud-development-project) and revised the acceptance check to use the existing Supabase project. | Fresh checkout at faa5a34, pnpm 10.34.10 frozen install and 9/9 Node tests passed. The Cloud proxy rejected the Auth connection with HTTP 403 before it reached Supabase. No hosted changes. | Hosted login and dashboard reload await network approval, public client configuration and a verified test account. Previous browser evidence covers only the separate local services. CLI startup remains unverified and was not retried. |
| 2026-12-29 | 2.2 | Added the [domain model](docs/domain-model.md) and [financial rules](docs/financial-rules.md) with current and proposed behavior. | An independent reader followed the guides, explained personal and shared access after revocation, and calculated BHD 87.655 available and 37.655 left in Groceries after spending 12.345. Checked links, example arithmetic and 9/9 Node tests, including rejected saves and retries. | Documentation only. Reviewed SQL and financial fixtures without running Supabase. |
| 2026-12-29 | 2.3 | Added the [architecture map](docs/architecture.md) and [workflow guide](docs/workflows.md). | Independent reader traced all four workflows and checked the examples. Clarified household selection, cash wallets and locale. Rendered links and 9/9 Node tests passed. Activity formats 12345 minor units as -BHD 12.345 for an en-US expense. | A local test double reproduced duplicate posting on retry after a failed receipt status update. Documentation only. No live AI, database or app session. |
| 2026-12-29 | 1.6 | [Atomic receipt approval](docs/receipt-approval.md) with guarded links, private replay history, typed action and recovery guidance. | Two matching financial fixture runs on disposable PostgreSQL 17, GoTrue and PostgREST. Observed lock contention and one three-row set. Injected split and status failures rolled back. BHD/USD, forged input, old clients, late callbacks and legacy duplicate preservation checked. Chromium 390/1280 px Enter retry and Activity reload passed. Node 9/9, typecheck and build with local font responses passed. | Registry failures and disk pressure interrupted CLI startup. Existing three lint errors. Coordinate approval downtime and migration separately. No hosted changes or historical repairs. |
| 2026-12-29 | 2.4 | Added [database](docs/database.md) and [testing](docs/testing.md) guides and an opt-in demo using the 1.2 fixtures. | Two clean `pnpm demo:financial` sessions (seed, inspect, test, reset) matched on PostgreSQL 17, GoTrue and PostgREST. Five rows, June 112.655 BHD and 47.66 USD, July 1.000 BHD expense. Permissions, payments and receipts passed. Interrupt, EOF and duplicate seed cleaned up. Remote Docker settings rejected. 11/11 Node tests and typecheck passed. Lint unchanged at 3 errors and 99 warnings. Full CLI stack and Storage API unverified. |
| 2026-12-29 | 2.5 | Linked all ten guides and six decision records from the [README](README.md). Distinguished technical choices from proposed scope and settlement rules. | Rendered local paths checked from README through guides, records and roadmap. All 11 Node tests passed. | Documentation only. SQL and financial fixtures inspected without running Supabase. Hosted login remains open under 2.1. |
| 2026-12-29 | 3.1 | Extracted [manual posting](src/modules/ledger/index.ts), [pure rules](src/modules/ledger/rules.ts) and [insert](src/modules/ledger/queries.ts). Kept the action contract and five success invalidations. | Chromium on global and household Activity redirected anonymous users, retained rejected forms and showed one corrected expense each after double Enter and reload. Wallets showed 99.310 BHD and 35.32 USD. Dropping a committed response showed the reconciliation warning and one row after reload. Before/after disposable fixtures matched. Node 12/12, typecheck and build with local font responses passed. | Double submission suppression is client-side. No server replay guarantee. Existing lint 3 errors and 99 warnings. Local services only. No migration or deployment. |
| 2026-12-29 | 3.2 | Shared household amount and time rules and typed receipt, debt and reversal RPC calls. [Writer inventory and tests](docs/transaction-writers.md) cover direct operations and confirmed chat through the existing manual action. | Disposable demo matched June 112.655 BHD and 47.66 USD before and after. Permissions, concurrency, replay and rollback passed. Chromium with local Auth, REST, completed receipt fixture and chat provider double showed all three expenses in both Activity scopes, wallet 93.755 BHD and 96.965 after reversal. Node 12/12, typecheck and build with local font responses passed. | Two runs missed the receipt lock observation window. Lengthened the test-only delay and retained the blocking assertion. Existing lint 3 errors and 99 warnings. No hosted login, live AI, Storage or Realtime verification. No migration or deployment. |
| 2026-12-29 | 3.3 | Moved reads into eight [domain modules](src/modules/), migrated page, action and chat callers and removed the shared query file. Failed reads now stop before empty defaults or profile creation. | Eleven signed-in comparisons with 22931a3 matched, including sorted, limited and member-filtered Activity. The [demo](tests/financial/fixtures.mjs) matched June 112.655 BHD and 47.66 USD. Revoking transaction or profile reads exposed failures and restoring access allowed fresh reads. Chromium checked global and household Activity and dashboards. Chat POST and tools ran with a local model double. | Node 13/13, typecheck and build with local font responses passed. Changed files had seven existing warnings. Full lint retained three errors and 99 warnings. Used the disposable demo after stopping the CLI download. No hosted access, migration or deployment. |
| 2026-12-29 | 3.4 | [Financial scope](docs/decisions/scope.md) now distinguishes all verified memberships from one household. Member filters remain separate. Global creation requires a choice with multiple destinations. Chat switches clear pending proposals. | Isolated Chromium verified household switches, member filters, empty membership, keyboard and mobile entry, cancellation, revoked access and retry, reload and wallet balance, chat with a local model double, receipt approval and debt payment. Two fresh demo runs matched main at five rows and June closing balances of 112655 BHD and 4766 USD minor units. All 15 Node tests, typecheck, changed-file lint and production build passed with local font files. | Full lint retains baseline errors in public/sw.js, sidebar-footer.tsx and emoji-picker.tsx. Used the documented minimal services because the Supabase CLI was unavailable. No hosted AI, Storage or Edge Functions exercised. No migration or deployment. |
| 2026-12-29 | 3.5 | Shared Activity, the dashboard report, envelopes, debts and wallets in feature components. Pages resolve route parameters. Kept the existing shared receipt view, separate settings and user-wide wallets. | Chromium at 1350 and 390 px with disposable local users verified both Activity receipt links, Escape, unmatched receipts, member filters, mobile cancellation, invalid amount and retry. A 1.125 BHD expense appeared once after reload, only in its household. Both wallet routes showed 109.530 BHD. Checked both scopes for all seven route pairs, streamed skeletons, June currency reports, empty states and conflicting household query/path selections. All 16 Node tests, typecheck, changed-file lint, diff check and production build with local fonts passed. The minimal financial demo passed and reset with five rows and June closing balances of 112655 BHD and 4766 USD minor units. | Full Supabase CLI image extraction exceeded disk space. Full lint retains errors in public/sw.js, sidebar-footer.tsx and emoji-picker.tsx. Local production Chromium received HTML for the swe-worker script. Offline operation and live Realtime delivery remain unverified. No migration or deployment. |
| 2026-12-30 | 3.6 | Extracted scope decisions, receipt allocations and chat proposal validation. Wallet and debt forms share day parsing. Updated the [ownership map](docs/architecture.md) and [workflow diagram](docs/workflows.md). | All 19 tests, typecheck, changed-file lint, diff and production build with local fonts passed. Pure rules loaded with only expected dependencies. Client scripts contained the synthetic public marker and no private marker. Two clean minimal financial runs matched main at five rows and June closing balances of 112655 BHD and 4766 USD minor units. Chromium checked cancellation, precision correction, both Activity scopes at 1350 and 390 px respectively, and receipt approval on a fresh reload. | Supabase CLI unavailable. Used disposable PostgreSQL, GoTrue and PostgREST. No live AI or Storage. Full lint retains errors in public/sw.js, sidebar-footer.tsx and emoji-picker.tsx. |
| 2026-12-30 | 3.6 follow-up | Moved 27 feature UI files and three assistant files. Moved debt and wallet form rules, direct receipt, wallet and debt queries, and workflow tests into their owners. Kept route and server action entry points, shared fixtures and test discovery. | All 19 previous tests plus two form tests passed. Typecheck, diff, local links and production build with local fonts passed. Changed-file lint had five existing warnings. Two disposable runs matched main at five rows and June closing balances of 112655 BHD and 4766 USD minor units. Chromium verified both Activity scopes at 1350 and 390 px, cancellation, precision correction, switching into the household dashboard, receipt approval, wallet creation and edit, and debt payment (12.345 less 1.125 left 11.220 BHD). A simulated chat proposal appeared in Activity only after confirmation. | Full lint still reports the same three unrelated errors. Used minimal local services and a simulated model stream. No live Storage, AI or hosted data. |
| 2026-12-30 | 4.1 | [Guided setup](docs/guided-setup.md) with account-scoped browser progress, explicit household choice, wallet recovery and manual posting. Added atomic household creation and private replay history for all creation forms. | Chromium at 390 and 1350 px covered solo, invited and returning users, invalid invite correction, keyboard cancellation, reload, dismissal and skips. One 12.345 BHD expense left 87.655 cash and 37.655 budget. Dropped household and wallet replies reconciled without duplicates. Two disposable PostgreSQL, GoTrue and PostgREST runs matched five rows and June 112655 BHD and 4766 USD minor units. Forced rollback, concurrent requests and replay after departure and deletion passed. Node 25/25, typecheck, changed-file lint, diff and production build with local fonts passed. | Full lint retains three unrelated errors. Supabase CLI unavailable. Login page errors and Settings hydration warning observed during browser runs. No offline or Realtime verification. Progress stays in one browser. Production migration and rollout require separate approval. |

**Phase 3 exit assessment.** The [ownership map](docs/architecture.md#start-in-the-owning-module) traces household selection, Activity and manual posting, chat confirmation, receipts, debts and wallets from each module’s UI to its rules, queries or explicit cross-domain writer, and tests. Chat delegates confirmed writes to ledger. Receipt approval and debt payments use the ledger RPCs. Next.js entry points and shared test infrastructure remain outside modules. Dashboard and envelope components remain in their documented feature directories. This assessment covers the core workflows above and does not claim every screen has moved.
