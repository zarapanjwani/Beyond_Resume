# Beyond Resume: lifecycle review and non-functional requirements

Reviewed on 13 December 2026, against the 12-step lifecycle in `Imp.txt`. This review is written to be critical: it lists what is missing and what is weak, not only what works.

Status key: **Done** = exists in the repo and was checked. **Partial** = exists but has gaps. **Missing** = no evidence in the repo.

---

## 0. Summary

The engineering (steps 6 to 11) is stronger than most student or solo projects. The backend checks every request itself and does not rely on the frontend. Unit tests: 227 passing (plus 2 added in this review). Typecheck is clean.

The weak parts are the steps that sit **before** and **after** the code:

1. **Product (steps 1 to 4).** No user research, PRD or success metric is kept in the repo. The code refers to "PRD 4.1" and "PRD 12.2", but that PRD is not here.
2. **Scope.** The app tries to do eight things: resume upload, resume builder, JD match, roles, roadmap, mock interviews, chat and job search. Each one competes with a focused, funded product. "All in one and free" is not a moat.
3. **Sustainability.** Every account gets 200 free credits. The only thing stopping someone from opening many accounts is the IP rate limit, because email is never verified. The app runs on free-tier AI keys and has no revenue, so cost and capacity hit a ceiling at a small number of users.
4. **Operations (step 12).** There is no git history, no CI, no staging, no external monitoring and no tested backup. The project zip next to this folder contains the real `server/.env`.

---

## 1. Does the backend check every important request on its own?

| Area | Status | What enforces it on the server | Gaps |
|---|---|---|---|
| Authentication | Done | `middleware/auth.ts`: the JWT in an httpOnly cookie is checked, then the user is re-read from the DB on **every** request (session_version), so "log out everywhere" takes effect at once. Refresh tokens rotate and reuse is detected. bcrypt with a dummy hash keeps timing the same for unknown emails. | The login error tells the user whether an email exists (a deliberate UX choice; sign-up also reveals it). The per-email lockout lets an attacker lock a known user out for 15 minutes. Email is never verified. |
| Authorization | Done | Every user query filters on `user_id`. Child rows (questions, rounds) are joined back to the session owner (`interviewService.ts:88`, `:677`). Admin is a separate signing secret and cookie, its identity lives only in env, and access can be limited by IP. | Jobs are shared data by design. Nothing else is exposed across users. |
| Business logic | Done | Credits: the user row is locked (`FOR UPDATE`), balance and daily limit are checked in the same transaction, the charge is idempotent through a server-built key, and refunds happen once. Interview timers are decided by the server. Readiness and match scores are computed on the server. | Limits are only in memory, so a restart resets them. Run one instance only (already noted in the README). |
| API requests | Done | Zod `validate()` on params, query and body (unknown keys removed). Global limit of 300 per minute per IP. Per-user AI, chat, upload and PDF limits. The CSRF header is required on every write. Body limit is 1 MB. | The JD route reads multipart fields by hand instead of through Zod, but the service checks type and length itself (`jdService.ts:104-113`). |
| Payments | Not applicable | There is no payment gateway. Credits are virtual and free. | If you add paid credits: create the order on the server, verify the gateway's webhook signature, grant credits only from the webhook, and reuse the existing idempotent `credit_transactions` ledger. **Never** trust a "payment success" call from the browser. |
| File uploads | Done | Memory storage only. Extension and MIME are checked, **and** the `%PDF-` magic bytes, size, encryption and page count (`utils/pdfReader.ts`). The resume classifier refuses non-resumes. Downloads send `nosniff` and a cleaned filename. 10 uploads per hour per user. | PDFs are stored in Postgres. That is simple, but on Neon's free 0.5 GB it fills up after roughly a few hundred users. Move the files to object storage (R2/S3) before growing. |
| AI integration | Done | Keys stay on the server. Personal data is removed before every call. Resume text is wrapped as data (prompt-injection defence). Every output is checked against a schema, retried, then a fallback provider or built-in fallback, then a refund. A fabrication check runs on the resume rewrite. Concurrency queue. | No evaluation set measures answer *quality* (role advice, interview scoring). **Free-tier Gemini terms allow Google to use prompts to improve its products**, so check the current terms and say so in the Privacy Policy. |
| Data validation | Done | Zod everywhere. Env is validated at boot (the server refuses weak secrets in production). Builder completeness rules are re-checked on the server. | The admin env checks never ran (**fixed**, see section 4). |
| Security | Done (strong) | Strict CSP with no inline scripts. HSTS, frame-ancestors none, no-referrer, `Cache-Control: no-store` on the API. Parameterised SQL. Markdown is sanitised (`rehype-sanitize`). Preview iframe has no scripts. Puppeteer runs with JavaScript off and network requests blocked. `npm audit` on the server: 0. | Client: react-router 6.30.6 has advisories (open redirect, ReDoS). No v6 fix exists, so v7 is needed. The SSR issues do not apply to this SPA, and the login redirect was hardened (section 4). Real secrets are inside `careerapp-2026-12-11.zip`. |

