# SkillSaga

> **Any skill. Your world. Your language.**

## What is SkillSaga?

Generic tutorials bore learners, ignore their language, and assume ideal conditions. SkillSaga lets any learner describe what they want to learn in plain text—along with their time, level, equipment, or allergies—pick a story genre (`cartoon`, `web_series`, or plain `study`) and a language (`en` or `te`), and receive an editable, realistic learning plan. Every topic is taught by an original character tutor via Google Gemini, with cached story-style lessons and per-topic or course-wide style overrides. Practice adapts difficulty from easy to hard based on mastery, grades honestly on the server (never sending answer keys before submission), and updates mastery using a weighted blend. When a learner struggles with consecutive weak topics or misses planned days, adaptive re-planning inserts focused remedial topics and reports an honest feasibility note. Built-in safety rules enforce allergy guards, step-preceding hazard warnings, equipment awareness, safe refusals, and strict originality.

## Tech Stack

- **Frontend (`/client`)**: React 19, Vite, React Router 7, Tailwind CSS v4 (`@tailwindcss/vite`), Axios, Recharts
- **Backend (`/server`)**: Node.js, Express (ES modules), JWT (`jsonwebtoken`), `bcrypt`, Zod, Helmet, CORS, `express-rate-limit`
- **Database**: PostgreSQL hosted on Supabase, accessed exclusively from Express via `pg` (no Supabase Auth, client SDK, or edge functions)
- **AI**: Google Gemini via `@google/genai`, called exclusively from the backend

## Architecture Overview

```text
React + Vite (/client)
  │  Axios + JWT Bearer token
  ▼
Express API (/server)
  ├── Zod validation & requireAuth middleware
  ├── Ownership isolation (every course query joins courses.user_id)
  ├── Adaptive engine (services/adaptive.js)
  ├── Gemini service (services/gemini.js: timeout, 1 retry, concurrency limit 3)
  └── pg Pool (SSL enabled for Supabase)
        ▼
Supabase PostgreSQL (7 tables: users, courses, chapters, topics, lessons, attempts, topic_progress)
```

## Local Setup

### Prerequisites
- Node.js 20+ and npm
- A Supabase PostgreSQL project (connection string)
- A Google Gemini API key

### Step by step

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd "Skill saga"
   ```

2. **Install dependencies**
   ```bash
   cd server && npm install
   cd ../client && npm install
   ```

3. **Configure environment files**
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
   Fill in real values in `server/.env`. Never commit `.env` files.

4. **Run the database migration (safe to run twice)**
   ```bash
   cd server && npm run migrate
   ```

5. **Seed a demo learner**
   ```bash
   cd server && npm run seed
   ```
   Creates `demo@skillsaga.app` (password defaults to `SkillSaga123`, or `DEMO_PASSWORD` env var).

6. **Verify Gemini connectivity**
   ```bash
   cd server && npm run test:ai
   ```

7. **Run unit tests**
   ```bash
   cd server && npm test
   ```

8. **Start both apps in separate terminals**
   ```bash
   # Terminal 1
   cd server && npm run dev

   # Terminal 2
   cd client && npm run dev
   ```
   Open `http://localhost:5173`. The landing page verifies `GET /api/health` and displays **Server connected**.

9. **Run the end-to-end smoke test**
   ```bash
   cd server && npm run smoke
   ```
   Optionally set `SMOKE_BASE_URL=https://your-server.onrender.com/api`.

## Environment Variables

### Server (`server/.env`)

| Variable | Purpose |
| --- | --- |
| `PORT` | Port the Express server listens on (default `4000`, binds `0.0.0.0`) |
| `NODE_ENV` | `development`, `production`, or `test` |
| `DATABASE_URL` | PostgreSQL connection string from Supabase |
| `JWT_SECRET` | Secret key used to sign/verify JWT tokens (min 16 chars) |
| `JWT_EXPIRES_IN` | Token expiry duration (default `7d`) |
| `GEMINI_API_KEY` | Google Gemini API key (backend only) |
| `GEMINI_MODEL` | Gemini model name (e.g. `gemini-3.5-flash-lite`) |
| `CLIENT_ORIGIN` | Allowed frontend origin(s) for CORS (e.g. your Vercel URL) |

### Client (`client/.env`)

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Base URL of the Express API (e.g. `http://localhost:4000/api`) |

## API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Checks API + database (`SELECT 1`) |
| `POST` | `/api/auth/register` | No | Register a new learner (rate-limited) |
| `POST` | `/api/auth/login` | No | Log in and receive JWT (rate-limited) |
| `GET` | `/api/auth/me` | Yes | Return current learner profile |
| `PATCH` | `/api/auth/preferences` | Yes | Update default `genre` and/or `language` |
| `POST` | `/api/courses/analyze` | Yes | Extract learner profile, safety check, max 3 missing questions |
| `POST` | `/api/courses` | Yes | Generate & save draft course plan (allergy guard + feasibility) |
| `GET` | `/api/courses` | Yes | List the logged-in user's courses with progress summary |
| `GET` | `/api/courses/:id` | Yes | Get full course with chapters, topics, and progress |
| `PUT` | `/api/courses/:id/plan` | Yes | Rename, reorder, add, or delete chapters and topics |
| `POST` | `/api/courses/:id/approve` | Yes | Activate course and set `start_date` / `deadline_date` |
| `POST` | `/api/courses/:id/replan` | Yes | Add up to 2 remedial topics + updated feasibility note |
| `GET` | `/api/courses/:id/progress` | Yes | Progress stats, weak topics, score history, on-track flag |
| `POST` | `/api/topics/:id/lesson` | Yes | Generate or return cached story-style lesson |
| `POST` | `/api/topics/:id/practice` | Yes | Generate quiz or checklist practice (answers stripped) |
| `POST` | `/api/attempts/:id/submit` | Yes | Grade attempt on server, update mastery & replan suggestion |

## Deployment

### Database (Supabase)
1. Create a Supabase project and copy the PostgreSQL connection string (**Pooler / Transaction or Session mode** for Render).
2. Run `npm run migrate` once from `server/` with `DATABASE_URL` set to create all 7 tables and indexes.

### Backend (Render)
1. Create a new **Web Service** pointing to the `server` root directory.
2. Build command: `npm install`
3. Start command: `npm start`
4. Set all server env vars from the table above (`CLIENT_ORIGIN` = your deployed Vercel URL, `NODE_ENV=production`).
5. The server reads `PORT`, listens on `0.0.0.0`, and enables SSL for non-local PostgreSQL connections.

### Frontend (Vercel)
1. Import the repo and set **Root Directory** to `client`.
2. Build command: `npm run build` · Output directory: `dist`
3. Set `VITE_API_URL` to `https://<your-render-service>.onrender.com/api`.
4. `client/vercel.json` handles SPA rewrites so React Router routes work on browser refresh.

## Known Limitations

- No photo, audio, or video verification for hands-on checklist tasks (self-reported ticks + quick check questions).
- Two story genres (`cartoon`, `web_series`) plus neutral `study` mode.
- English (`en`) and Telugu (`te`) only; Telugu UI strings are marked with `TODO` comments for native-speaker review.
- Render's free tier may spin down after inactivity and take about a minute to wake up on the first request.
- Uses Gemini free/paid API limits; concurrent AI requests are capped at 3 inside a single server instance.
