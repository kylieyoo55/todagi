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

## Todagi architecture
- Product rules (trial 5 min, guest prompt 10 min, friend limit, crisis keywords) live as pure functions in `src/lib/rules.ts` with tests in `src/test/rules.test.ts`; screens import them, never re-implement. Why: one tested source for owner rules.
- All user-visible text goes through `useT()` keys in `src/lib/i18n.tsx` with both `ko` and `en`. Why: the app is language-switchable.
- Client state (auth, prefs, friends, messages) lives only in `AppStateProvider` (`src/lib/app-state.tsx`), which holds the single `onAuthStateChange` listener; guests persist to localStorage, signed-in users to the database. Why: guests chat without accounts and their chats move to the account on first sign-in.
- AI text and voice calls stay on the server (`src/lib/chat.server.ts`, `src/routes/api/tts.ts`, voice typing in `src/routes/api/stt.ts`) via `@lovable.dev/ai-gateway`. Why: keys and prompts never reach the browser.
- Friend photos: bundled defaults are `src/assets/characters/<gender>-<age>-<n>.asset.json`; an admin-set `characters.photo_url` overrides them, uploads go to the private bucket and are served by `/api/public/character-photo/*`. Why: public buckets are blocked.
- Page frame is `Screen` in `src/components/todagi-ui.tsx`: phones get the app column with `TabBar`; from `md` up it adds the top navigation and footer (`nav`) and a wide layout (`wide`, home only). Why: the owner wants a separate tablet/desktop design without duplicating screens.
- Friends a person has left are remembered (`past_friends` table for accounts, `past` in guest storage) and the admin exemption from limits is passed into the rule functions as `isAdmin`; the database trigger applies the same exemption. Why: limits must hold on the server too.
- The logo is the PNG set in `public/` (`favicon.png`, `icon-*.png`, `apple-touch-icon.png`), shown in the app by the `Logo` component. Why: one source for header, footer and install icons.
- The chat page uses `Screen fill` (pinned to the visible screen height via `--app-h` from `useViewportHeight`); it follows `--app-top` too and locks the document with `html.chat-lock`; only the message list scrolls, by setting its `scrollTop`, never `scrollIntoView`. Typing boxes are 16px on phones (rule in `src/styles.css`) so focus never zooms the page. Why: the message box must always stay on screen, also above the phone keyboard.