---

## 2. The 12 steps

### 1. Problem identification: Partial
- **Have:** the README describes features, not the problem.
- **Weakness:** the problem is not written down. "Help job seekers" is too broad. The data already points at a narrower user: Indian students and freshers, with IST credit days, campus imagery, internship search and "student / fresher / working" onboarding.
- **Do:** write a one-paragraph problem statement, for example: "Final-year students in tier-2/3 Indian colleges do not know which roles fit their resume, or how to prepare for those interviews, without paid coaching." Every feature that does not serve that sentence becomes a "nice to have".

### 2. Market and user research: Missing
- **Competitors the app goes up against:** resume scoring and tailoring (Jobscan, Teal, Rezi, Enhancv), interview practice (Final Round AI, Huru, Google Interview Warmup, which is free), Indian job platforms that add their own AI tools (Naukri, Internshala, LinkedIn Premium), and general chatbots that do everything here when the user writes a good prompt.
- **Honest position:** the realistic edge is *free + India-specific + connected* (resume → roles → roadmap → interview for that role → matching jobs). Each part alone is weaker than the specialist tool.
- **Do:** interview 10 to 15 target users before adding features. The admin page already tracks feature use: find which one or two modules people come back to, and invest there.

### 3. Requirement gathering: Partial
- Functional requirements exist only implicitly, in code and the README. There is no Must / Should / Nice split and no acceptance criteria file.
- **Cut candidates (Nice to have):** the 3D hero scene, the intro reel, the roadmap game layer and celebration XP. They cost bundle size and upkeep and do not help a user get hired.

### 4. PRD: Partial (not in the repo)
- The code cites PRD section numbers, so a PRD exists somewhere. **Put it in `docs/PRD.md`** with acceptance criteria per feature, and keep it updated. Otherwise the "PRD 12.2" comments are references nobody can check.

### 5. UI/UX design: Partial
- **Good:** one strings file, design tokens, loading, empty and error states, an onboarding tour, "Working" stages for long AI waits, 443 ARIA attributes, theme support.
- **Weak:** the landing page ships about 0.9 MB of 3D code (`HeroScene`) plus a 0.66 MB main bundle, uncompressed. For students on low-end Android phones on 4G this is the first impression. There is no automated accessibility check and no usability test with real users.
- **Do:** load the 3D scene only on desktop with `prefers-reduced-motion: no-preference`, and use a static image otherwise. Run Lighthouse and axe on Landing, Dashboard and Interview.

### 6. System architecture: Done (fits the current scale)
- A modular monolith in one container (React SPA, Express API, Postgres, Puppeteer, in-process job collector). This is the right choice for one developer.
- **Limits to know about:**
  - Rate limits, the AI queue and cooldowns are in memory, so the app can run as **one instance only**.
  - Puppeteer runs in the API process, so a burst of PDF requests slows the whole API.
  - Job collection uses in-process timers. On a free host that sleeps when idle, the 08:00 and 20:00 runs **will not happen**. The catch-up at start-up covers it only partly.
