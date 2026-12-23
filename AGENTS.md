# M&M Connect — Agent Instructions

This repository implements **M&M Connect** (Mitarbeiter-App & Admin-Plattform for M&M Catering, Vienna).

## Workspace Rules
1. Follow the architecture and conventions documented in `CLAUDE.md`.
2. Keep the backend cleanly structured in `backend/` (Express 5 CommonJS) with `database/migrations/` focused on authentication, RBAC/admin, QR/JWT, company settings, notices, and audit logs until operational catering DB tables are added.
3. Do NOT add Docker or Kubernetes manifests to this repository unless explicitly requested.
4. Keep the UI bilingual (**Deutsch / Englisch** via `src/lib/i18n.ts`) and visually faithful to the broadcast dashboard tokens in `src/styles/tokens.css` and `src/styles/ui.css`.
5. Run `npm run typecheck`, `npm test`, `npm run test:backend`, and `npm run build` after changes.

