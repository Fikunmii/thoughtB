---
name: ThoughtB
description: A private, editorial journaling workspace, documented from the tokens in frontend/src/index.css.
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
typography:
  sans: "Inter, system fallback"
  editorial: "EB Garamond, Georgia, serif"
rounded:
  base: "0.625rem (--radius)"
  sm: "0.6 x base"
  md: "0.8 x base"
  lg: "1 x base"
  xl: "1.4 x base"
---

# Design System: ThoughtB

## 1. Overview

**Creative North Star: "The Private Study"**

A quiet room with a lamp on. Dark, warm, unhurried, a little literary. The interface exists to hold the user's writing and the patterns found in it, and it should never compete with either.

This file documents the tokens and primitives that exist in the code today, plus the rules new work must follow. It is based on the structure of Berd's design document (Apache-2.0, github.com/block/berd), applied to ThoughtB's own look. Where this file says **Current**, it describes the code. Where it says **Direction**, it describes an intent that is not yet implemented and is not binding until adopted.

Reject the anti-references in `PRODUCT.md`: not a productivity dashboard, not gamified, not a chatbot wrapper, not a feed of insight cards.

**Key characteristics**

- Semantic tokens first. Feature code uses `bg-card`, `text-foreground`, `border-border`, not raw values.
- Gold is the single accent. It marks the primary action, focus and selection.
- Quiet chrome. Dense, calm, and out of the way of the writing surface.
- One editorial voice: serif for reading and writing moments, sans for controls.

## 2. Colors

**Current.** The app is dark-only (`<html class="dark">`). `index.css` defines brand tokens (`--tb-*`), maps them to the shadcn token contract (`--background`, `--card`, `--primary` ...) and exposes them to Tailwind through `@theme inline`.

Surfaces step up from the page: `background` < `sidebar` < `card` < `popover` < `muted`.

- `--primary`: gold. Primary actions, active state, focus ring.
- `--foreground`, `--muted-foreground`: body and secondary text. Muted text is a solid color chosen to keep at least 4.5:1 contrast.
- `--card`, `--popover`, `--muted`, `--secondary`, `--accent`: surfaces and low-emphasis fills.
- `--border`, `--input`, `--ring`: structure, control boundaries, focus.
- `--destructive`, `--success`: state only.
- `--chart-1..5`: muted data hues for graph and drift views.

### Named rules

**The Token Contract Rule.** Use semantic Tailwind utilities (`bg-card`, `text-muted-foreground`, `border-border`). Change `index.css` only when evolving the system, never to fix one screen.

**The State Color Rule.** Red and green are for state. Gold is for action and selection. If a color does not communicate status or selection, remove it.

**The Contradiction Color Rule.** Tension and reinforcement in the graph are encoded by line style and label as well as color, so the meaning survives without color.

**The No Raw Color Rule.** New code does not introduce raw hex or `rgba()` values. Add or reuse a token. (Several older views still carry inline color constants; migrate them when you touch them.)

## 3. Typography

**Current.** `font-sans` is Inter. `font-editorial` is EB Garamond, aliased as `--font-brand`.

- **Writing and reading** (entry body, biography, chat answers, quoted evidence): `font-editorial`, generous line height, 65 to 75 characters per line.
- **Controls, labels, navigation, tables**: `font-sans`, `text-sm`, with `text-xs` for metadata.
- **Headings** in product screens stay small. Display scale is for the landing page and rare first-run moments.

**The Calm Scale Rule.** If something needs more importance, try placement, grouping or weight before a bigger size.

**The Quote Rule.** Text quoted from the user's own entries is always set in the editorial face and in quotation marks, so it reads as their voice, not the app's.

## 4. Elevation

Surfaces are flat at rest, separated by tonal steps and `border-border`. Shadows are for popovers and dialogs only. Do not use glass, blur or glow as decoration.

## 5. Shape

Corners derive from one base radius (`--radius: 0.625rem`): `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-xl` scale from it.

**The Nesting Rule.** A rounded surface inside another drops one step on the scale, so inner and outer corners stay concentric.

**Direction (not yet adopted).** Berd uses pill-shaped buttons and small-radius badges so controls and labels look different. ThoughtB buttons are currently `rounded-lg`. Decide before changing.

## 6. Components

Use the shadcn primitives in `frontend/src/components/ui/` (button, input, textarea, dialog, alert-dialog, dropdown-menu, popover, resizable) before writing custom markup. Add a variant to a primitive rather than restyling in feature code.

### Buttons

- Variants: `default` (the one main action), `outline` (paired secondary), `secondary`, `ghost` (quiet, in rows and toolbars), `destructive`, `link`.
- One `default` button per view.
- All buttons within one zone share one size. A footer, toolbar or inline group never mixes sizes.
- Icon-only buttons need an accessible label.
- Every `<button>` has `type="button"` unless it submits.

### Cards

Use a card only for a real object boundary (an entry, a tension, a decision). Never nest cards. Lists of items are rows with dividers, not a grid of identical cards.

### Evidence

Anything the AI states about the user is shown with its source: the quote, the entry date, and a link to the entry. AI-inferred relationships carry an "unreviewed" label until confirmed, with confirm and reject actions beside the evidence.

### Overlays

Dialogs are for blocking decisions and destructive confirmation. Prefer inline panels and popovers. Never stack a dialog on a dialog.

### Navigation and layout

Persistent sidebar, compact header, resizable panes (`react-resizable-panels`). On mobile, panes become a stack with a visible back control. Touch targets are at least 44px (`--tb-touch-min`).

### Motion

Short and functional. Respect `prefers-reduced-motion`.

## 7. Do's and Don'ts

**Do**

- Use tokens and `components/ui` primitives first.
- Keep the writing surface quiet.
- Show what the AI saw and why, next to every AI claim.
- State loading, empty, failed and lapsed-plan states plainly with a next step.
- Test at phone width.

**Don't**

- Don't present an inference as a fact.
- Don't add raw colors, new accent colors or decorative gradients.
- Don't use side-stripe borders, gradient text, glassmorphism or hero-metric layouts.
- Don't build a screen from a grid of identical cards.
- Don't put marketing copy or "your AI companion" language in product chrome.
- Don't gamify (streaks, scores, badges for writing).

## 8. Open decisions

These are not rules. Settle them, then move them above.

- Light theme: the app is dark-only today. Add a light token set, or stay dark.
- Button shape: pill buttons with small-radius badges (Berd's approach) or the current rounded-rect.
- Migration of the older inline-styled views (`ContradictionWorkflow`, `ConceptDriftTimeline`, `InfluenceTrees`, `ThoughtGraph`) onto shared primitives.
