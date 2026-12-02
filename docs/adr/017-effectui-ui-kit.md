# ADR-017: Effect UI screens build buttons and fields through `src/ui`

**Status:** Accepted
**Date:** 2026-12-01
**Scope:** `packages/app-effectui/src/ui/`, `classesHaveCss.test.ts` (NO-37).

## Decision

A screen never writes `h.button`, `h.input`, `h.textarea`, `h.select` or `h.dialog`, nor a class string for them. It
calls the kit (`import * as kit from "./ui/index.ts"`):

- `kit.button(h, { variant, size, icon, full })`: the shared recipe (primary | secondary | ghost | danger,
  sm | md | lg), moved from the old front's `buttonStyles.ts`. `kit.buttonLink` / `buttonFace` paint an `<a>` / `<span>` the same.
- `kit.button(h, { look })`, `menuItem`, `tab`, `input` / `textarea` / `select`, `card` / `cardItem`, `menu` (the `role=menu` panel): a screen's own
  recipe is a **named look** in `ui/looks.ts`, the one place those classes live. `on` picks the active form.
- `kit.modal(h, { look: "default" | "import" | "picker" | "calendar", wide })`, `kit.quietModal` (no Toaster), `kit.sheet` (side sheet), `MENU_KEYS`, `stepMenu`.
- Placement: `kit.menu` and every other floating panel (slash, emoji, Fields, page-ref) carry `data-fit`; `trackFloating()` (`ui/place.ts`, called once in `main.ts`) measures the rendered panel and shifts it, caps its height, so it stays inside the viewport. A menu with no cursor in its model adds `roving` (arrows move focus, focus returns to the opener). No per-screen clamp maths, no per-panel Mount (each Mount is one more thing a scene must acknowledge). Popover-API pickers keep their CSS anchor flip (`popoverStyle`).
- The recipe base lives once in `ui/recipe.ts`; looks that extend it call `own(...)` / `onBase(...)`.

Each function returns the element builder: the screen chains `.on`, `.attr`, `.children` as before, never `.class`.

`classesHaveCss.test.ts` enforces it: a raw primitive outside `src/ui` fails (`RAW_ALLOWED`, empty, is the
explicit allow-list), `.class(...)` chained onto a `kit.*(...)` call fails (`CLASS_AFTER_KIT_ALLOWED`, empty), and every class of every look is checked for a CSS rule.

## Rejected

- Dropping `.class` from the kit's return type: the builder is a `Shorthand` of `effect/ui`, so the type would be rebuilt by hand; a test that reads the chain is cheaper and says why.
- Free `className` prop on the kit: reopens the hole (any string, no CSS check).
- One variant per visual quirk in the core recipe: ~60 one-off buttons would bloat `variant`; a named look
  keeps the core four small and the quirks greppable.
