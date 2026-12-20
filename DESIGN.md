---
name: ThoughtB
description: A private, editorial journaling workspace. ThoughtB colours and type on the Berd UI design system (shape, elevation, components), documented from frontend/src/index.css.
colors:
  background: "#0f0e0b"
  foreground: "#e8dcc8"
  card: "#15130f"
  popover: "#1b1812"
  sidebar: "#0c0b09"
  primary: "#c8a96e"
  primary-foreground: "#17130b"
  secondary: "#29251d"
  muted: "#211e17"
  muted-foreground: "#9c8b6e"
  accent: "#342d20"
  border: "rgba(180,140,80,0.18)"
  input: "rgba(180,140,80,0.25)"
  ring: "#c8a96e"
  destructive: "#e07070"
  success: "#6aba6a"
  info: "#7ea3c9"
  warning: "#d9a85a"
typography:
  display:   { fontFamily: "font-editorial", fontSize: "text-6xl", fontWeight: "font-normal", lineHeight: "leading-none", letterSpacing: "tracking-tight" }
  headline:  { fontFamily: "font-editorial", fontSize: "text-2xl", fontWeight: "font-normal", lineHeight: "leading-tight", letterSpacing: "tracking-tight" }
  title:     { fontFamily: "font-sans", fontSize: "text-lg", fontWeight: "font-semibold", lineHeight: "leading-none", letterSpacing: "tracking-tight" }
  body:      { fontFamily: "font-sans", fontSize: "text-sm", fontWeight: "font-normal", lineHeight: "leading-relaxed" }
  reading:   { fontFamily: "font-editorial", fontSize: "text-lg", fontWeight: "font-normal", lineHeight: "leading-relaxed" }
  label:     { fontFamily: "font-sans", fontSize: "text-xs", fontWeight: "font-medium", lineHeight: "leading-none", letterSpacing: "tracking-wide" }
rounded:
  rounded-xs: "6px"
  rounded-sm: "12px"
  rounded-md: "18px"
  rounded-lg: "24px"
  rounded-full: "999px"
  rounded-composer: "28px"
spacing:
  h-7: "1.75rem"
  h-8: "2rem"
  h-9: "2.25rem"
  h-10: "2.5rem"
  touch-min: "44px (--tb-touch-min, mobile)"
  max-w-3xl: "48rem"
  max-w-5xl: "64rem"
components:
  button-primary:   { backgroundColor: "{colors.primary}", textColor: "{colors.primary-foreground}", rounded: "{rounded.rounded-full}", height: "{spacing.h-9}", padding: "0 1rem" }
  button-ghost-icon:{ backgroundColor: "transparent", textColor: "{colors.muted-foreground}", rounded: "{rounded.rounded-full}", height: "{spacing.h-9}", width: "{spacing.h-9}" }
  input-default:    { backgroundColor: "transparent", textColor: "{colors.foreground}", rounded: "{rounded.rounded-sm}", height: "{spacing.h-9}", padding: "0 0.625rem" }
  card-default:     { backgroundColor: "{colors.card}", textColor: "{colors.foreground}", rounded: "{rounded.rounded-md}", padding: "1.5rem" }
  badge-secondary:  { backgroundColor: "{colors.muted}", textColor: "{colors.foreground}", rounded: "{rounded.rounded-xs}", padding: "0.125rem 0.5rem" }
  chat-composer:    { backgroundColor: "rgba(232,220,200,0.045)", textColor: "{colors.foreground}", rounded: "{rounded.rounded-composer}", padding: "10px 12px 10px 18px" }
  nav-item-active:  { backgroundColor: "{colors.accent}", textColor: "{colors.foreground}", rounded: "{rounded.rounded-sm}", padding: "0.375rem 0.75rem" }
---

# Design System: ThoughtB

## 1. Overview

**Creative North Star: "The Private Study"**

A quiet room with a lamp on. Dark, warm, unhurried, a little literary. The interface holds the user's writing and the patterns found in it, and never competes with either.

ThoughtB's **colours and typefaces are its own** (warm dark surfaces, gold accent, Inter + EB Garamond). Its **UI system (shape scale, elevation, component rules, naming)** is adapted from Berd (Apache-2.0, github.com/block/berd). Where this file says **Current**, it describes the code. **Direction** is intent not yet adopted and is not binding.

Reject the anti-references in `PRODUCT.md`: not a productivity dashboard, not gamified, not a chatbot wrapper, not a feed of insight cards, not a marketing site wearing product chrome, not novelty-first AI visuals.

