---
name: ThoughtB
description: A private, editorial journaling workspace. ThoughtB colours and type on the Berd UI design system (shape, elevation, components), documented from frontend/src/index.css.
colors:
  bg-background: "#0f0e0b"
  bg-sidebar: "#0c0b09"
  bg-card: "#15130f"
  bg-popover: "#1b1812"
  bg-muted: "#211e17"
  bg-secondary: "#29251d"
  bg-accent: "#342d20"
  bg-primary: "#c8a96e"
  text-primary-foreground: "#17130b"
  text-foreground: "#e8dcc8"
  text-muted-foreground: "#9c8b6e"
  text-placeholder: "#7d6f55"
  border-border: "rgba(180,140,80,0.18)"
  border-input: "rgba(180,140,80,0.25)"
  ring: "#c8a96e"
  text-destructive: "#e07070"
  text-destructive-foreground: "#1a0d0d"
  text-success: "#6aba6a"
  text-info: "#7c9cc4"
  text-warning: "#d9a441"
  bg-surface-composer: "color-mix(in srgb, #15130f 82%, transparent)"
typography:
  display:
    fontFamily: "font-editorial"
    fontStyle: "italic"
    fontSize: "text-3xl"
    fontWeight: "font-normal"
    lineHeight: "leading-tight"
  headline:
    fontFamily: "font-editorial"
    fontStyle: "italic"
    fontSize: "text-xl"
    fontWeight: "font-normal"
    lineHeight: "leading-snug"
  reading:
    fontFamily: "font-editorial"
    fontSize: "text-lg"
    fontWeight: "font-normal"
    lineHeight: "leading-relaxed"
  title:
    fontFamily: "font-sans"
    fontSize: "text-base"
    fontWeight: "font-medium"
    lineHeight: "leading-snug"
  body:
    fontFamily: "font-sans"
    fontSize: "text-sm"
    fontWeight: "font-normal"
    lineHeight: "leading-relaxed"
  label:
    fontFamily: "font-sans"
    fontSize: "text-xs"
    fontWeight: "font-medium"
    letterSpacing: "tracking-wider"
    textTransform: "uppercase"
rounded:
  rounded-xs: "4px"
  rounded-sm: "6px"
  rounded-md: "8px"
  rounded-lg: "10px"
  rounded-xl: "14px"
  rounded-composer: "28px"
  rounded-full: "999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "24px"
  space-6: "32px"
  touch-min: "44px"
components:
  button-primary:
    backgroundColor: "{colors.bg-primary}"
    textColor: "{colors.text-primary-foreground}"
    rounded: "{rounded.rounded-full}"
    height: "2rem"
    padding: "0 0.625rem"
  button-ghost-icon:
    backgroundColor: "transparent"
    textColor: "{colors.text-muted-foreground}"
    rounded: "{rounded.rounded-full}"
    height: "2rem"
    width: "2rem"
  input-default:
    backgroundColor: "transparent"
    textColor: "{colors.text-foreground}"
    rounded: "{rounded.rounded-lg}"
    height: "2.25rem"
  writing-surface:
    backgroundColor: "{colors.bg-surface-composer}"
    textColor: "{colors.text-foreground}"
    rounded: "{rounded.rounded-composer}"
    padding: "1.5rem"
  card-default:
    backgroundColor: "{colors.bg-card}"
    textColor: "{colors.text-foreground}"
    rounded: "{rounded.rounded-xl}"
    padding: "1.25rem"
  nav-item-active:
    backgroundColor: "{colors.bg-accent}"
    textColor: "{colors.text-foreground}"
    rounded: "{rounded.rounded-md}"
    padding: "0.375rem 0.75rem"
  badge-secondary:
    backgroundColor: "{colors.bg-muted}"
    textColor: "{colors.text-foreground}"
    rounded: "{rounded.rounded-xs}"
    padding: "0.125rem 0.5rem"
---

# Design System: ThoughtB

## 1. Overview

**Creative North Star: "The Private Study"**

A quiet room with a lamp on: dark, warm, unhurried, a little literary. The interface holds the user's writing and the patterns found in it, and never competes with either.

