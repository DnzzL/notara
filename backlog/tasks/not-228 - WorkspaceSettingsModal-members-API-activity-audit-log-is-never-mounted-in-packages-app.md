---
id: NOT-228
title: >-
  WorkspaceSettingsModal (members + API activity audit log) is never mounted in
  packages/app
status: needs-triage
assignee: []
created_date: '2026-11-28 17:52'
updated_date: '2026-11-28 20:15'
labels:
  - bug
dependencies: []
priority: medium
ordinal: 192000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/app/src/components/WorkspaceSettingsModal.tsx has no importer: the workspace menu offers Settings, Import, Trash only. The audit log of API-key writes (listAuditLog) is therefore unreachable in the app. The effect-ui port keeps a « Members & API activity » menu entry (NO-15) opening its copy of the modal; NO-26 measured it as the only remaining workspace-menu diff (0.30 / 1.32 %) and left it in place so nothing is lost. Decide: wire the modal into the app (port already has it) or delete it from both and drop the port entry.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Decision recorded: mount the modal in the app, or delete it in app and port
<!-- AC:END -->
