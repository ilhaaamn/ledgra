# Financial integration tests

From the repository root, install dependencies with `pnpm install --frozen-lockfile`.
Use Bash, Node 22.6+, a running local Docker engine and the Supabase CLI
(tested with 2.109.1). Leave local ports 55320–55322 free. The first run
may download Supabase images.

```sh
pnpm test:financial
```

The runner copies the repository migrations into a temporary project. It starts
a fresh local database twice, checks each result against expected values and
compares the two summaries. The project ID printed at startup is unique to
this run. No application credentials or hosted database are needed.

In this disposable project only, the runner grants the authenticated role
table privileges on the nine fixture tables so requests reach row-level security.
It never disables RLS. The tests use ordinary signed-in users and the real
wallet, envelope and monthly readers with a test session in place of Next cookies.
Each owner is a nonmember of the other household. A third user belongs to both
and can see the shared wallet, while the private wallet remains owner-only.

| June 2026 | Opening | Income | Expense | Closing |
| --- | ---: | ---: | ---: | ---: |
| A, BHD | 100.000 | 25.000 | 12.345 | 112.655 |
| B, USD | 50.00 | 10.00 | 12.34 | 47.66 |

The runner uses UTC. A reports in Asia/Bahrain and B in America/New_York. A's
June expense occurs one millisecond before July. The 1.000 BHD expense at
July 1 midnight belongs to July alone, leaving 111.655 BHD. The standalone
debt and pending receipt create no ledger entries. Output is in minor units.

Success ends with `Both clean runs matched.` A failed assertion exits nonzero.
The exit trap stops only the generated project and discards its test data.
If forcibly killed, check the printed project ID against `docker ps -a`
before using `supabase stop --project-id <printed-id> --no-backup` for that
test project. Never reset an existing developer database for this suite.

See [ledger policy and legacy rehearsal](../../docs/ledger-policy.md) for the separate pre-upgrade check.

## Permission checks

After the five-row baseline, a third household with the same currency isolates
authorization from currency validation. The [creation action](../../docs/guided-setup.md)
uses an ordinary signed-in client. The invitation action uses the local service
key after authenticating the caller. The fixture forces a membership failure
inside the creation transaction and checks that no receipt or household remains.

Each cycle must print `Household permissions, atomic rollback, duplicate, departure and deletion replay passed`. Checks cover allowed
wallets, denied references and changes, removal, stale sessions and valid
rejoining without restoring prior shares. See [household permissions](../../docs/household-permissions.md).

## Debt payment checks

Each clean cycle runs [payments.mjs](../../src/modules/debts/tests/payments.mjs) with signed-in clients. It
checks BHD and USD through server actions, Activity and wallet readers,
concurrent requests, retries, installments, edit restrictions and ordinary
deletion. A disposable trigger raises an error on the debt update after the
expense insert or removal. The suite verifies rollback and removes the trigger
in a finally block. See [payment and recovery rules](../../docs/debt-payments.md).

## Receipt approval checks

[receipts.mjs](../../src/modules/receipts/tests/receipts.mjs) exercises ordinary authenticated RPC calls and
the real server action. A disposable trigger fails a later split, then delays
posting so the test can observe database lock contention. The suite checks
old-client rejection, forged requests, late callbacks, ambiguous historical
links, balances, Activity, BHD/USD conversion and replay after deletion.
See [approval and recovery](../../docs/receipt-approval.md).

Both runners execute `creation-gate.mjs` against the closed migration before
releasing the RPC for the financial fixtures. The regression uses the actual
operator scripts inside a rolled-back transaction. It checks a documented
departure, missing approval, an additional incomplete household, membership
completion, stale service-role writes, explicit release, pause and reopening.
It models the gap between requests and does not prove a live deployment drain.

For two disposable Docker runs without the Supabase CLI, run from the root
with the demo images installed. Compare the closing totals and JSON summaries.

```sh
for cycle in 1 2; do
  printf 'seed\ninspect\ntest\nreset\n' | npm run demo:financial || exit 1
done
```
