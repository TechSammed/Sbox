# Sbox

AI-assisted Indian startup discovery and personalized cold-email outreach workspace.

---

## 1. Project Overview

**Sbox** helps job seekers discover relevant Indian startups, see why their background fits each company, generate personalized founder outreach emails in parallel, review or edit drafts, and send test emails with attachments while tracking outreach activity.

- **One-line summary:** Match your resume against a curated Indian startup dataset, draft tailored founder emails with Groq, and track outreach from one workspace.
- **Who it is for:** Students, engineers, and analysts applying directly to startup founders and hiring leads across India's startup ecosystem.

---

## 2. Problem Statement

Cold outreach to startup founders often fails for two reasons:

1. **Low signal-to-noise discovery:** Candidates spend hours manually sorting through startup lists without an objective view of which companies match their actual skills and experience.
2. **Generic templated emails:** Copy-pasting the same message to dozens of founders ignores each startup's sector, stage, and product focus, leading to low response rates.

Sbox addresses both by pairing explainable keyword matching over curated startup data with grounded, draft-by-draft LLM personalization and a human-in-the-loop review workflow.

---

## 3. Solution

Sbox connects five workflow stages end to end:

1. **Profile Intake:** Enter your background manually or upload a PDF resume; Sbox extracts text (`pypdf`) and populates structured profile fields (`Groq`).
2. **Startup Matching:** Rank 35 curated Indian startups via TF-IDF and cosine similarity (`scikit-learn`), returning a score and overlapping-keyword match reason for each startup.
3. **Batch & Single Email Drafting:** Select matched startups in Discover and generate concise (<125-word) personalized cold emails concurrently via Groq (`openai/gpt-oss-120b`).
4. **Review, Edit & Attach:** Inspect drafts individually (`Edit` / `Preview`, word count, subject chips), attach transient PDF/DOCX files in browser memory, or send the batch together.
5. **Safe Test Delivery & Tracking:** Send drafts via Gmail SMTP (`STARTTLS`) strictly to the configured `SENDER_EMAIL` test inbox with `Reply-To` set to the candidate's email, logging status and timestamps in SQLite while updating local workspace boards and analytics.

---

## 4. Key Features

- **PDF Resume Extraction:** Drag-and-drop PDF parsing (`pypdf` + Groq JSON extraction) auto-fills name, summary, education, past companies, skills, and interests for review.
- **Explainable TF-IDF Matching:** Scores candidates against each startup's sector and relevance summary using unigrams and bigrams (`ngram_range=(1, 2)`), showing matched terms instead of an opaque score.
- **Interactive Discover Workspace:** Table and grid views, sector/stage filters, saved shortlist, side-by-side startup comparison (up to 3 companies), detail pages, and LinkedIn People search fallbacks.
- **Parallel & Single Email Studio:** Concurrently drafts multiple selected startups (`ThreadPoolExecutor`, up to 5 workers), supports per-draft editing/regeneration/saving, and displays a mandatory Test Mode safety notice.
- **Transient Document Tray (`/documents`):** Stages `.pdf` and `.docx` files strictly in browser memory (up to 5 MB per file, 10 MB total) for attachment during email sending or secondary resume extraction.
- **Analytics & Workspace Tools:** Live outreach funnel and sector charts (`Recharts`), SQLite sent log (`GET /outreach`), plus browser-persisted Application Kanban (`/applications`) and Calendar (`/calendar`) views.
- **Linear Workflow Guardrails:** Sidebar routes beyond Overview (`/`) and Profile (`/profile`) stay locked until required profile fields (`name`, `contact`, `email`) are validated and saved.

---

## 5. Tech Stack

| Layer | Technology Actually Used |
|---|---|
| **Frontend** | React 19, TypeScript, TanStack Start, TanStack Router, TanStack Query, Tailwind CSS v4, Radix UI / shadcn components, Recharts, Lucide icons, Vite 8 |
| **Backend** | Python 3.11, FastAPI `0.165.2`, Uvicorn `0.55.0`, Pydantic, `pypdf`, `scikit-learn` (TF-IDF + cosine similarity) |
| **Database** | SQLite (`backend/cold_email.db`) with `startups` and `outreach` tables; browser `localStorage` for workspace Kanban, calendar, and full profile fields |
| **APIs / AI Services** | Groq Chat Completions API (`openai/gpt-oss-120b`), Gmail SMTP (`smtp.gmail.com:587` over `STARTTLS`) |
| **Authentication** | No user login/accounts; backend email sending uses a Gmail App Password (`SENDER_EMAIL` + `SENDER_EMAIL_PASSWORD`) with candidate email in `Reply-To` |
| **Deployment** | Local development servers (`http://127.0.0.1:8000` and `http://localhost:8080`); frontend builds via Nitro targeting Cloudflare Workers (`wrangler.json`) |
| **Other Tools** | `dnspython` + `smtplib` (standalone offline CLI `backend/email_finder.py` for MX/SMTP pattern checks), `python-dotenv`, `python-multipart`, Vitest |