- **Upgrade path, in order:** a Postgres-backed rate limiter (or Redis), then the PDF and discovery work in a separate worker, then object storage for files.

### 7. Database design: Partial
- **Good:** 16 ordered SQL migrations, ownership columns, idempotency keys, a statement timeout.
- **Missing:** down or rollback migrations, a written backup and restore procedure (and one real restore test), data retention rules (how long chats, PDFs and error logs are kept), and a data export for users.

### 8. Frontend development: Partial
- TypeScript, React Query, route guards, an error boundary and client error reporting are in place.
- **Missing:** frontend tests (no Vitest component tests, no Playwright). react-router needs the v7 upgrade.

### 9. Backend development: Done
- See section 1. This is the strongest part of the project.

### 10. AI integration: Done, with no quality evaluation
- **Reliability engineering is good:** schema checks, retries, fallback across providers and keys, refunds, removal of personal data.
- **Missing:** a fixed evaluation set (for example 30 anonymised resumes plus 20 job descriptions with expected roles and scores) run before every prompt or model change. Free-tier model names change often (the README says so), so outputs can drift quietly.
- **Risk:** role and roadmap advice may be wrong without anyone noticing. Show users that it is AI-generated guidance (check this is already in the UI copy) and give them a way to report a bad answer.

### 11. Testing and security: Partial
- **Have:** 229 unit tests, an end-to-end script against a real DB with AI mocked, an auth smoke script, and a security design checked in section 1.
- **Missing:** CI (**added**, see section 4), browser end-to-end tests, a load test (even a simple `autocannon` run against `/jobs/search` and one AI route with the AI mocked), and a regular dependency review.

### 12. Deployment: Partial
- **Have:** a multi-stage Dockerfile that runs as a non-root user with a healthcheck. The server refuses unsafe production config. Free Neon and Render are documented.
- **Missing:**
  - Version control. This folder is **not a git repository**. Run `git init` and push to a **private** repo first; `.env` is already ignored.
  - A staging environment (a second Neon branch and a second Render service is enough).
  - External uptime and error monitoring (for example UptimeRobot on `/api/v1/health`, and Sentry or similar). Today errors go only to your own DB table, which you see only if you open /admin.
  - A rollback plan (redeploy the previous image tag) and an incident note.
  - Rotating the secrets that are in the zip.

---

## 3. Non-functional requirements: added, removed, improved

`Imp.txt` lists NFR *categories* only. A requirement without a number cannot be tested, so each one below has a target. **Keep** = already met, **New** = add it, **Changed** = tightened or corrected.

