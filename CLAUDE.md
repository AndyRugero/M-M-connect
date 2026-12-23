# M&M Connect — Mitarbeiter-App & Admin-Plattform

Bilingual (Deutsch / Englisch) workforce, shift scheduling, time-tracking, vacation planning, and internal communications platform for **M&M Catering** (Wien, Österreich).

Architecture mirrors the **Vite + React 19 + Express 5 + PostgreSQL** stack (no Docker, no Kubernetes).

## Commands
- `npm run server` — builds `@mm/shared` and starts the Express API on **http://localhost:5002**
- `npm run dev` — starts the Vite frontend on **http://localhost:3300**
- `npm run build` — builds `@mm/shared` and production frontend bundle into `dist/`
- `npm run typecheck` — strict TypeScript check across `src/` and `shared/src/`
- `npm test` — runs Vitest unit tests (`src/**/*.test.ts`, `shared/src/**/*.test.ts`)
- `npm run test:backend` — runs Express/JWT/QR/Admin unit tests (`backend/tests/*.test.js`, `backend/utils/*.test.js`) with `node --test` + `supertest` (no live DB required)
- `npm run test:all` — runs both frontend/shared Vitest tests and backend unit tests

## Stack
- **Frontend:** React 19 + Vite 8 + TypeScript (strict), Lucide icons, `qrcode`, Zod (`@mm/shared`). Plain modular CSS using design tokens (`src/styles/tokens.css`, `src/styles/ui.css`) matching the CEU broadcast dashboard design system (light + dark theme, mobile-first).
- **Backend:** Express 5 (CommonJS) in `backend/`, PostgreSQL `pg` wrapper (`backend/db.js`), JWT Bearer authentication (`middleware/authGuard.js`), RBAC (`middleware/roleGuard.js`), TOTP 2FA with QR codes (`otplib` + `qrcode`), Staff Badge/Check-In JWT QR codes (`routes/qr.js`), Admin directory/settings/notices (`routes/admin.js`), audit logging (`services/auditService.js`), and Nodemailer (`services/emailService.js`).
- **Database:** `database/migrations/` contains clean PostgreSQL auth, admin, settings, notices, and audit-log tables ready to be extended with catering operational tables (`shifts`, `time_entries`, `vacations`).

## Conventions
- Frontend is strict TypeScript (no `any`). Backend is CommonJS JavaScript.
- Validate request bodies with Zod schemas from `@mm/shared` (`parseOr400` in `backend/utils/http.js`).
- Guard admin routes with `[authenticateToken, requireRole(['admin'])]`.
- Guard UUID params with `requireUuidParam`.
- Keep all styling aligned with `src/styles/tokens.css` and `src/styles/ui.css` (mobile-first, light + `data-theme="dark"`).
- Never commit `.env` secrets; copy `backend/.env.example` to `backend/.env`.

