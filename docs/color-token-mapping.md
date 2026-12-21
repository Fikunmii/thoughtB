# Color token mapping

How ThoughtB's design tokens flow from raw brand values to the Tailwind classes used in components. The source is `frontend/src/index.css`.

```
--tb-* brand tokens  ->  shadcn semantic tokens (--background, --card ...)  ->  Tailwind utilities (bg-card, text-foreground ...)
   (:root)                       (:root, .dark)                                   (@theme inline: --color-*)
```

Components use the right-hand side only. Change a token in `index.css`, never in a feature file.

## Surfaces

| Utility | Variable | Value | Use |
| --- | --- | --- | --- |
| `bg-background` | `--background` -> `--tb-canvas` | `#0f0e0b` | Page canvas |
| `bg-sidebar` | `--sidebar` -> `--tb-sidebar` | `#0c0b09` | Sidebar |
| `bg-card` | `--card` -> `--tb-surface` | `#15130f` | Cards, panels |
| `bg-popover` | `--popover` -> `--tb-surface-raised` | `#1b1812` | Menus, dialogs, tooltips |
| `bg-muted` | `--muted` -> `--tb-muted` | `#211e17` | Low-emphasis fills, badges |
| `bg-secondary` | `--secondary` -> `--tb-secondary` | `#29251d` | Stronger neutral fill, used sparingly |
| `bg-accent` | `--accent` -> `--tb-accent` | `#342d20` | Hover and selected rows |
| `bg-surface-composer` | `--surface-composer` | card at 82% | The writing surface (signature component) |

Surfaces step up in this order: background < sidebar < card < popover < muted.

## Text

| Utility | Value | Use |
| --- | --- | --- |
| `text-foreground` | `#e8dcc8` | Body text |
| `text-muted-foreground` | `#9c8b6e` | Secondary text. Solid, not translucent, to keep 4.5:1 contrast |
| `text-primary` | `#c8a96e` | Links, selected state |
| `text-primary-foreground` | `#17130b` | Text on gold fills |
| `placeholder:text-placeholder` | `#7d6f55` | Placeholder text in inputs |

## Structure

| Utility | Value | Use |
| --- | --- | --- |
| `border-border` | `rgba(180,140,80,0.18)` | Dividers, card edges |
| `border-input` | `rgba(180,140,80,0.25)` | Form control boundaries |
| `ring-ring` | `#c8a96e` | Focus ring |

## State

State colors are for status only. Gold marks action and selection, not state.

| Utility | Value | Use |
| --- | --- | --- |
| `text-destructive`, `bg-destructive` | `#e07070` | Danger, failure, destructive action |
| `text-destructive-foreground` | `#1a0d0d` | Text on a filled destructive surface |
| `text-success` | `#6aba6a` | Success, ready |
| `text-info` | `#7c9cc4` | Informational |
| `text-warning` | `#d9a441` | Warning |

## Data

`chart-1` to `chart-5` are muted hues for the graph, drift and influence views. A relationship's meaning must also be carried by line style or a label, never by color alone.

## Shadows and radii

| Utility | Value | Use |
| --- | --- | --- |
| `shadow-card` | `0 2px 8px` black 28% | Hover on interactive cards |
| `shadow-elevated` | `0 3px 12px` black 40% | Raised panels |
| `shadow-popover` | `0 8px 30px` black 45% | Menus and popovers |
| `shadow-modal` | `0 20px 60px` black 60% | Dialogs |
| `rounded-xs` | 6px | Badges, dense controls |
| `rounded-sm` / `md` / `lg` | 12 / 18 / 24px | Nested surfaces drop one step |
| `rounded-input` / `overlay` / `modal` | 12 / 18 / 24px | Inputs, popovers and menus, dialogs |
| `rounded-composer` | 28px | The writing surface only |
| `rounded-full` | 999px | Buttons, avatars, pills (see DESIGN.md) |

## Tokens consumed in raw CSS

Some styling cannot be a class on an element, so it reads variables or literal values directly in `index.css`: scrollbars (`.tb-scrollbar`), the mobile safe-area padding, the workspace utility classes and the account-menu hover rules. These currently use literal `rgba(200,169,110, ...)` gold values. Replacing them with token references is part of the migration.

## Not yet tokenized

Roughly 700 literal color values remain in older views (the contradiction, drift, influence and graph views, billing, landing and others). They are migrated screen by screen. New code must not add more.
