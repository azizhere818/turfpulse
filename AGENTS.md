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

## Payment integration
- Keep payment credentials and verification in TanStack Start server functions; use the existing server runtime instead of adding Supabase Edge Functions, because this project runs on TanStack Start.

## Database provider
- Use only the owner's external Supabase project for app data and authentication; never route app queries or auth through Lovable Cloud, because the owner requires one external source of truth.