**Key characteristics**
- Semantic tokens first: `bg-card`, `text-foreground`, `border-border`, never raw values.
- Gold is the single accent: primary action, focus, selection.
- Quiet, dense, legible chrome. Writing surface comes first.
- One editorial voice: serif for reading and writing moments, sans for controls.
- Tokens live in `frontend/src/index.css`; primitives live in `frontend/src/components/ui/`. Change those first when the system needs to evolve.

## 2. Colors

**Current.** Dark-only (`<html class="dark">`). `index.css` defines brand tokens (`--tb-*`), maps them to the shadcn contract (`--background`, `--card`, `--primary` ...) and exposes them to Tailwind via `@theme inline`.

Surfaces step up from the page: `background` < `sidebar` < `card` < `popover` < `muted`.

- `--primary` / `--primary-foreground`: gold on ink. Primary action, active state, focus ring.
- `--foreground`, `--muted-foreground`: body and secondary text (muted is solid, at least 4.5:1).
- `--card`, `--popover`, `--muted`, `--secondary`, `--accent`: surfaces and low-emphasis fills.
- `--border`, `--input`, `--ring`: structure, control boundaries, focus.
- `--destructive`, `--success`, `--info`, `--warning`: state only.
- `--chart-1..5`: muted data hues for graph, drift and influence views.

### Named rules
**The Token Contract Rule.** Use semantic utilities (`bg-card`, `text-muted-foreground`, `border-border`). Touch `index.css` only to evolve the system, never to fix one screen.
**The State Color Rule.** Red, green, blue and amber are for state. Gold is for action and selection. If a colour does not communicate status or selection, remove it.
**The Contradiction Color Rule.** Tension and reinforcement are encoded by line style and label as well as colour.
**The No Raw Color Rule.** New code adds no raw hex or `rgba()`. Add or reuse a token. (Older views, `TeamWorkspace` and some `index.css` utilities still carry raw values; migrate when touched.)
**The Theme Rule.** The app is dark-only. A light token set is an open decision, not a license to branch on theme in feature code.

## 3. Typography

**Current.** `font-sans` = Inter. `font-editorial` = EB Garamond (alias `--font-brand`).

- **Writing and reading** (entry body, biography, chat answers, quoted evidence): `font-editorial`, generous line height, 65 to 75 characters per line.
- **Controls, labels, navigation, tables:** `font-sans text-sm`, `text-xs` for metadata.
- **Display / headline** (`font-editorial`, tight tracking): landing page, onboarding titles, rare first-run moments. Never in sidebars, lists, cards or dense panels.
- **Title** (`font-sans text-lg font-semibold tracking-tight`): section headers and ordinary page titles.

### Named rules
**The Source Font Rule.** Use `font-sans` and `font-editorial` in component code. A new typeface is installed and mapped in `index.css`, never hardcoded in a feature.
**The Calm Scale Rule.** For more importance, try placement, grouping or weight before size.
**The Quote Rule.** Text quoted from the user's entries is always `font-editorial` and in quotation marks, so it reads as their voice.

## 4. Elevation

Flat at rest. Surfaces separate by tonal steps and `border-border`. Shadows appear on hover, popovers and dialogs where stacking needs clarifying. Tokens are black-based so they read on the warm canvas.

- `--shadow-card` (`0 2px 8px /28%`): hover on interactive cards only.
- `--shadow-elevated` (`0 3px 12px /40%`): raised surfaces needing more separation than a card.
- `--shadow-popover` (`0 8px 30px /45%`): menus, dropdowns, popovers.
- `--shadow-modal` (`0 20px 60px /60%`): dialogs that block the task.

**The Flat First Rule.** No shadow unless the user is interacting or z-order would be unclear.
**The No Glass Rule.** No blur, glass or glow as decoration. Menus and dialogs use the solid `popover` surface.

## 5. Shape

Five-step radius scale; each step is 6px apart so nested corners stay concentric.

| Token | Value | Class | Use |
| --- | --- | --- | --- |
| `--radius-xs` | 6px | `rounded-xs` | badges, chips, micro controls, items nested in `sm` |
| `--radius-sm` | 12px | `rounded-sm` | inputs (`rounded-input`), menu rows, nav items, sub-cards |
| `--radius-md` | 18px | `rounded-md` | cards, popovers and dropdowns (`rounded-overlay`) |
| `--radius-lg` | 24px | `rounded-lg` / `rounded-modal` | dialogs, largest framing panels |
| built-in | 999px | `rounded-full` | buttons, avatars, pills |
| `--radius-composer` | 28px | `rounded-composer` | chat composer only |

