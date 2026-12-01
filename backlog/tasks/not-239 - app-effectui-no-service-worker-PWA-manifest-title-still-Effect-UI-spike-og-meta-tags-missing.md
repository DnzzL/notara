---
id: NOT-239
title: >-
  app-effectui: no service worker/PWA manifest, title still 'Effect UI spike',
  og/meta tags missing
status: needs-triage
assignee: []
created_date: '2026-12-01 10:31'
updated_date: '2026-12-01 14:53'
labels:
  - bug
dependencies: []
priority: high
ordinal: 202000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/app-effectui/index.html title is 'Notara (Effect UI spike)'; no description/og/twitter/apple-touch meta, no favicon links, no manifest. vite.config.ts has no VitePWA: no installable PWA, no offline, no sw-update (packages/app had all). Found while switching the Docker image to app-effectui (NO-33).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 index.html carries title Notara, description, og/twitter, favicon and apple-touch links like packages/app
- [ ] #2 Decision recorded: PWA/service worker ported or dropped
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
NO-35: title, meta, og, favicons and a static manifest.webmanifest done in app-effectui (index.html + vite.config.ts). No service worker/offline by design: the retire-old-service-worker plugin stays. Offline SW remains open.
<!-- SECTION:NOTES:END -->
