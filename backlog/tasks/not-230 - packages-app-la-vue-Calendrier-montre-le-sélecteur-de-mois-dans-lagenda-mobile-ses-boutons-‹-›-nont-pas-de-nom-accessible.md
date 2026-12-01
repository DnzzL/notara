---
id: NOT-230
title: >-
  packages/app: la vue Calendrier montre le sélecteur de mois dans l'agenda
  mobile, ses boutons ‹ › n'ont pas de nom accessible
status: needs-triage
assignee: []
created_date: '2026-11-29 19:49'
labels:
  - bug
dependencies: []
priority: low
ordinal: 194000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
components/db/CalendarView.tsx: le bloc de navigation du mois porte hidden={isCompact} mais sa classe flex l'emporte sur l'attribut: à 390px l'agenda affiche « November 2026 ‹ › » alors que le commentaire dit qu'il est masqué (un agenda liste tous les enregistrements, le stepper ne fait rien d'utile). Les IconButton ‹ et › n'ont ni aria-label ni title. Le port (NO-27) reproduit les deux pour la parité (le port ajoute des aria-label, invisibles).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 À <880px l'agenda n'affiche pas le sélecteur de mois
- [ ] #2 Les boutons ‹ › ont un nom accessible
<!-- AC:END -->
