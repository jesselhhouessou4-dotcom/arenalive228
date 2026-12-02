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

- Public match reads use a bounded, publishable-key server function and a route loader; this makes direct links render without relying on browser-only fetching.
- Keep SSR Query cache integration in the router with provider wrapping disabled, because the root already owns the QueryClientProvider.
- Keep sport position choices in POSITIONS_BY_SPORT and reuse PositionSelect for editing; preserve legacy strings and nullable positions without rewriting stored data.
- Keep court SVGs and pointer interactions isolated in LineupTerrain; persist percentage coordinates per match/team/sport in browser storage so court-only changes need no schema changes and remain touch-compatible.
- Basketball half-courts use versioned browser-storage keys, normalize legacy percentages into the new board, and clamp by measured chip size; leave football rendering and storage untouched to prevent cross-sport regressions.
- Delegated admin rights (grant admin, manage events) live in public.admin_permissions, written only by super admins and checked server-side via has_admin_permission; UI flags in useAuth only mirror them.
- Santa draws cap repeats per giver→recipient pair (c_max in santa_generate_assignments) and prefer least-used recipients, so changing the cap is a one-line SQL change.
