# Design system rollout: Berd-derived UI on ThoughtB colours

Status: PR #24 (`feat/berd-design-system`). Frontend only. No backend, data, API or LAWS changes.
Source of truth for the system itself: `DESIGN.md`. This file covers how to ship it, how to use it, and how to finish migrating older screens.

## 1. What changed
- `frontend/src/index.css`: radius scale (6/12/18/24px) plus `rounded-input`, `rounded-overlay`, `rounded-modal`, `rounded-composer`; shadow tokens `shadow-card|elevated|popover|modal`; `info` and `warning` state colours; motion tokens; menu/dialog surfaces made solid (no blur); icon-only buttons stay square at the mobile touch minimum.
- `frontend/src/components/ui/`: `button` (pill, h-7..h-10, default h-9), `input`/`textarea` (`rounded-input`, h-9), `dialog`/`alert-dialog` (`rounded-modal`, `shadow-modal`), `popover`/`dropdown-menu` (`rounded-overlay`, `shadow-popover`). New: `badge.jsx`, `card.jsx`.
- `frontend/src/pages/ChatPage.jsx`: composer uses `--radius-composer` and `--shadow-card`.
- `frontend/src/pages/TeamWorkspace.jsx`: no longer overrides primitive radii.
- Docs: `DESIGN.md` rewritten, `AGENTS.md` conventions updated, this file added.

Colours and fonts are unchanged (gold `#c8a96e` on warm dark, Inter + EB Garamond).

## 2. Ship it to the website
The frontend is a Netlify site (`tbfrontend`) built from `frontend/`. The backend (Railway) is untouched, so no backend deploy is needed.

1. Check PR #24 is up to date and its checks pass. Locally: `cd frontend && npm ci && npm run lint && npm run build`.
2. Preview before merging. In Netlify, use the PR's deploy preview if Deploy Previews are on (Site configuration, Build and deploy). Otherwise run the branch locally (`npm run dev`) next to `main` on another port.
3. Walk the checklist in section 5 at desktop width and at phone width (about 390px).
4. Merge PR #24 into `main`.
5. Netlify builds from `main`. If auto-deploy is off, trigger it manually (Deploys, Trigger deploy). `VITE_*` values are baked in at build time, so do not change them as part of this rollout.
6. Hard refresh the live site (or open it in a private window). The service worker can serve the old bundle: DevTools, Application, Service Workers, Unregister.
7. Re-run the checklist on the live site.

## 3. Roll back
- Fastest: Netlify, Deploys, pick the last good deploy, Publish deploy.
- Clean: `git revert -m 1 <merge-commit>` on `main`, push, let Netlify rebuild.
No data migration is involved, so rollback is safe at any time.

## 4. Using the system in new code
Use primitives from `frontend/src/components/ui/` and semantic tokens. Do not add raw hex or `rgba()`.

| Need | Use |
| --- | --- |
| Button | `<Button>`; one `default` per view; same size per zone; icon-only needs `aria-label`; `type="button"` unless it submits. Never set a radius on it. |
| Static label or state tag | `<Badge variant="default\|outline\|primary\|success\|info\|warning\|destructive">` (6px corners, never looks like a button) |
| Object boundary (entry, tension, decision) | `<Card>` (18px). Never nest. Lists are divided rows, not card grids. |
| Text field | `<Input>` / `<Textarea>` (12px, h-9) |
| Menu / popover | `DropdownMenu` / `Popover` (18px, `shadow-popover`) |
| Blocking decision | `Dialog` / `AlertDialog` (24px, `shadow-modal`); never stack dialogs |
| AI-inferred relationship | `Badge` "Unreviewed" plus quote (editorial font, in quotes), date and entry link; confirm/reject beside it |

Nesting: an inner rounded surface drops one radius step (`md` then `sm` then `xs`).
Colour: gold is action and selection only. Red, green, blue and amber are state only. Tension vs reinforcement must also differ by line style and label.

## 5. Visual check after deploy
Compare against `main` at desktop and ~390px width.
- Buttons: pills everywhere; default height is 36px (was 32px). Look for toolbars or rows that now feel tall or crowded.
- Icon-only buttons: round, not oval, at phone width.
- Inputs and textareas: 12px corners, gold focus ring, readable placeholder.
- Dialogs and alert dialogs: 24px corners, solid surface, buttons wrap cleanly on phone.
- Dropdown menus and popovers: 18px corners, no blur, rows 12px.
- Chat composer: 28px corners, send button circular, textarea grows to several lines without clipping.
- Team workspace: buttons and inputs follow primitives (no leftover square or 10px radii).
- Graph, concept drift, contradictions, influence, temporal views: unchanged colours; any buttons inside them follow the new shape.

## 6. Finish migrating older screens (next PRs, one view each)
These still use inline styles and raw hex, so they only partly pick up the new look:
`ContradictionWorkflow`, `ConceptDriftTimeline`, `InfluenceTrees`, `ThoughtGraph`, and the hard-coded colours in `TeamWorkspace`.
Per view:
1. Replace hand-styled `<button>` with `<Button>`; inputs with `<Input>`/`<Textarea>`; status chips with `<Badge>`.
2. Replace raw colours with tokens (`bg-card`, `text-muted-foreground`, `border-border`, `text-destructive`).
3. Remove one-off `borderRadius` and `boxShadow` values; use the radius and shadow tokens.
4. Run `npm run lint && npm run build`, check the view at phone width, and state in the PR what was and was not verified.

## 7. Open decisions
- Light theme: add a token set, or stay dark-only.
- Composer radius: 28px now (Berd uses 40px).
- Default button height: 36px now; revert to 32px by changing `default` and the icon sizes in `button.jsx` if rows feel too tall.