| # | NFR | Target (measurable) | Status |
|---|---|---|---|
| N1 | **Security: authentication** | Passwords hashed with bcrypt. Access token at most 15 minutes. Refresh token rotates and is revoked when reused. Lock after repeated failures. | Keep |
| N2 | **Security: authorization** | Every read or write of user data filters on the authenticated `user_id`. An automated test proves that user B gets 404 on user A's resume, JD match, interview and chat. | Changed: add the cross-user test to `scripts/e2e.mts` |
| N3 | **Security: input** | Every route validates params, query and body on the server. No string-built SQL. | Keep |
| N4 | **Security: dependencies** | `npm audit --omit=dev` has no high or critical issues in the server. In the client, an exception is allowed only if it is written down here. | New (CI enforces it on the server) |
| N5 | **Security: secrets** | Secrets only in host env vars, never in git, zips or logs. Rotate them after any exposure. | Changed: the zip broke this |
| N6 | **Privacy** | Personal data is removed before AI calls. Users can delete their account (done) and **export their data** (missing). The policy names the AI providers and their data-use terms. Follow India's DPDP Act 2023 basics: consent, purpose, deletion, a grievance contact. | Changed |
| N7 | **Performance: API** | p95 under 300 ms for non-AI reads at 20 concurrent users. AI routes show progress and time out at 30 s (`AI_TIMEOUT_MS`). | New: measure with a load test |
| N8 | **Performance: frontend** | Landing page: under 250 KB of JS gzipped on mobile, and Largest Contentful Paint under 2.5 s on a "Slow 4G" Lighthouse run. | New: currently fails (3D bundle) |
| N9 | **Availability** | A health check is monitored from outside every 5 minutes, with an alert to the owner. Target 99% per month (free host sleeping is accepted and stated). | New |
| N10 | **Reliability: AI** | An AI failure never takes credits (automatic refund, once). The user always gets a clear message, never a blank screen. | Keep |
| N11 | **Reliability: data** | Daily automated backup. **One documented restore test per month.** Data loss no more than 24 h (RPO 24 h) and back up within 4 h (RTO 4 h). | New |
| N12 | **Scalability** | Supports about 50 active users on one instance with free AI keys. Any growth beyond that must first move rate limits to a shared store and files to object storage. | Changed: the real limit is now written down instead of implied |
| N13 | **Cost** | Monthly AI and hosting cost is tracked. Each account is capped by credits (50 a day, 200 a month). Abuse from many accounts is limited by email verification (missing) or by limits per device and IP. | New |
| N14 | **Accessibility** | WCAG 2.2 AA on the core flows (sign-up, upload, JD match, interview). No axe "serious" or "critical" issues. Fully usable with the keyboard. | Changed: was a category only, now it has a test |
| N15 | **Maintainability** | Git with CI that must pass before merge. Unit tests on all scoring and credit rules (done). README and PRD updated in the same change as the code. | Changed |
| N16 | **Observability** | Structured logs (pino, done) with a request ID, an error log in the admin page (done), plus an external alert on 5xx spikes. | Changed |
| N17 | **AI quality** | A fixed evaluation set is run before any prompt or model change. Role advice must agree with the human-labelled set at least 80% of the time. | New |
| ~~N-old~~ | ~~"Scalability: handle many users"~~ | **Removed** as worded: it cannot be tested, and it is not true with free AI keys and one instance. Replaced by N12 and N13. | Removed |

---

## 4. Changes made in this review

1. **Bug: the admin config checks never ran.** `server/src/config/env.ts` compared the number of admin settings with `4`, but only 3 exist since the TOTP secret was removed. So the bcrypt-format, length and "different from user secrets" checks were skipped. They now run. Your current `.env` was checked and passes them.
2. **Safer server-side fetching.** An RSS job source (added in admin) can no longer point at IP addresses, internal hostnames (`localhost`, `*.internal`, `*.local` and similar), custom ports or URLs with a login inside (`server/src/discovery/connectors.ts`). Tests added in `server/tests/jobs.test.ts`.
3. **Open redirect hardening after login.** `client/src/pages/auth/Login.tsx` now goes back only to same-site paths. This blocks the react-router backslash and control-character bypasses until v7.
4. **CI added:** `.github/workflows/ci.yml` runs the server typecheck, tests and audit, and the client build, on every push and pull request.

Checked after the changes: server typecheck clean, all 229 unit tests passing, client typecheck clean.

---

## 5. What is left, in priority order

| Priority | Action | Effort |
|---|---|---|
| P0 | Rotate the JWT, admin, AI, Adzuna and JSearch secrets **if the zip was ever shared**, and delete the zip or remove `.env` from it. | 30 min |
| P0 | `git init`, first commit, push to a private GitHub repo (CI then runs on its own). | 15 min |
| P1 | Add email verification, or at least one account per device or IP per day, so free credits cannot be farmed. | 1 to 2 days |
| P1 | External uptime and error alerts, plus a written backup and restore test. | half a day |
| P1 | Write `docs/PRD.md` with a problem statement, a Must / Should / Nice split and acceptance criteria. | 1 day |
| P1 | Upgrade react-router to v7. | half a day |
| P2 | Cross-user authorization test, a Playwright test for the main journey, an AI evaluation set. | 2 to 3 days |
| P2 | Lazy-load or remove the 3D landing scene on mobile. | half a day |
| P2 | Move PDFs to object storage, add user data export, write a retention policy. | 2 days |
| P3 | Shared-store rate limits plus a separate worker for PDFs and discovery, only when more than one instance is needed. | when needed |