This file documents the tokens and components in `frontend/src/index.css` and `frontend/src/components/ui/`. The frontmatter lists the Tailwind-facing tokens that component code should use (`text-foreground`, `bg-card`, `border-border`, `text-muted-foreground`). The prose explains the rules behind them. `docs/color-token-mapping.md` traces each utility back to its variable.

The structure of this document is adapted from Berd's design system document (Apache-2.0, github.com/block/berd). The look is ThoughtB's own.

Reject the anti-references in `PRODUCT.md`: not a generic chatbot wrapper, not a dark terminal skin, not a dashboard stuffed with metrics, not a marketing site wearing product chrome, not novelty-first AI visuals, not oversized decorative cards, not vague "your AI companion" copy, and not a pile of disconnected settings pages.

**Key characteristics**

- Semantic tokens first. Feature code never contains a raw color.
- Gold is the single accent. It marks the primary action, selection and focus.
- Quiet chrome: a hidden-by-default sidebar, a transparent top bar, no page titles on desktop.
- One editorial voice. Serif for the user's own words and for display moments, sans for everything functional.
- The writing surface is the signature component and gets the most craft.

### Decisions

- **Palette.** Dark with gold is the default. A light theme may be added later from the same token names.
- **Button shape.** Pills (`rounded-full`) for all buttons. Badges and status chips use `rounded-xs`, so a control never looks like a label.
- **Radii.** One scale from `--radius`, and nested surfaces follow the concentric rule below.
- **Signature component.** The writing surface (the journal entry area). The chat composer follows its pattern.

### Implementation status

| Area | State |
| --- | --- |
| Semantic tokens, state colors, shadows, radii | In `index.css` |
| Primitives: button, input, textarea, dialog, alert-dialog, dropdown-menu, popover, tooltip, resizable, card, badge, tabs, switch | Exist |
| Select, writing surface | Not built yet |
| Pill buttons | Decided, not yet applied (buttons are `rounded-lg` today) |
| Screens built on tokens and primitives | Journal list, chat, settings shell, account menu. Most other screens still use hard-coded colors (about 700 values) |

## 2. Colors

A semantic token system over a warm, dark gold-tinted gray scale. In React code use the Tailwind utility names. In `index.css` they resolve through `--color-*` aliases to semantic variables, then to `--tb-*` brand tokens.

### Primary

- **`primary`** `#c8a96e`: the single accent. Main action, selected context, focus ring, links.
- **`primary-foreground`** `#17130b`: text on gold fills.

### Surfaces

- **`background`** `#0f0e0b`: the page canvas.
- **`sidebar`** `#0c0b09`: the left navigation, slightly darker than the canvas.
- **`card`** `#15130f`: cards and panels.
- **`popover`** `#1b1812`: menus, dialogs, tooltips, anything floating.
- **`muted`** `#211e17`: low-emphasis fills, badges, queued rows.
- **`secondary`** `#29251d`: a stronger neutral fill, used sparingly.
- **`accent`** `#342d20`: hover and selected rows.
- **`surface-composer`**: card at 82% opacity, for the writing surface.

Surfaces step up in this order: background < sidebar < card < popover < muted.

### Text

- **`foreground`** `#e8dcc8` for body text. **`muted-foreground`** `#9c8b6e` for secondary text, a solid color chosen to keep at least 4.5:1 contrast. **`placeholder`** `#7d6f55` for placeholders.

### State

- **`destructive`** `#e07070`, **`success`** `#6aba6a`, **`info`** `#7c9cc4`, **`warning`** `#d9a441`. Each has a `/10` tint for backgrounds.

### Structure

- **`border`** `rgba(180,140,80,0.18)`, **`input`** `rgba(180,140,80,0.25)`, **`ring`** `#c8a96e`.

### Data

- **`chart-1`** to **`chart-5`**: muted hues for graph, drift and influence views.

### Named rules

**The Token Contract Rule.** Use `text-foreground`, `text-muted-foreground`, `bg-card`, `border-border` and the other utilities. Change `index.css` only to evolve the system, never to fix one screen.

**The State Color Rule.** Red, green, blue and yellow are for state. Gold is for action and selection. If a color does not communicate status or selection, remove it.

