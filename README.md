# Ledgra

Ledgra helps households track income, expenses and debt, see wallet balances and budget with envelopes. See the [product brief](README-PRD.md) for the wider plan.

## Run locally

Use Node.js 22.6+ and pnpm 10. Run `pnpm install --frozen-lockfile` at the checkout root. Choose **one** Supabase setup below. Keep `.env.local` at the repository root and out of Git. Restart Next.js after changing it.

### Existing Supabase Cloud development project

Use an approved project that already has Ledgra’s schema and a verified test account. Set just these two values in `.env.local` using the project’s public client configuration.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<public-anon-key>
```

Run `pnpm dev`, open [Sign in](http://localhost:3000/login) and enter the test account credentials in the password form. Choose **Sign in** and reload `/dashboard`. The **Dashboard** heading should remain visible.

This check needs no Docker, Supabase CLI, service-role key or AI provider. The project may also serve the live app. Leave records, migrations and settings untouched. If access or email confirmation blocks sign-in, ask the project owner for access.

### Disposable local Supabase

Start Docker and use Supabase CLI 2.109.1 (the version used by the financial fixtures). The first run downloads images and applies [migrations](supabase/migrations) to a new local database.

```sh
supabase start -x studio,edge-runtime,logflare,vector,realtime,imgproxy,storage-api,mailpit,postgres-meta
supabase status -o env
```

Keep the status output private. Copy the following **local** values into an untracked `.env.local` at the repository root. Replace each placeholder with its value.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=<API_URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY>
SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY>
```

Only the first two values go to the browser. The service role is for server-side household and receipt actions. Never give privileged keys a `NEXT_PUBLIC_` prefix.

Run `pnpm dev` and open [Ledgra](http://localhost:3000). Enter a test email and password and choose **Create an account**. Local email confirmation is disabled, so if prompted to check email, sign in directly. Reload `/dashboard` and look for **Dashboard**. No AI account is needed. If Google Fonts is unreachable, the development server uses fallback fonts.

Stop Next.js with Ctrl+C and the local stack with `supabase stop`. To rebuild a **disposable** running database from migrations, use `supabase db reset --local`. This erases local data.

## Optional services for the local stack

For automatic live updates, local mail, storage and Edge Functions, stop the reduced stack and run `supabase start` without exclusions. Use synthetic data only. Enabling AI sends data to external providers.

- **Receipt extraction (Sumopod).** Put `SUMOPOD_API_KEY` in `supabase/functions/.env` with optional `SUMOPOD_BASE_URL` and `SUMOPOD_VISION_MODEL`. Run `supabase functions serve process-receipt --env-file supabase/functions/.env`. Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the function. Upload a receipt in Receipts. The server sends its ID to [process-receipt](supabase/functions/process-receipt/index.ts). Check the result before approval.
- **Chat (OpenRouter).** Add `OPENROUTER_API_KEY` and optionally `AI_CHAT_MODEL` to `.env.local`, then restart Next.js.

## Verify

Run `node --experimental-strip-types --test tests/*.test.mjs` for unit tests. For database checks, follow the [financial fixtures](tests/financial/README.md) and run `pnpm test:financial` in Bash. It uses a separate disposable project.

## Password recovery

Before deploying, open **Authentication → Email Templates → Reset password** in the hosted Supabase project. Set the subject to **Your Aledgra password reset code** and paste [the recovery template](supabase/templates/recovery.html) into the body. Save it when the new page is available. The default link template does not display the `{{ .Token }}` code this form needs. Local Supabase loads the template from `supabase/config.toml` on startup.

For a local check, use the full stack above and open the Mailpit URL from `supabase status`. To check delivery, use a test account at `/login`, select **Forgot password?**, and request a code. Enter it with matching new passwords. Confirm the new password works, the old password fails, and the used code is rejected. After a refresh, enter the email and choose **I already have a code** to resume.

Run `node --experimental-strip-types --test tests/password-recovery.test.mjs` on Node 22.6+ for the mocked Auth check.

## Contributor guides

- Start with the [domain model](docs/domain-model.md) and [financial rules](docs/financial-rules.md) for ownership and worked examples.
- Trace a save through the [architecture](docs/architecture.md), [workflows](docs/workflows.md) and [database](docs/database.md). Use the [testing guide](docs/testing.md) to reproduce it locally.
- Check [ledger units and calendar](docs/ledger-policy.md), [household permissions](docs/household-permissions.md), [debt payments](docs/debt-payments.md) and [receipt approval](docs/receipt-approval.md) before changing data or retrying a write.

### Decision records

**Accepted** identifies a technical choice established in this codebase. **Proposed** identifies future behavior. Open product questions still need a decision.

- Which records can I read or change? See [scope](docs/decisions/scope.md) and [wallet sharing](docs/decisions/wallet-sharing.md).
- How does a report count an entry? See [currency](docs/decisions/currency.md), [timezone](docs/decisions/timezone.md) and [rounding](docs/decisions/rounding.md).
- What happens if a save fails or the reply is lost? See [atomic writes](docs/decisions/atomic-writes.md).