---

## 6. System Architecture

The frontend talks directly to the FastAPI backend over CORS-enabled REST endpoints (`VITE_API_BASE_URL`). Backend startup automatically initializes SQLite tables and seeds `startups.csv` if the `startups` table is empty. Persistent database records (`startups`, `outreach`) live in `backend/cold_email.db`, ephemeral matching/profile session context lives in backend RAM, and UI workspace state (`apps`, `events`, full `profile`) stays in browser `localStorage`.

```mermaid
flowchart LR
    User["User Browser<br/>(React / TanStack :8080)"]
    LocalState["Browser Storage<br/>localStorage + Tab RAM (Files)"]
    API["FastAPI Backend<br/>backend/main.py (:8000)"]
    Matcher["TF-IDF Matcher<br/>backend/matcher.py"]
    LLM["Groq API<br/>openai/gpt-oss-120b"]
    SMTP["Gmail SMTP<br/>smtp.gmail.com:587"]
    DB[("SQLite<br/>backend/cold_email.db<br/>(startups, outreach)")]

    User <--> LocalState
    User -- "REST + FormData (CORS)" --> API
    API --> Matcher
    Matcher <--> DB
    API <--> DB
    API -- "Resume JSON & Drafts" --> LLM
    API -- "Test-mode Email + Reply-To" --> SMTP
```

---

## 7. Project Structure

```text
S_Box/
├── .env                          # Backend secrets (GROQ_API_KEY, Gmail SMTP credentials)
├── .gitignore
├── requirements.txt              # Python backend dependencies
├── backend/
│   ├── main.py                   # FastAPI app, REST endpoints, PDF upload validation, SMTP send
│   ├── database.py               # SQLite connection, foreign-key pragma, table creation
│   ├── models.py                 # SQLite DDL for startups and outreach tables
│   ├── load_data.py              # Idempotent CSV -> SQLite loader for startups.csv
│   ├── matcher.py                # TF-IDF (1-2 grams) + cosine similarity ranking & reasons
│   ├── email_gen.py              # Groq client, email prompt builder, resume JSON extractor
│   ├── email_finder.py           # Offline CLI tool for MX lookup + SMTP RCPT TO probing
│   ├── cold_email.db             # Local SQLite database (auto-created on startup)
│   └── data/
│       └── startups.csv          # Curated dataset of 35 Indian startups
└── frontend/
    ├── .env                      # Frontend VITE_API_BASE_URL configuration
    ├── package.json              # React, TanStack, Tailwind, Recharts, Vitest scripts
    ├── vite.config.ts            # @lovable.dev/vite-tanstack-config + Nitro Cloudflare setup
    └── src/
        ├── styles.css            # Tailwind v4 + OKLCH design tokens
        ├── components/
        │   ├── sbox/             # AppShell sidebar/header gating, TagInput, shared UI widgets
        │   └── ui/               # Radix / shadcn UI primitives
        ├── lib/
        │   ├── api.ts            # Fetch client, payload normalizers, LinkedIn URL resolver
        │   ├── store.ts          # localStorage-backed workspace state & validation
        │   ├── matching.ts       # Flattens Profile fields into matching text payload
        │   ├── resume.ts         # PDF resume upload wrapper
        │   ├── documents.ts      # In-memory staged File[] attachment store
        │   └── attachments.ts    # PDF/DOCX size & extension validation helpers
        ├── routes/
        │   ├── index.tsx         # Landing page (sticky header, interactive preview, FAQ)
        │   ├── profile.tsx       # Profile intake & 4-step PDF resume extraction
        │   ├── discover.tsx      # Ranked startup explorer, filters, comparison, selection
        │   ├── outreach.tsx      # Parallel & single draft studio, editor, attachment & send
        │   ├── applications.tsx  # Client-side Kanban application pipeline
        │   ├── calendar.tsx      # Client-side interview & follow-up scheduler
        │   ├── documents.tsx     # In-memory PDF/DOCX tray + extract-to-profile action
        │   ├── analytics.tsx     # Funnel charts, sector fit averages, sent delivery log
        │   └── startup/$startupId.tsx  # Single startup workspace view
        └── test/                 # Vitest unit/routing tests
```

