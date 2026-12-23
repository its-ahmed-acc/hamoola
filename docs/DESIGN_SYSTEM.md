# DESIGN_SYSTEM.md

The rules that make a screen look deliberate. `check.sh` enforces the mechanical
ones (`design_scan.py`); the rest are review rules and belong in the
maker-checker audit.

## 1. Colour lives in tokens only

- Every colour is a CSS custom property declared once in `src/styles/tokens.css`.
- No `#hex`, `rgb()`, `rgba()`, `hsl()` anywhere else, including inside JS
  strings and inline `style` attributes. The gate blocks them.
- Name by role, not by hue: `--surface`, `--surface-raised`, `--text`,
  `--text-muted`, `--line`, `--accent`, `--ok`, `--warn`, `--bad`.
- A new colour is a design decision: add the token, then use it. Never a one-off.
- Text on a surface must hold contrast of at least 4.5:1 for body text and 3:1
  for large text and icons. Check it, do not eyeball it.

## 2. Spacing is a 4/8 grid

- Use the scale: 4, 8, 12, 16, 24, 32, 48, 64.
- Allowed off-grid values: `0`, `1px` and `2px` hairlines, and `44px` for a
  touch target. Nothing else. The gate blocks other px values in spacing
  properties.
- Prefer `gap` over margins between siblings. A layout that needs a margin to
  stop collapsing is a layout to simplify.
- Vertical rhythm comes from one scale, not from per-screen numbers.

## 3. RTL through logical properties

- Write `margin-inline-start`, `padding-inline-end`, `inset-inline-start`,
  `border-inline-start`, `text-align: start | end`. Never `margin-left`,
  `left:`, `text-align: left`, `border-right`, `float: left`. The gate blocks them.
- `dir="rtl"` on `<html>` for Arabic, and the layout must mirror without a
  second stylesheet.
- Numbers, currency codes, phone numbers, URLs and code stay LTR inside an RTL
  block: wrap them in `dir="ltr"` with `unicode-bidi: isolate`.
- Icons that carry direction (arrows, chevrons) flip with the direction; icons
  that do not (a clock, a user) must not.
- Test every screen in both directions before calling it done.

## 4. Four states for every screen

A screen is not finished until all four exist and are reachable:

| State | What it shows | Rule |
|-------|---------------|------|
| loading | skeleton or a short label | never a spinner alone on a blank page; never a layout jump when data lands |
| empty | why it is empty and the one action that fills it | no "No data found"; say what would appear here |
| error | what failed, whether it is retryable, and the retry control | never a silent blank, never a raw stack trace or error code alone |
| long data | worst realistic case: long names, 40 rows, huge amounts, no spaces | must not overflow, clip a control, or push a button off screen |

The design gate cannot see these; the audit and the review must. A screen that
only works with three rows of short data is not done.

## 5. Touch and target size

- Anything tappable is at least 44x44 CSS px, including icon-only buttons and
  the small "x" on a chip. Pad the hit area, do not grow the glyph.
- At least 8px between two separate tap targets.
- The visible focus ring is never removed. It is a token, not `outline: none`.

## 6. Structure

- No card inside a card. If a card needs a card, the first one is a section.
- One primary action per screen. Secondary actions are quieter, destructive ones
  are separate and confirmed.
- Tables scroll inside their own container; the page itself never scrolls
  sideways on a phone.
- Nothing important lives only on hover.

## 7. No decoration for its own sake

- No random gradients. A gradient is allowed only as a named token with a stated
  purpose (for example a scrim behind text over an image).
- No emoji in UI text, labels, buttons or toasts. If an icon is needed, it is an
  SVG in the icon set.
- No drop shadow soup: one elevation scale, three levels at most.
- No stock illustrations of people pointing at charts.

## 8. Microcopy (anti-AI)

Write like a person who knows the product.

- Say the thing: "تم الحفظ" not "تمت العملية بنجاح!". "Saved" not "Successfully saved!".
- No exclamation marks, no "Oops!", no "Let's", no "Just", no "Simply".
- No exclamation-marked celebration of routine work. Saving a row is not an
  achievement.
- Errors say what happened and what to do: "الاتصال اتقطع. جرّب تاني" beats
  "An error occurred".
- Buttons are verbs: "احفظ", "امسح", "رجّع". Not "OK", not "Submit", not "Yes".
- Empty states are not jokes.
- One language per surface. Do not mix Arabic and English in one sentence unless
  the term is a proper noun or a code.

## 9. Motion

- Duration 120-200ms for state changes, 200-300ms for entrances. Nothing longer
  than 400ms.
- Animate opacity and transform only. Never animate width, height or top for
  layout changes.
- Every animation is wrapped in `@media (prefers-reduced-motion: reduce)` and
  reduced to no motion there. This is not optional.
- Motion explains where something came from. It never delays the user.

## 10. Numbers and money

- Any column or block of money uses `font-variant-numeric: tabular-nums`, so
  digits line up across rows. The gate checks selectors that name money.
- Right-align (in LTR) or left-align (in RTL) money columns by their end edge,
  never centre them.
- Currency is shown once per column header or per block, not repeated on every
  row, unless rows mix currencies.
- Two decimals always. Never `1.5`, always `1.50`.

## 11. Review checklist

Copy into the audit and answer each line with evidence:

1. Any colour, spacing or radius outside the tokens? (`./check.sh`)
2. Every screen has loading, empty, error and long-data states?
3. Both directions rendered, with numbers isolated LTR?
4. Every tap target at least 44x44, with 8px separation?
5. Focus ring visible, keyboard order sane, one `<h1>`?
6. Any nested card, random gradient, or emoji?
7. Microcopy free of exclamation marks and AI filler?
8. Reduced motion honoured, no layout-animating properties?
9. Money tabular, aligned by the end edge, two decimals?
