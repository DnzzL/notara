---
id: NOT-197
title: 'Spike: block editor on Effect UI (docket NO-5)'
status: ready-for-human
assignee: []
created_date: '2026-11-27 10:32'
updated_date: '2026-11-27 10:32'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 165000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Go/no-go for porting BlockEditor to Effect UI: host the existing TipTap editor in a Mount vs native rewrite. Prototype in packages/app-effectui/src/BlockEditor.ts. Builds on NOT-196. Not merged.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 TipTap hosted via Mount, per block, edits + Enter-split persisted through the local server
- [ ] #2 tsc app-effectui + server tests green; Story/Scene tests through the component seam
- [ ] #3 Go/no-go + gaps recorded in notes
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
## Verdict: GO for wrapping TipTap/ProseMirror in an Effect UI Mount. NO-GO for a native editor rewrite (85% sure).
Why wrap: Mount.makeStream is the documented third-party-editor seam (args in = Model, facts out = messages, Scope releases the editor). Per-block isolated editor (settled architecture) maps 1:1 to one mount per block. ProseMirror schema stays the sanitiser; blockDocument.splitBlock (NOT-119, already pure) is reused unchanged. Native rewrite = re-implementing ProseMirror (IME, selection, marks, paste, undo) for zero user gain.

## Prototype (packages/app-effectui/src/BlockEditor.ts, ~250 lines)
- AttachBlockEditor mount: args {id,type,content,autofocus}; emits Edited(html) debounced 500ms, Enter(before,after,newId). Editor never leaks past the mount; Model holds only HTML strings.
- BlockEditor component: Model {blocks,focusId,error}; Enter -> existing pure splitBlock -> SaveBlock + CreateBlock Commands; focus is data (autofocus arg). Failed save lands in Model.error (role=alert).
- Reuse via package imports map (#editor-schema, #block-editing, #block-types, #block-document) + app-editor.d.ts: runtime = real packages/app files, types = declarations (same trick as #rpc-client).
- Ran against local server (browser): heading + paragraph blocks editable, marks kept across split, new block focused and typed into, state identical after reload. Found+fixed: server silently replaces non-ULID block ids -> use ulidx.
- a11y: each editor = role=textbox aria-multiline aria-label=Block (set via editorProps); tests/locators find them by role. Not audited with a screen reader.
- Tests (vitest, through the component seam): Scene (one host per text block, placeholder for others), Story (edit saves, Enter split -> 2 commands + indices + focus, refused save shown). Total 13 pass.

## Gaps (not done)
- Per-block only handles paragraph/heading Enter-split. Lists/todo/code/toggle/callout keep TipTap's own Enter. Backspace-merge (mergeBlocks), arrow/column nav, indent/outdent, drag reorder, block-type transforms: not ported; BlockNavigationExtension is a vanilla TipTap Extension so it should drop in but its React callbacks need to become mount events.
- Menus: SlashMenu, PageReferenceMenu (@tiptap/suggestion + React), BlockContextMenu, DragHandle, BubbleMenu are React. Rebuild as Effect UI components (ui-kit Menu/Combobox) positioned from a mount event (caret rect); the suggestion plugin renders through a render() callback so it can emit rect+query instead of mounting React. Estimate 1-2 wk.
- Node views: CalloutExtension uses ReactNodeViewRenderer; editorSchema.ts imports it, so loading the shared schema pulls React + @tiptap/react into the Vite bundle. Needs a vanilla nodeView (or schema split) before React can leave. Details/Callout/PageReference node specs are reusable.
- Not-text blocks (image/pdf/file/database/pageLink/people/viewReference/divider) show a placeholder; renderer-registry stays React.
- Presence/locks (BlockLockedError), remote block updates, undo history, uploads/paste: not ported. Editor owns its content while mounted; Model changes to content from outside are ignored (needs a changes-stream setContent when not focused).
- Save race: edit then Enter inside 500ms is safe (Enter clears the timer and saves before), but there is no ordering between SaveBlock and CreateBlock of different blocks, and no retry on FailedSave (error shown only).
- Debounce lives in the mount (setTimeout), not Effect time, so TestClock cannot drive it; Play tests can't exercise the editor (mount does not run in TestHost). Editor behaviour itself is only proven by browser run + Scene/Story on the seam.
- Pre-existing blockText read-only walker now unused by the app (kept, still tested).
- Shared build needed before vitest (packages/shared dist).
<!-- SECTION:NOTES:END -->
