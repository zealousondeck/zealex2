<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

- Route-transition loading feedback is rendered once in the root layout using the reusable Zealex loading screen, so every page switch stays visually consistent.
- Keep the floating Zealex assistant mounted once in the root layout so public and authenticated pages share one in-memory conversation without route duplication.
- Keep the iOS/Android app in a top-level `expo/` workspace separate from the TanStack website so native tooling and dependencies remain isolated.
- The phone app may use the same public Cloud project credentials as the website, with user-scoped access controls; never bundle service-role or provider secrets into the app.
