<p align="center"><img src="client/public/brand/logo-full.png" alt="Beyond Resume: Your Next Chapter." width="360"></p>

# Beyond Resume

> **Your Next Chapter**

**An AI career assistant for students and freshers in India.** It takes someone from "I have a rough resume" to "I applied to the right job, ready for the interview". It scores and improves their resume, matches it to job descriptions, builds a step-by-step roadmap for a target role, suggests certifications for that role, runs timed mock interviews with voice, and shows real openings from company career pages with a match score.

It runs entirely on free tools: Node.js, PostgreSQL, and the free tiers of Google Gemini and Groq. No paid API is needed.

Built by **Zara**, a third-year student. Suggestions and constructive criticism are welcome (see [Contact](#18-author-and-contact)).

---

## Contents

1. [The problem and the answer](#1-the-problem-and-the-answer)
2. [Features](#2-features)
3. [How a user moves through the app](#3-how-a-user-moves-through-the-app)
4. [Architecture](#4-architecture)
5. [Tech stack](#5-tech-stack)
6. [Folder structure](#6-folder-structure)
7. [AI: reliability, cost and privacy](#7-ai-reliability-cost-and-privacy)
8. [Job discovery](#8-job-discovery)
9. [Credits](#9-credits)
10. [Security](#10-security)
11. [Admin panel](#11-admin-panel)
12. [Database and migrations](#12-database-and-migrations)
13. [Run it locally](#13-run-it-locally)
14. [Environment variables](#14-environment-variables)
15. [Testing](#15-testing)
16. [Deploy for free (Vercel + Render + Neon, or all on Vercel)](#16-deploy-for-free-vercel--render--neon-or-all-on-vercel)
17. [Known limits](#17-known-limits)
18. [Author and contact](#18-author-and-contact)

---

## 1. The problem and the answer

Students applying for their first job usually face four problems at once:

| Problem | What Beyond Resume does |
|---|---|
| They do not know if their resume is good enough | Upload a PDF and get a score, section-by-section feedback and missing skills. Or build a resume from scratch in a guided wizard with 4 templates. |
| They apply to jobs that do not fit | Paste a job description to see how well the resume matches, then get a tailored copy of the resume for that job. |
| They do not know what to learn next | Pick a target role and get a roadmap of levels (like a game), with topics, goals and where to learn each one, plus the certifications that fit that role and their experience. |
| Interviews make them nervous | Practise timed aptitude, technical and HR rounds, answer by typing or speaking, and get a scored report. |

On top of that, **Find Jobs** shows current openings straight from trusted companies' own career pages, scored against the user's skills, with an **Apply now** button that opens the company's job page.

---

## 2. Features

### For users

- **Resume check.** Upload a PDF. Only resumes are accepted; invoices, certificates and other documents are refused. The app reads the resume with its own parser and with AI, merges both readings, and gives an overall score, strengths, gaps and suggestions.
- **Resume builder.** A 7-step wizard (personal, education, skills, projects, experience, extras, template), 4 templates (Classic, Modern, Creative, Professional), a live preview and PDF download. An optional AI pass (5 credits) polishes the wording without inventing facts.
- **JD match.** Paste any job description to get a match score, matched and missing skills, and a downloadable report. "Make a resume for this job" creates a tailored copy that only reorders and rewords existing facts.
- **Career roles and roadmaps.** The app suggests roles from the user's profile, then builds a gamified roadmap. Levels unlock one after another, and each has a lesson, topics, "where to learn it" links and the user's own custom goals.
- **Certifications.** For the chosen role and experience level (Fresher, 0–1, 1–3 or 3–5 years), the app lists fitting certifications from Google, Microsoft, AWS, IBM, Meta, Anthropic (Claude), Great Learning, NPTEL, Kaggle, freeCodeCamp and others. Each card shows whether it is free, free to learn with a paid certificate, or paid, and opens the official page (Google certificates open on Coursera). This is a website-only feature: the list lives in `client/src/content/certifications.ts`, with no server code.
- **AI mock interviews.**
  - One interviewer, **Aria**, shown as a video of a woman interviewer, who reads each question aloud in a female voice.
  - Technical roles get up to 3 rounds (aptitude, technical, HR). Other roles get one role-specific round.
  - Timers are kept on the server, so refreshing the page never resets them.
  - Answers can be typed or spoken (browser speech recognition, after a microphone check).
  - Each round ends with a scored report, and past attempts can be compared.
- **AI assistant chat.** A career chatbot that streams its replies, available on every page.
- **Find Jobs.** Opens with the **top 20 trusted companies** hiring in India and their latest openings. A detailed search (role, city and radius, work mode, experience, job type, skills) shows **only jobs for the chosen role**, with match scores and reasons. Jobs can be saved for later.
- **Dashboard.** A career readiness score (profile 15%, skills 25%, projects 20%, interviews 20%, roadmap 20%) with the next best step, recent activity and notifications.
- **One experience scale everywhere.** Profile, welcome questions, Find Jobs and Certifications all use the same four levels: **Fresher** (students and interns count as freshers), **0–1 year**, **1–3 years** and **3–5 years**. Job types are **Full time, Part time, Contract** and **Freelance**.
- **First-run experience.** Three short welcome questions, then a guided tour of the real pages. The tour can be replayed any time.
- **Account safety without email.**
  - Every account gets **2 recovery codes**, shown once at sign-up. Each is 20 characters, like `ABCDE-FGHJK-LMNPQ-RSTUV`.
  - "Forgot password" asks for the email and one code, then lets the user set a new password and signs them in.
  - Login errors say exactly what is wrong ("No account found with this email" or "Incorrect password").
- **Other pages.** Light and dark theme, FAQ, Terms and Privacy pages, a developer note on the landing page, and a "Contact me" box (LinkedIn and email).

### For the owner

- **Admin panel at `/admin`.**
  - Shows real users and test accounts separately, sign-ups, active users, feature use, credits, refunds, problems grouped by page and a security log.
  - Gives full control of job sources and job collection.
  - The admin never sees resume text, chats or interview answers.
- **Sign-up switch.** `ALLOW_REGISTRATION=false` closes new sign-ups while existing accounts keep working.

---

## 3. How a user moves through the app

```
Landing page ──► Register (gets 2 recovery codes) ──► Welcome questions ──► Guided tour
                                                                                │
        ┌───────────────────────────────────────────────────────────────────────┘
        ▼
   Dashboard (readiness score, next step)
        │
        ├─► Resume: upload & score  ──or──  build with the wizard
        ├─► JD match ──► tailored resume for that job
        ├─► Career roles ──► roadmap levels ──► lessons and goals
        ├─► Certifications for that role and level ──► official course page
        ├─► Mock interview (aptitude → technical → HR) ──► report
        ├─► Find Jobs ──► top 20 companies / search ──► Apply now (company site)
        └─► AI chat (any page)
```

---

## 4. Architecture

```
                       Browser (React single-page app)
                                   │  same origin: /api/*
                                   ▼
   ┌───────────────────────────────────────────────────────────────┐
   │ Express API (Node.js, TypeScript)                              │
   │  auth · resumes · builder · JD · career · interview · chat    │
   │  jobs · credits · dashboard · admin                            │
   │                                                               │
   │  AI layer ── redaction ─► Gemini (primary) ─► Groq (backup)    │
   │           ◄─ schema check, retry, fallback, refund            │
   │                                                               │
   │  Job discovery scheduler (08:00 and 20:00 IST)                 │
   │           ─► public company boards and feeds (no keys)         │
   │                                                               │
   │  Puppeteer + Chromium ─► PDF reports and resumes               │
   └──────────────────────────────┬────────────────────────────────┘
                                  ▼
                      PostgreSQL (all data, including uploaded PDFs)
```

Key design decisions:

- **One address for the browser.** The browser always talks to one address, so login cookies work without any cross-site setup.
  - In development, Vite forwards `/api` to the server.
  - In production, either the server also serves the built website (Docker), or Vercel serves the website and forwards `/api/*` to the server.
- **No files on disk.** Uploaded PDFs are stored in Postgres, so the server can run on hosts with no persistent disk.
- **Migrations run on start.** Plain SQL files in `server/migrations` are applied once each, in order, whenever the server starts.
- **All screen text in one file**: `client/src/content/strings.ts`. This makes copy changes and future translation simple.

---

## 5. Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, Motion, Lucide icons. Fonts are bundled (Public Sans, Libre Caslon); nothing loads from Google. |
| Backend | Node.js 22, Express, TypeScript (ESM), Zod validation, `pg` |
| Database | PostgreSQL 14+ |
| AI | Google Gemini (primary) and Groq (backup), free tiers, several models and keys tried in order |
| PDFs | Puppeteer with Chromium |
| Auth | bcrypt, short-lived JWT access token, rotating refresh token in an httpOnly cookie |
| Testing | Vitest (unit), a full end-to-end script against a real Postgres with the AI mocked, Playwright for UI checks |
| Hosting | Docker image, or Vercel (website) + Render (API) + Neon (database), all free tiers |

---

## 6. Folder structure

```
careerapp/
├── Dockerfile              one image: builds client + server, installs Chromium
├── client/                 the website
│   ├── vercel.json         Vercel settings: /api forwarding, security headers
│   ├── public/brand/       logo files (mark, full logo, favicons)
│   ├── public/interviewer/ interviewer.mp4 (Aria, the interviewer video)
│   └── src/
│       ├── content/strings.ts   every piece of screen text
│       ├── content/certifications.ts   the certifications list and role tracks
│       ├── pages/          auth, resume, builder, jd, career, interview, chat, jobs, admin, legal ...
│       ├── components/     layout, tour, ui
│       ├── services/       API client and types
│       └── context/, hooks/, utils/, styles/
├── server/                 the API
│   ├── migrations/         001 ... 018, plain SQL
│   ├── scripts/            admin-setup, e2e, auth-smoke, testAccounts, mock-dev-server
│   ├── tests/              unit tests
│   └── src/
│       ├── routes/         HTTP endpoints (all under /api/v1)
│       ├── services/       business logic (resumes, interviews, credits, dashboard ...)
│       ├── ai/             providers, prompts, schemas, key rotation, queue, streaming
│       ├── discovery/      job connectors, normalising, matching, scheduler
│       ├── admin/          admin auth and reports
│       ├── middleware/     auth, CSRF, rate limits, upload checks, validation, errors
│       ├── config/         environment validation, credit costs, logger
│       └── templates/      resume and report templates for PDFs
└── docs/SDLC-REVIEW.md     engineering review notes
```

---

## 7. AI: reliability, cost and privacy

- **Privacy first.** Before any text is sent to an AI provider, one central step removes the name, email, phone, links and address. Resume text is wrapped as data, so instructions hidden inside a resume are ignored.
- **Never trust raw output.** Every AI answer is checked against a schema and extra rules. Bad output is retried once, then the backup provider is tried.
- **Graceful failure.** If every provider fails, the app either uses built-in fallbacks (for example a bank of interview questions and rule-based scoring) or refunds the credits automatically, once, and shows the reason.
- **Free-tier friendly.**
  - Several keys and models are tried in order: Gemini key 1, Gemini key 2, Groq key 1, Groq key 2, for each model.
  - A key that hits its limit is rested for a short time so users do not wait.
  - A small queue caps how many AI calls run at once.
- **No facts invented.** Resume polishing and tailoring are told to use only facts already in the resume. Project descriptions are checked sentence by sentence against the source.
- **Keys stay on the server.** They are never logged and never sent to the browser.

---

## 8. Job discovery

Find Jobs does **not** use any paid or keyed job API, and it never scrapes LinkedIn, Naukri or Internshala.

- **Sources.**
  - Public career boards of companies hiring in India (Greenhouse, Lever, Ashby, SmartRecruiters, Workable).
  - The Remotive and Jobicy remote feeds.
  - RSS/Atom feeds added by the admin (robots.txt is checked first).
  - Jobs the admin adds by hand.

  28 employers are added on first start (for example Razorpay, Groww, CRED, Meesho, Swiggy, Bosch, Databricks). More can be added from Admin → Job sources.
- **What users see.** Companies by name ("Swiggy careers"), never the tool behind the page. **Apply now** opens the company's own job page in a new tab. The refresh schedule is not shown to users.
- **Schedule.** Jobs refresh every 12 hours (08:00 and 20:00 India time). They also refresh once at start-up if the last good run is more than 12 hours old. A Postgres lock makes sure only one run happens at a time.
- **Match score.** The score uses fixed rules, not AI: role 30, skills 35, experience 15, location 10, work mode 10. A part the posting does not mention is left out of the total rather than guessed.
- **Clean data.** The same job from two sources is merged. A job missing from its company board for 2 runs is closed. Feed jobs expire after 14 days unseen.
- **Only the chosen role.** A search shows jobs whose title is the role the user picked, or another name for it. For example, a Data Analyst search shows Data Analyst, Senior Data Analyst and Data Analyst Intern, but not Data Scientist or Business Analyst.
- **Experience and job type.** Experience is Fresher, 0–1, 1–3 or 3–5 years, and internships count as Fresher. Job types are full time, part time, contract and freelance. Saved searches from older versions still load: their old levels are mapped onto the new ones.
- **Honest coverage.** Most jobs are in Bengaluru, Hyderabad, Noida, Mumbai, Pune and Chennai. Many Indian internships are only posted on Internshala, LinkedIn and Naukri, so every result page also links to the same search on those sites.

Code: `server/src/discovery/` and `client/src/pages/jobs/`.

---

## 9. Credits

AI features cost credits so free AI limits are shared fairly.

| Item | Amount |
|---|---|
| Monthly pool | 200 credits (tops up on the 1st, India time) |
| Daily allowance | 50 credits, resets at midnight India time, does not carry over |
| Interview round (aptitude, technical or HR) | 10 each |
| Resume AI polish / tailored resume | 5 |
| JD match | 5 |

Charges happen inside a locked database transaction, so two parallel requests cannot overspend. Failures on our side refund automatically. The values live in `server/src/config/credits.ts`.

---

## 10. Security

- **Passwords:** stored as bcrypt hashes. Per-email and per-IP lockouts stop guessing.
- **Sessions:** a 15-minute access token plus a rotating refresh token in an httpOnly cookie, with reuse detection. "Log out of all devices" ends every session.
- **Recovery codes:** stored only as keyed hashes. Each works once, and a new pair can be made in Settings.
- **Requests:** CSRF header check, Zod validation on every route, parameterised SQL everywhere, request size limits, rate limits and database query timeouts.
- **Browser:** strict Content Security Policy, HSTS, clickjacking and MIME-sniffing protection, and no third-party scripts or fonts.
- **Uploads:** PDF only, with a size limit and a resume check before anything is saved.
- **Production guard:** the server refuses to start with weak or placeholder secrets, or with a `CLIENT_ORIGIN` that is not https.

---

## 11. Admin panel

The admin is **not** a database user, and no one can sign up as admin. The panel stays switched off (it shows "not found") until three settings are added.

1. In `server/`, run `npm run admin:setup`. Enter an email and a strong password (14+ characters with upper and lower case, a number and a symbol).
2. It prints `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` and `ADMIN_JWT_SECRET`. Put them in `server/.env` (or the host's environment settings) and restart.
3. Open `/admin`.

**Protection:**

- The credentials live only in server settings, so a database leak cannot create an admin.
- The admin has its own cookie (HttpOnly, SameSite=Strict, Secure).
- Sessions end after 30 minutes idle and 8 hours at most.
- Sign-in has lockouts, and every attempt goes into a security log.
- `ADMIN_IP_ALLOWLIST` can optionally limit which IPs reach the panel.

**Real users vs test accounts.**

- Accounts created by test scripts are marked `is_test`.
- The overview shows **Real users** first. Every number counts real users only unless "Include test users" is ticked.
- The Test users tab can delete test accounts. It removes only `is_test` rows, after the admin confirms the exact count.
- There is no API that marks an account as a test account. The helper script refuses to run in production and accepts only `@example.com` addresses.

---

## 12. Database and migrations

| Migration | Adds |
|---|---|
| 001–003 | base setup, users and auth, credits and activity log |
| 004–005 | resumes, career roles and JD matches |
| 006–007 | interviews, chat |
| 008–010 | jobs and admin, roadmap progress, notifications |
| 011–012 | daily credit allowance, onboarding and tour flags |
| 013–015 | job discovery tables and sources |
| 016 | test-account flag |
| 017 | removes old keyed job sources |
| 018 | one experience scale: Fresher, 0–1, 1–3, 3–5 years (old "intern" becomes Fresher, "experienced" becomes 1–3) |

Migrations apply automatically when the server starts. To run them by hand, use `npm run migrate` in `server/`.

---

## 13. Run it locally

**You need:**

- Node.js 22+
- PostgreSQL 14+
- Google Chrome or Chromium (for PDFs)
- Optionally, free Gemini and Groq keys. Without keys the app still runs, and AI features show a clear "unavailable" message.

```sql
-- 1. Create a database (names are examples)
CREATE USER careerapp WITH PASSWORD 'choose_a_password';
CREATE DATABASE careerapp OWNER careerapp;
```

```bash
# 2. Server
cd server
cp .env.example .env      # fill in DATABASE_URL, two JWT secrets, AI keys
npm install
npm run dev               # http://localhost:4000

# 3. Client (new terminal)
cd client
npm install
npm run dev               # http://localhost:5173
```

Make a random secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

If Puppeteer cannot find a browser, set `PUPPETEER_EXECUTABLE_PATH` to your Chrome or Chromium file.

**Or with Docker** (website and API on one port):

```bash
docker build -t beyond-resume .
docker run -p 4000:4000 --env-file server/.env beyond-resume
```

---

## 14. Environment variables

These live in `server/.env` locally (see `server/.env.example`), or in the host's environment settings in production. **Never commit `.env`.**

| Variable | Required | Meaning |
|---|---|---|
| `NODE_ENV` | yes | `development` or `production` |
| `PORT` | no | default 4000 (hosts like Render set it themselves) |
| `CLIENT_ORIGIN` | yes | the public website address; must start with `https://` in production |
| `TRUST_PROXY_HOPS` | no | proxies in front of the server: `1` for Render or Docker alone, `2` for Vercel in front of Render |
| `DATABASE_URL` | yes | Postgres connection string |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | yes | two different long random strings |
| `ACCESS_TOKEN_TTL_MIN`, `REFRESH_TOKEN_TTL_DAYS` | no | default 15 minutes and 7 days |
| `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_MODEL` | for AI | key(s) and comma-separated model names, tried in order |
| `GROQ_API_KEY`, `GROQ_API_KEY_2`, `GROQ_MODEL` | for AI | backup provider, same format |
| `AI_TIMEOUT_MS`, `AI_MAX_CONCURRENCY` | no | default 30000 and 3 |
| `MAX_PDF_MB` | no | upload limit in MB, default 4 (Vercel cannot accept more) |
| `DISCOVERY_ENABLED`, `DISCOVERY_TIMES`, `DISCOVERY_TIMEZONE` | no | job refresh schedule; defaults `true`, `08:00,20:00`, `Asia/Kolkata` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_JWT_SECRET` | for admin | made by `npm run admin:setup`; leave empty to switch admin off |
| `ADMIN_IP_ALLOWLIST` | no | comma-separated IPs allowed to open admin |
| `ALLOW_REGISTRATION` | no | `false` closes new sign-ups |
| `CRON_SECRET` | on Vercel | 24+ random characters; protects `GET /api/v1/cron/discovery`, which refreshes jobs on serverless hosting. Empty = endpoint off |
| `DB_POOL_MAX` | no | database connections per server instance, default 10 (3 on Vercel) |
| `DATABASE_SESSION_URL` | with a pooled `DATABASE_URL` | a non-pooled address for the two database locks (table setup, job collection): Neon direct (no `-pooler`) or Supabase session pooler (port 5432). Required when `DATABASE_URL` is pooled (Neon `-pooler`, Supabase port 6543) |
| `CONTACT_LINKEDIN_URL`, `CONTACT_EMAIL` | no | shown in the Contact box; empty hides them |

AI model names change often, so they are not hard-coded. Use models that are currently on each provider's free tier.

---

## 15. Testing

| Command (in `server/`) | What it checks |
|---|---|
| `npm run typecheck` | TypeScript |
| `npm test` | 236 unit tests: scoring, redaction, resume extraction, credits, matching, validation, admin audience rules and more |
| `npm run e2e` | 180 end-to-end checks against a real local Postgres, with the AI mocked (no keys needed) |
| `npx tsx scripts/auth-smoke.mts` | live sign-up and login flow against a running server |
| `npm run mark-test -- <email>` | marks an `@example.com` account as a test account (refuses in production) |
| `npx tsx scripts/mock-dev-server.mts` | testing helper only: an API with fake AI replies, to click through the UI without keys |

For the client, run `npm run typecheck` and `npm run build` in `client/`.

---

## 16. Deploy for free (Vercel + Render + Neon, or all on Vercel)

```
Browser ──► Vercel (website, free)  ──/api/*──►  Render (API in Docker, free)  ──►  Neon (Postgres, free)
```

- **Vercel** serves the website and forwards every `/api/*` request to Render (see `client/vercel.json`). To the browser everything is one address, so login cookies just work.
- **Render** runs the API from the `Dockerfile`. Docker is needed because PDFs use Chromium.
- **Neon** hosts Postgres, and its free plan does not expire. Render's free Postgres is deleted after about 30 days, so it is only good for a short trial.

### Step 1: Put the code on GitHub

1. Create a **private** GitHub repository.
2. Push the `careerapp` folder. `.env` is listed in `.gitignore`; after pushing, check on GitHub that `server/.env` is **not** there.

### Step 2: Create the database (Neon)

1. Sign up at neon.tech (free plan) and create a project. Choose the region closest to your Render region (for example Singapore).
2. Open **Connect**, turn **Connection pooling off**, and copy the connection string. The direct connection is needed because the job scheduler uses a Postgres lock.
3. Make sure the string ends with `?sslmode=require`. This is your `DATABASE_URL`.

### Step 3: Prepare the secrets (on your computer)

1. Run this twice, to get two different JWT secrets:
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
2. For admin, run `npm run admin:setup` in `server/` and copy the three lines it prints.

### Step 4: Deploy the API (Render)

1. Sign up at render.com, choose **New → Web Service**, and connect your GitHub repository.
2. Settings:
   - **Language/Runtime:** Docker
   - **Root Directory:** leave empty (the `Dockerfile` is at the repository root)
   - **Region:** the same as Neon
   - **Instance type:** Free
3. **Environment variables:**

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | the Neon string |
   | `CLIENT_ORIGIN` | `https://placeholder.vercel.app` for now (fixed in Step 6) |
   | `TRUST_PROXY_HOPS` | `2` |
   | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | the two secrets from Step 3 |
   | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL` | your free keys and model names (plus the `_2` keys if you have them) |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_JWT_SECRET` | from `npm run admin:setup` |
   | `CONTACT_LINKEDIN_URL`, `CONTACT_EMAIL` | your contact details |
   | `ALLOW_REGISTRATION` | `true` |

4. Under **Advanced**, set **Health Check Path** to `/api/v1/health`.
5. Click **Create Web Service**. The first build takes several minutes. When it is live, note the address, for example `https://beyond-resume-api.onrender.com`.
6. Open `https://beyond-resume-api.onrender.com/api/v1/health` to test it. It should show `"status":"ok"`.

### Step 5: Deploy the website (Vercel)

1. In `client/vercel.json`, replace `YOUR-RENDER-SERVICE` with your Render service name, then commit and push. The line should read:
   `"destination": "https://beyond-resume-api.onrender.com/api/:path*"`
2. Sign up at vercel.com (Hobby, free), choose **Add New → Project**, and import the repository.
3. Settings:
   - **Root Directory:** `client`
   - **Framework Preset:** Vite. The build command (`npm run build`) and output folder (`dist`) are already set in `vercel.json`.
   - No environment variables are needed on Vercel.
4. Click **Deploy**. Note the address, for example `https://beyond-resume.vercel.app`.

### Step 6: Connect the two

1. On Render, open your service → **Environment** and set `CLIENT_ORIGIN` to the exact Vercel address (`https://beyond-resume.vercel.app`, no slash at the end). Save; Render redeploys.
2. If you later add a custom domain on Vercel, update `CLIENT_ORIGIN` to that domain the same way.

### Step 7: Check everything works

1. Open the Vercel address. The landing page loads.
2. Register a new account, save the two recovery codes, and log out.
3. Log in with a wrong password (you should see "Incorrect password"), then with the right one.
4. Try "Forgot password" with your email and one recovery code.
5. Upload a resume, run a JD match, start an interview, and download a PDF.
6. Open Find Jobs. The first job collection runs a minute or two after the server starts.
7. Open `/admin` and sign in with your admin email and password.

### Free-tier notes

- **Render sleeps** after about 15 minutes with no visits. The next visit waits roughly a minute while it wakes.
  - Optional: a free uptime service (for example cron-job.org) can open `https://<your-render-app>.onrender.com/api/v1/config` every 14 minutes to keep it awake.
  - That address does not touch the database, so Neon can still sleep.
  - One always-on free service fits inside Render's 750 free hours per month.
- **Job refresh while asleep.** The 08:00 and 20:00 runs only happen if the server is awake. When it wakes up and the last run is more than 12 hours old, it catches up straight away.
- **Memory.** The free Render instance has 512 MB. PDF creation starts Chromium, which is heavy, so PDFs can be slow. If the service restarts while making a PDF, this is the reason.
- **Long requests.** AI calls usually finish within 30 seconds. They pass through Vercel's forwarding, so test chat streaming and interview creation once after deploying.
- **One instance only.** Rate limits and the AI queue are kept in memory, so do not scale to more than one instance.
- **Secrets.** Keep them only in Render's environment settings, never in the repository.

### Option B: everything on Vercel (website and API)

The repository is ready for this: `vercel.json`, `package.json` and `api/index.js` at the root. Vercel serves the built website and runs the API as one serverless function (`server/src/vercel.ts`), so the browser still talks to one address.

What changes on Vercel (free Hobby plan):

- **Jobs refresh once a day** (Vercel Cron at 08:00 India time, set in `vercel.json`; Hobby allows one run a day). For a second run at 20:00, add a free cron-job.org job (see below).
- **PDFs** use a small serverless Chromium (`@sparticuz/chromium`, same version as Puppeteer). The first PDF after a quiet spell takes a few seconds longer.
- **Uploads** are limited to 4 MB (Vercel's request limit is 4.5 MB).
- **Region:** `vercel.json` runs the server in Singapore (`sin1`), next to the database. Keep the database in the same region: every page makes several database calls, and each one crossing continents adds about 0.2 s.
- **Busy moments:** when every database connection is in use, the server waits up to 50 s for one and the website retries for up to 90 s, so visitors see a longer load instead of an error.
- Rate limits are counted per running instance, so they are looser than on one server. Login lockouts are stored in the database and still hold.
- Vercel Hobby is for personal, non-commercial projects.

Steps:

1. **Database (Neon, free plan):** create a Neon project in **AWS Asia Pacific (Singapore)**, the same region as the server (`sin1` in `vercel.json`). Under **Connect**, copy two addresses (remove `&channel_binding=require` if it is there, keep `?sslmode=require`):
   - `DATABASE_URL` = connection pooling **ON** (the host has `-pooler`). Up to 10,000 visitors share the database through it.
   - `DATABASE_SESSION_URL` = connection pooling **OFF** (direct). Used only for the two short database locks (table setup, job collection).
   Supabase also works: `DATABASE_URL` = its Transaction pooler (port 6543) and `DATABASE_SESSION_URL` = its Session pooler (port 5432), both ending `?sslmode=require&uselibpqcompat=true`. Do not use Supabase's direct address on Vercel: it is IPv6 only.
2. **Secrets:** make three random strings with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` (two JWT secrets and `CRON_SECRET`), and run `npm run admin:setup` in `server/` for the admin lines.
3. **Vercel:** Add New → Project → import the GitHub repository. Leave **Root Directory** as the repository root and **Framework Preset** as *Other*; the build settings come from `vercel.json`.
4. **Environment Variables** (Production): `NODE_ENV=production`, `DATABASE_URL`, `DATABASE_SESSION_URL`, `CLIENT_ORIGIN=https://<your-project>.vercel.app`, `TRUST_PROXY_HOPS=1`, `DB_POOL_MAX=3`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CRON_SECRET`, the Gemini and Groq keys and models, the three `ADMIN_` values, `CONTACT_LINKEDIN_URL`, `CONTACT_EMAIL`, `ALLOW_REGISTRATION=true`.
5. **Deploy.** Then open `https://<your-project>.vercel.app/api/v1/health`; it should show `"status":"ok"`. If the address Vercel gave you differs from `CLIENT_ORIGIN`, fix the variable and redeploy.
6. **First job collection:** in `/admin` → Job collection, press **Run now** once.
7. **Second daily refresh (optional):** on cron-job.org create a job for `https://<your-project>.vercel.app/api/v1/cron/discovery` at 20:00 (Asia/Kolkata), and under Advanced add the header `Authorization: Bearer <your CRON_SECRET>`.

### Load test: 60 users at once

`npm run load:60` (in `server/`) starts 6 server copies that run exactly like Vercel copies, then 60 users sign up at the same moment and each does something different: job search, a technical interview, a 30-question aptitude test, AI chat, a JD match, or browsing their pages. The AI is faked (no quota used); the database is the real one. Every account it makes is a test account and is deleted at the end, and the number of real users must stay the same. It prints how many users finished without any error, response times, and every error seen. Set `LOAD_DATABASE_URL` / `LOAD_SESSION_URL` to test the pooled addresses Vercel uses, and `LOAD_USERS` for another number of users.

### Moving the data to Neon (from Supabase or any Postgres)

Everything (users, resumes, interviews, chats, jobs, credits) is copied in one go; the old database is only read.

1. Create the Neon project (step 1 above) and add its direct address to `server/.env`: `NEON_DIRECT_URL=postgresql://...` (pooling OFF). `DATABASE_URL` still points to the old database.
2. In `server/`, run `npm run move:neon`. It creates the tables on Neon, copies every row in one transaction (a failure changes nothing) and compares the row count of every table. It refuses to run if Neon already has users.
3. Point the app at Neon: in `server/.env` set `DATABASE_URL` to the Neon direct address and remove `NEON_DIRECT_URL`; in Vercel set `DATABASE_URL` (pooled) and `DATABASE_SESSION_URL` (direct) as in step 1, then redeploy.
4. Keep the old database a few days as a backup, then delete it.

If the deploy says the function duration is too long, open the project's Settings → Functions and make sure **Fluid Compute** is on (it allows up to 300 seconds on Hobby).

---

## 17. Known limits

- Job coverage depends on which company boards are registered. Some city and role searches can be empty, and most Indian internships are posted on sites the app links to rather than reads.
- Free AI quotas cap how many people can use AI features at the same moment.
- Password reset uses recovery codes instead of email, because sending email is not free. If a user loses both codes, the owner cannot recover the account for them.
- The Terms of Use and Privacy Policy are a starting draft and should be reviewed by a professional before a public launch.
- In-memory rate limits mean a single server instance.

---

## 18. Author and contact

I am **Zara**, a third-year student and an aspiring software developer. I built Beyond Resume to make job preparation simpler for students like me.

Suggestions and constructive criticism are always welcome: use the **Contact me** box in the app to reach me on LinkedIn or by email.