---

## 8. How It Works

1. **Complete Profile (`/profile`):** Fill in required details (`name`, valid phone `contact`, `email`) and optional skills/experience, or upload a PDF resume for Groq extraction. Saving triggers `POST /profile` and unlocks workspace navigation.
2. **Match Startups (`/discover`):** Clicking **Find matches** calls `POST /matches`, running TF-IDF cosine similarity against all 35 startups in SQLite and inserting `'draft'` rows into `outreach`.
3. **Select Targets:** Filter by sector or stage, compare startups side by side, check desired targets, and click **Proceed with selected**.
4. **Generate & Review (`/outreach`):** `POST /email/generate-batch` generates tailored drafts concurrently via Groq. You can step through drafts individually (`PUT /email/{outreach_id}` to save edits) or click **Send all now**.
5. **Attach & Test-Send:** Stage PDF/DOCX files in browser memory, confirm test delivery (`POST /outreach/{outreach_id}/send`), and check **Analytics (`/analytics`)** for live funnel metrics and delivery logs.

```mermaid
sequenceDiagram
    actor User
    participant UI as Frontend (:8080)
    participant API as FastAPI (:8000)
    participant Groq as Groq API
    participant DB as SQLite
    participant SMTP as Gmail SMTP

    User->>UI: Upload PDF resume / save profile
    UI->>API: POST /profile/extract & POST /profile
    API->>Groq: Extract 6 JSON profile fields
    Groq-->>API: Structured profile JSON
    API-->>UI: Validated profile + unlocked routes

    User->>UI: Click "Find matches"
    UI->>API: POST /matches (profile_text)
    API->>DB: Read startups & insert draft outreach rows
    API-->>UI: Ranked startups + TF-IDF match reasons

    User->>UI: Select startups & proceed
    UI->>API: POST /email/generate-batch
    API->>Groq: Parallel chat completions (max 5 workers)
    API->>DB: Save draft_text per outreach_id
    API-->>UI: Generated drafts for review or send-all

    User->>UI: Confirm test send (+ PDF/DOCX files)
    UI->>API: POST /outreach/{id}/send
    API->>SMTP: Send [TEST] email to SENDER_EMAIL (Reply-To: user email)
    API->>DB: Set status='sent' and sent_at timestamp
    API-->>UI: Delivery confirmation
```

---

## 9. Installation & Setup

### Prerequisites

- **Python:** 3.10+ (tested on Python `3.11.18`)
- **Node.js & npm:** Node 20+ and npm 10+ (tested on Node `v20.19.6`, npm `10.8.2`)
- **Groq API Key:** Free-tier or paid key from the Groq Console
- **Gmail Account with App Password:** Required for SMTP test sending over port `587`

### Clone the Repository

```bash
git clone https://github.com/TechSammed/Sbox.git
cd Sbox
```

### Install Dependencies

**Backend (from repository root):**

```bash
conda create -n sboxEnv python=3.11
conda activate sboxEnv
pip install -r requirements.txt
```

**Frontend:**

```bash
cd frontend
npm install
```

### Environment Variables

Create a root `.env` file inside the repository root (`Sbox/.env`):

```env
GROQ_API_KEY=your_groq_api_key
SENDER_EMAIL=your_gmail_address@gmail.com
SENDER_EMAIL_PASSWORD=your_16_char_gmail_app_password
# Optional overrides:
# GROQ_MODEL=openai/gpt-oss-120b
# SMTP_HOST=smtp.gmail.com
# SMTP_PORT=587
```

Create or verify `frontend/.env`:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

### Run the Project

Start the backend server (from `backend/`):

```bash
cd backend
uvicorn main:app --reload
```

