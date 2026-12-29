# Testing Ledgra

From the repository root use Node 22.6+, pnpm 10 and a local Docker engine
on `unix:///var/run/docker.sock` with Linux containers. Run
`pnpm install --frozen-lockfile` once. No app server, environment file,
Supabase login or hosted credentials are needed for the demo.

## Explore a disposable household

Run `pnpm demo:financial`. At each prompt enter the next command below.
Repeat the whole session with a new `pnpm demo:financial` invocation.

| Command | What to check |
| --- | --- |
| `seed` | A unique project starts. The first run may pull three public images. Two owners and a shared member populate [the financial fixtures](../tests/financial/fixtures.mjs) with synthetic wallets, an envelope, a debt and a pending receipt. |
| `inspect` | The shared member sees five transactions. June closes at 112655 BHD minor units (112.655) and 4766 USD minor units (47.66). |
| `test` | Look for the five-row summary and passing household permissions, atomic payment and receipt checks. These checks create and change additional demo rows. |
| `reset` | Wait for `Reset verified` and the project ID. The process exits. Both sessions should have different IDs and identical totals. |

Timestamps print in UTC. The BHD expense of 12345 is one millisecond before
July in Bahrain. The next 1000 belongs to July, leaving 111655. The USD
household reports in New York. See the [expected balances](../tests/financial/README.md).

The [demo runner](../tests/financial/demo.mjs) accepts no targets or account
arguments. It checks the Docker context and host, pins the local socket,
generates disposable credentials and uses random loopback ports. It runs
PostgreSQL 17, GoTrue and PostgREST directly. The [bootstrap](../tests/financial/demo.sql)
provides minimal Storage tables and a publication for migration compatibility.
A logical replication warning is expected. The demo exercises real signup,
RLS, RPCs and application readers with session wiring supplied by the fixtures.
It does not test the Supabase gateway, Storage API, Realtime delivery, Edge
Functions, Next.js login or the browser UI.

A wrong command, EOF or Ctrl+C ends the session and triggers cleanup.
Restart from `seed` in a fresh invocation. After a hard kill or Docker
failure, replace `PRINTED_ID` below with the exact disposable project ID.

```sh
docker --host unix:///var/run/docker.sock ps -a --filter label=ledgra.demo=PRINTED_ID
```

Verify each matching container belongs to that run before removing it with
`docker --host unix:///var/run/docker.sock rm -fv CONTAINER_ID`. Never reset
an existing database to clean up a demo.

## Other checks

- Run `node --experimental-strip-types --test tests/*.test.mjs` for unit
  tests and demo guard checks. Run `pnpm typecheck` and `pnpm lint` for code
  changes, plus `pnpm build` for routing, rendering or build changes.
- For the separate Supabase CLI path, follow the [financial suite](../tests/financial/README.md)
  and run `pnpm test:financial` in Bash. It provisions two clean cycles
  automatically and compares their summaries. Both paths apply the same
  [test grants](../tests/financial/grants.sql) and keep RLS enabled.
- See [database changes](database.md) for migrations and active client types.
