# ADR-017: Effect UI screens build buttons and fields through `src/ui`

**Status:** Accepted
**Date:** 2026-12-01
**Scope:** `packages/app-effectui/src/ui/`, `classesHaveCss.test.ts` (NO-37).

## Decision

A screen never writes `h.button`, `h.input`, `h.textarea` or `h.select`, nor a class string for them. It
calls the kit (`import * as kit from "./ui/index.ts"`):

- `kit.button(h, { variant, size, icon, full })`: the shared recipe (primary | secondary | ghost | danger,
  sm | md | lg), moved from packages/app's `buttonStyles.ts`. `kit.buttonLink` / `buttonFace` paint an `<a>` / `<span>` the same.
- `kit.button(h, { look })`, `menuItem`, `tab`, `input` / `textarea` / `select`, `card`: a screen's own
  recipe is a **named look** in `ui/looks.ts`, the one place those classes live. `on` picks the active form.
- `kit.modal(h, { look: "default" | "import" | "picker", wide })`, `MENU_KEYS`, `stepMenu`.

Each function returns the element builder: the screen chains `.on`, `.attr`, `.children` as before.

`classesHaveCss.test.ts` enforces it: a raw primitive outside `src/ui` fails (`RAW_ALLOWED`, empty, is the
explicit allow-list), and every class of every look is checked for a CSS rule.

## Rejected

- Free `className` prop on the kit: reopens the hole (any string, no CSS check).
- One variant per visual quirk in the core recipe: ~60 one-off buttons would bloat `variant`; a named look
  keeps the core four small and the quirks greppable.
