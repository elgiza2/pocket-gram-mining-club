<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules (TALON)

- Game tables use the `tln_` prefix: this Supabase project also hosts other apps' tables (`talon_*`, mail tables), so never touch those.
- All `tln_*` access is server-only through the service role with no RLS policies; players are Telegram users, not Supabase Auth users.
- Every balance change goes through the plpgsql `tln_*` functions (claim, ad view, task, payment, withdraw) so concurrent calls stay atomic; client math in `src/lib/game/economy.ts` only mirrors them for display.
- Server functions authenticate with `tgAuth` (`src/lib/tg-middleware.ts`), which verifies Telegram initData with Telegram's Ed25519 key; never trust a client-sent user id.
- Browser-only helpers must not use the `.client.ts` suffix (import protection blocks them from SSR); keep them SSR-safe instead.
- Scheduling has no pg_cron: `/api/public/cron` is an idempotent tick driven by the GitHub Actions workflow, the bot webhook and the admin "Run scheduler" button; broadcast batches claim their cursor optimistically so ticks never double-send.
- Economy numbers live in the `tln_config` row `economy` (editable in /101); code defaults in `src/lib/game/catalog.ts` must match the seeded values.
- GRAM payments are matched on-chain by a unique memo comment via tonapi; never mark a payment paid without a matching transaction hash.
- Keep channel caption and keyboard delivery policy in the shared channel-post helper so manual and scheduled posts cannot drift.
