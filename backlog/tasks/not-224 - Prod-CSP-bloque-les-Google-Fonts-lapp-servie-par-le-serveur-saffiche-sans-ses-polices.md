---
id: NOT-224
title: >-
  Prod CSP bloque les Google Fonts : l'app servie par le serveur s'affiche sans
  ses polices
status: needs-triage
assignee: []
created_date: '2026-11-27 21:47'
updated_date: '2026-11-27 21:51'
labels:
  - bug
dependencies: []
priority: medium
ordinal: 188000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
packages/server/src/middleware.ts:29 envoie style-src 'self' et font-src 'self'. packages/app/index.html (et app-effectui) chargent Bricolage/Archivo/JetBrains Mono depuis fonts.googleapis.com (docs/design-system.md: 'Loaded from Google Fonts'). En prod (serveur qui sert dist), le navigateur bloque la feuille → polices système. Vu en NO-22 sur le build app-effectui servi par le serveur :3108 ; les serveurs Vite dev n'envoient pas de CSP, d'où l'absence de signal. NOT-6 supposait des polices auto-hébergées.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 L'app servie par le serveur de prod rend en Bricolage/Archivo/JetBrains Mono
- [ ] #2 /privacy reflète la source des polices (Google ou auto-hébergé)
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
NO-22 : mesuré en navigateur, serveur prod (NODE_ENV=production) servant packages/app/dist sur :3109 → document.fonts.size = 0 sur /login ; même dist app-effectui via vite preview (sans CSP) → 45 font faces.
<!-- SECTION:NOTES:END -->
