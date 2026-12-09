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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- **Backend is the owner's own Supabase project, deployed on Vercel.** Never enable Lovable Cloud. Why: the owner chose this hosting.
- **No demo or mock mode.** Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` the app only shows the "Conexão pendente" notice. Why: the owner rejected a demo mode.
- **Schema lives in `supabase/sql/*.sql`, pasted into the Supabase SQL Editor**, and must stay re-runnable. Why: the platform does not write `supabase/migrations/` here.
- **No Supabase Edge Functions.** Server logic is TanStack server code: `src/lib/*.functions.ts`, `src/lib/robot/*.server.ts` and `src/routes/api/public/robot-tick.ts`. Why: the platform blocks edge function folders on this stack.
- **No server-side secrets.** The server uses only the publishable key; privileged work goes through `security definer` SQL functions guarded by the admin role or the worker secret stored in the database. Why: the owner configures nothing but two public env vars.
- **All UI data access goes through `getBackend()` (`src/lib/backend/`)**, called only in the browser. Why: the session lives in the device, and one seam keeps Supabase calls out of components.
- **Robot rules are pure code in `src/lib/robot/` (`engine.ts`, `process.ts`, `phase.ts`)** with tests in `src/test/robot-rules.test.ts`. Pattern names never leave the server. Why: the strategy must not be revealed and the rules must stay testable.
- **Images the app serves are real files in `src/assets/`**, not Lovable asset pointers. Why: asset pointer URLs only resolve on Lovable hosting, not on Vercel.
- **Emoji shown in the UI render through `<Emoji>`** (Apple-style images). Why: they must look the same on Android.