**The Nesting Rule.** A rounded surface inside another drops one step and keeps about 6px (`p-1.5`) between them: `md → sm`, `sm → xs`. Cards inside dialogs nest `md → sm`.
**The Affordance Rule.** Buttons are `rounded-full` ("press me"); badges are `rounded-xs` ("tag"). Never style a static label like a button.
**Composer Exception.** `rounded-composer` is a one-off. Berd uses 40px; ThoughtB uses 28px because the textarea grows to several lines. Do not reuse it.
**Authoring rule.** Use Tailwind's standard radius names and the semantic ones above. Do not invent `rounded-pill` or arbitrary values; override tokens in `@theme` instead. Feature code does not override a primitive's radius.

## 6. Components

Use the shadcn primitives in `frontend/src/components/ui/` before writing custom markup: button, input, textarea, badge, card, dialog, alert-dialog, dropdown-menu, popover, resizable. Add a variant to a primitive rather than restyling in feature code.

### Buttons
- **Shape:** `rounded-full` for every button, text and icon-only. Do not override the radius.
- **Variants:** `default` (gold, the one main action), `outline` (paired secondary), `secondary`, `ghost` (quiet, rows and toolbars), `destructive`, `link`.
- **Sizes:** `xs` h-7, `sm` h-8, `default` h-9, `lg` h-10; icon sizes `icon-xs` 7, `icon-sm` 8, `icon` 9, `icon-lg` 10.
- **Rules:** one `default` button per view; all buttons in one zone share one size; icon-only buttons have an accessible label; every `<button>` has `type="button"` unless it submits. Ghost icon buttons have no hover fill, only muted to foreground text.

### Badges and chips
`Badge` is `rounded-xs`, `bg-muted text-foreground`. State variants (`success`, `info`, `warning`, `destructive`) only when the badge communicates state. Use it for the "unreviewed" label on AI-inferred relationships.

### Cards
`Card` is `bg-card`, `border-border`, `rounded-md`, `p-6`. Only for a real object boundary (an entry, a tension, a decision). `interactive` adds `hover:shadow-card`. Never nest cards. Lists of items are divided rows, not grids of identical cards.

### Inputs
`rounded-input` (12px), h-9, `border-input`, `placeholder:text-muted-foreground`, `focus-visible:border-ring focus-visible:ring-ring/50`, `aria-invalid:border-destructive`. Disabled keeps layout and drops opacity.

### Evidence
Anything the AI states about the user shows its source: the quote (editorial face, in quotation marks), the entry date, a link to the entry. AI-inferred relationships carry an "unreviewed" `Badge` until confirmed, with confirm and reject actions beside the evidence.

### Navigation and layout
Persistent sidebar, compact header, resizable panes (`react-resizable-panels`). Nav items: `rounded-sm`, `bg-accent` when active, stable foreground text; active state must not rely on colour alone. Top bar uses ghost icon buttons. On mobile, panes become a stack with a visible back control; touch targets are at least 44px.

### Chat composer (signature component)
`rounded-composer`, hairline gold border, `shadow-card`, growing textarea in `font-sans`, circular send button, max width 900px, centred. Show send, stop and streaming state without becoming a control panel. Writing surfaces stay quiet.

### Overlays
Radix-backed primitives. Popovers and dropdowns `rounded-overlay` + `shadow-popover`; dialogs `rounded-modal` + `shadow-modal`; `bg-popover text-popover-foreground`. Dialogs are for blocking decisions and destructive confirmation; prefer inline panels and popovers. Never stack a dialog on a dialog.

### Motion
Short and functional (`--duration-fast` 120ms, `--duration-normal` 180ms, `--duration-slow` 280ms, `--ease-out-soft`). Respect `prefers-reduced-motion`.

## 7. Do's and Don'ts

**Do**
- Use tokens and `components/ui` primitives before writing feature-level visual classes.
- Keep the writing surface quiet; show what the AI saw and why next to every AI claim.
- State loading, empty, failed and lapsed-plan states plainly with a next step.
- Change the design system first when a new token, radius, variant or motion pattern is needed.
- Test at phone width.

**Don't**
- Don't present an inference as a fact.
- Don't add raw colours, new accent colours or decorative gradients.
- Don't use side-stripe borders, gradient text, glassmorphism, hero-metric layouts, identical card grids or modal-first UX.
- Don't override a primitive's radius in feature code, or invent alias tokens.
- Don't put marketing copy or "your AI companion" language in product chrome.
- Don't gamify (streaks, scores, badges for writing).
- Don't copy styling from older inline-styled views as precedent.

## 8. Open decisions

- Light theme: add a light token set, or stay dark.
- Migration of older inline-styled views (`ContradictionWorkflow`, `ConceptDriftTimeline`, `InfluenceTrees`, `ThoughtGraph`) and `TeamWorkspace`'s hardcoded hex onto shared primitives and tokens.
- Composer radius: keep 28px or move toward Berd's 40px.