*(Optional manual database seed before first launch: `python load_data.py`. FastAPI's startup lifespan also seeds `data/startups.csv` automatically whenever the `startups` table is empty.)*

In a second terminal, start the frontend dev server (from `frontend/`):

```bash
cd frontend
npm run dev
```

- **Frontend URL:** `http://localhost:8080`
- **Backend API & Docs:** `http://127.0.0.1:8000` (`http://127.0.0.1:8000/docs`)



## 10. API Overview

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | Health check returning `{"status": "ok"}` |
| `POST` | `/profile/extract` | Parse uploaded PDF (`<= 5 MB`) with `pypdf` and extract structured profile JSON via Groq |
| `POST` | `/profile` | Validate required `name`, phone `contact`, and `email`; store in backend session memory |
| `POST` | `/matches` | Rank startups via TF-IDF cosine similarity and insert `'draft'` rows in `outreach` |
| `GET` | `/startup/{startup_id}` | Fetch full details for a single startup and founder from SQLite |
| `POST` | `/email/generate` | Generate a personalized email draft via Groq for one `outreach_id` |
| `POST` | `/email/generate-batch` | Generate drafts concurrently (`ThreadPoolExecutor`, max 5 workers) for multiple `outreach_ids` |
| `PUT` | `/email/{outreach_id}` | Save edited `draft_text` back to SQLite |
| `POST` | `/outreach/{outreach_id}/send` | Send `[TEST]` email + optional PDF/DOCX attachments to `SENDER_EMAIL` with `Reply-To`, updating status to `'sent'` |
| `GET` | `/outreach` | List all outreach entries joined with startup and founder details |

---

## 11. Deployment

The project is currently configured for **local development** only (`uvicorn main:app` + `vite dev`).

- **Frontend production build:** Running `npm run build` in `frontend/` compiles a client and SSR bundle using Nitro (`3.0.260603-beta`) preconfigured with `preset: "cloudflare-module"` (generating `.output/server/wrangler.json` for Cloudflare Workers deployment via `npx nitro deploy --prebuilt`).
- **Production deployment requirements:** To host remotely, deploy the FastAPI backend on a Python ASGI host (e.g., Render, Railway, or a VM with persistent storage for SQLite or a Postgres database) and point `VITE_API_BASE_URL` in the deployed frontend to that backend URL.

---

## 12. Limitations

- **Test-mode self-send only:** By design, `_send_self_email()` sends exclusively to `SENDER_EMAIL` with a `[TESTING-ONLY]` banner; startup founders are never contacted directly.
- **Unverified dataset contacts:** All 35 rows in `data/startups.csv` currently have `email_verified = 'no'` (public-source guesses) and `founder_linkedin = "Not confirmed - search manually"` (the UI falls back to LinkedIn People search links).
- **Offline email verifier only:** `backend/email_finder.py` (DNS MX + SMTP port-25 probing) is a standalone CLI script not wired into the FastAPI app or yet run across the dataset; outbound port 25 is also commonly blocked by residential ISPs and cloud hosts.
- **Single-user ephemeral backend session:** `_session_profile` and `_session_context` live in backend Python dictionaries (wiped on server restart), while Kanban boards, calendar events, and full profile fields live only in browser `localStorage`.
- **Duplicate `outreach` rows on re-matching:** Each `POST /matches` call inserts 35 new rows into `outreach` rather than updating or replacing earlier match runs.
- **Batch error handling:** `generate_email_batch` (`asyncio.gather`) and frontend `sendAll` (`Promise.all`) fail fast on single errors rather than returning per-item partial success results.
- **PDF-only resume extraction:** `/profile/extract` does not accept `.docx` files or perform OCR on scanned image-only PDFs.

---

## 13. Future Improvements

- Wire `email_finder.py` (or a hybrid MX filter + paid verification API) into startup ingestion to populate verified founder emails.
- Add multi-user persistence in SQLite or PostgreSQL for candidate profiles, application Kanban stages, and calendar events, and deduplicate `outreach` rows when re-running matches.
- Replace Gmail `SENDER_EMAIL` + `Reply-To` self-send with OAuth2 send-as-user (Gmail / Microsoft Graph API) when moving out of test mode.
- Return per-item partial outcomes (`return_exceptions=True` / `Promise.allSettled`) in batch draft generation and batch sending.
- Upgrade TF-IDF ranking to sentence-transformer embeddings as the curated startup dataset grows beyond tens of companies.
- Remove unused template leftovers (`pandas` in `requirements.txt`; unused Supabase/Drizzle client files in `frontend/`).

---

## 14. License

No license has been specified for this repository (there is currently no `LICENSE` file in the project root).