**The Meaning-Beyond-Color Rule.** A relationship in the graph (tension, reinforcement) is also encoded by line style and label, so it survives without color.

**The No Raw Color Rule.** New code adds no hex, `rgb()` or `rgba()` values. Add or reuse a token. A lint check should enforce this once the migration is done.

**The Theme Rule.** The app applies `class="dark"` on `<html>`. A future light theme redefines the same variables, and feature code does not change.

## 3. Typography

**Editorial:** `font-editorial` (EB Garamond). **Interface:** `font-sans` (Inter).

### Hierarchy

- **Display** (`font-editorial italic text-3xl`): greetings and first-run moments ("Good morning, Fikayomi"). Rare.
- **Headline** (`font-editorial italic text-xl`): page headings inside a screen ("Chat with your journal").
- **Reading** (`font-editorial text-lg leading-relaxed`): the user's entries, biography text and quoted evidence. 65 to 75 characters per line.
- **Title** (`font-sans text-base font-medium`): section and card titles.
- **Body** (`font-sans text-sm leading-relaxed`): interface copy, menus, descriptions.
- **Label** (`font-sans text-xs font-medium uppercase tracking-wider`): small metadata such as "ENTRIES" and "CONCEPTS".

### Named rules

**The Voice Rule.** The serif belongs to the user's own words and to display moments. The interface speaks in sans.

**The Quote Rule.** Text quoted from the user's entries is always set in the editorial face inside quotation marks, so it reads as their voice, not the app's.

**The Calm Scale Rule.** To raise importance, try placement, grouping or weight before size. There is no hero-scale type in product screens.

## 4. Elevation

Surfaces are flat at rest and separated by tonal steps and `border-border`. Shadows appear on hover, popovers and dialogs.

### Shadow vocabulary

- **`shadow-card`** (`0 2px 8px` black 35%): hover on interactive cards.
- **`shadow-elevated`** (`0 3px 12px` black 45%): raised panels.
- **`shadow-popover`** (`0 8px 30px` black 55%): menus and popovers.
- **`shadow-modal`** (`0 20px 60px` black 65%): dialogs.

### Named rules

**The Flat First Rule.** Flat unless the user is interacting with it or stacking would otherwise be unclear.

**The No Glass Rule.** No blur or glow as decoration. The writing surface is the one translucent surface.

## 5. Shape

The corner scale derives from `--radius` (0.625rem): `rounded-xs` 4px, `rounded-sm` 6px, `rounded-md` 8px, `rounded-lg` 10px, `rounded-xl` 14px. `rounded-full` is 999px. `rounded-composer` is 28px.

**The Concentric Rule.** When a rounded surface sits inside another, the inner radius is the outer radius minus the padding between them. A 14px card with 6px of padding holds 8px inner surfaces.

**The Control-Versus-Label Rule.** Buttons are pills (`rounded-full`). Badges and status chips are `rounded-xs`. Controls look pressable and labels do not.

**Composer Exception.** `rounded-composer` is reserved for the writing surface. Do not reuse it.

## 6. Components

Use the primitives in `frontend/src/components/ui/` before writing feature-level styling. Add a variant to a primitive when a reusable treatment is missing.

### Buttons
- **Shape:** `rounded-full` for every button, text and icon-only. Do not override the radius.
- **Variants:** `default` (gold, the one main action), `outline` (paired secondary), `secondary`, `ghost` (quiet, rows and toolbars), `destructive`, `link`.
- **Sizes:** `xs` h-7, `sm` h-8, `default` h-9, `lg` h-10; icon sizes `icon-xs` 7, `icon-sm` 8, `icon` 9, `icon-lg` 10.
- **Rules:** one `default` button per view; all buttons in one zone share one size; icon-only buttons have an accessible label; every `<button>` has `type="button"` unless it submits. Ghost icon buttons have no hover fill, only muted to foreground text.

