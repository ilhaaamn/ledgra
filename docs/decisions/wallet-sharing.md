# Share wallet use within a household

**Accepted** for posting permissions.

Only the owner manages shares. A member can post without a wallet, use an active personal wallet or use an active wallet shared with the destination household, subject to [currency checks](currency.md). Sharing with Home gives another member no right to use that wallet in Travel.

[Database checks](../../supabase/migrations/20261228000000_household_permissions.sql) enforce access at submission through `check_household_references`. A picker alone could retain a revoked choice. If the owner leaves, `end_wallet_shares` removes their shares there. Refresh stale choices after a rejection.

Making every household wallet communal would expose private wallets. Under the [current permissions](../household-permissions.md), members can still see historical household transactions after wallet access ends. Changing or deleting a linked entry requires wallet access. See the [revocation and departure fixtures](../../tests/financial/fixtures.mjs).
