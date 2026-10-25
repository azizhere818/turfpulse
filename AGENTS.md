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

## Admin portal
- Put the owner dashboard under the managed `_authenticated` gate and keep `/admin/login` public; `/auth` forwards to this login so protected navigation uses one session gate.
- Use authenticated server functions and owner-scoped database policies for admin reads and booking changes; client state never grants permissions.
- Store admin roles separately from venue assignments and profiles; role plus venue assignment is required to access venue records.
- Compute complete analytics in database functions and paginate management lists so totals are not truncated by API row limits.
- Keep admin metric calculations in browser-safe pure helpers with concrete rule tests.