- **Variants:** `default` (the one main action, gold), `outline`, `secondary`, `ghost`, `destructive`, `link`.
- **Sizes:** `xs` 24px, `sm` 28px, `default` 32px, `lg` 36px, and `icon`, `icon-xs`, `icon-sm`, `icon-lg`.
- **Shape:** pill. (Today the primitive is `rounded-lg`. Applying the decision above changes the base class once.)
- **Rules:** one `default` button per view. Buttons in one zone share one size. Icon-only buttons need an accessible name. Every `<button>` has `type="button"` unless it submits.

### Inputs and textareas

`border-input`, `bg-transparent`, `text-foreground`, `placeholder:text-placeholder`. Focus uses `border-ring` and a `ring-ring/50` ring. Invalid uses `aria-invalid:border-destructive`.

### Cards
`Card` is `bg-card`, `border-border`, `rounded-md`, `p-6`. Only for a real object boundary (an entry, a tension, a decision). `interactive` adds `hover:shadow-card`. Never nest cards. Lists of items are divided rows, not grids of identical cards.

Use `Card` (`components/ui/card.jsx`): `bg-card text-card-foreground border border-border rounded-xl`, `shadow-card` on hover only when interactive. Use a card only for a real object boundary (an entry, a tension, a decision), never nested, and never as a grid of identical tiles.

### Badges

Use `Badge` (`components/ui/badge.jsx`): `bg-muted text-foreground rounded-xs px-2 py-0.5 text-xs`. State variants use the state tokens at 10% for the background.

### Navigation

- **Sidebar:** hidden by default on desktop. A top-left icon opens it, and hovering the icon shows it as a floating panel. Row hover and selection change only the fill. Selected rows use `bg-accent`.
- **Top bar:** transparent, no border, no page title on desktop. The page's title controls (conversation or entry picker) sit next to the sidebar icon.
- **Settings:** one Settings area with a section list, never a separate page per setting.
- **Workspace:** one Workspace entry with its own tabs.

### The writing surface

The signature component. It is where the user writes, so it should feel like paper.

- **Surface:** `bg-surface-composer`, `rounded-composer`, generous padding.
- **Text:** the Reading style (`font-editorial text-lg`), 65 to 75 characters wide, centered.
- **Chrome:** nothing visible except what the current moment needs. Voice capture and save sit at the edges and stay quiet.
- **Rule:** it shows what the AI will do with the entry only after saving, never while the user types.

### Evidence

Anything the AI states about the user shows its source: the quote, the entry date and a link to the entry. AI-inferred relationships carry an "unreviewed" label until confirmed, with confirm and reject actions beside the evidence.

### Overlays

Dialogs, alert dialogs, dropdown menus, popovers and tooltips use the shared primitives. `bg-popover text-popover-foreground`. Dialogs are for blocking decisions and destructive confirmation, never stacked. Prefer inline panels.

### Overlays
Radix-backed primitives. Popovers and dropdowns `rounded-overlay` + `shadow-popover`; dialogs `rounded-modal` + `shadow-modal`; `bg-popover text-popover-foreground`. Dialogs are for blocking decisions and destructive confirmation; prefer inline panels and popovers. Never stack a dialog on a dialog.

### Motion
Short and functional (`--duration-fast` 120ms, `--duration-normal` 180ms, `--duration-slow` 280ms, `--ease-out-soft`). Respect `prefers-reduced-motion`.

## 7. Do's and Don'ts

### Do

- Use tokens and `components/ui` primitives before writing feature-level styles.
- Change the design system first when a new token, variant or pattern is needed.
- Keep the writing surface quiet and put chrome away from it.
- Show what the AI saw and why, next to every AI claim.
- State loading, empty, failed and lapsed-plan situations plainly, with a next step.
- Treat settings, sharing, import, export and billing as one coherent area.
- Test at phone width, and keep 44px touch targets.

### Don't

- Don't present an inference as a fact.
- Don't add raw colors, new accents or decorative gradients.
- Don't use side-stripe borders, gradient text, decorative glass, hero-metric layouts, identical card grids or modal-first flows.
- Don't build a dashboard stuffed with metrics.
- Don't put marketing copy or "assistant magic" language in product chrome.
- Don't gamify (streaks, scores, levels for writing).
- Don't copy a screen's older inline styling as a precedent. The older views are migration targets, not examples.
