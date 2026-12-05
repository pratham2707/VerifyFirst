# VerifyFirst — AI Scam Shield

**Pause before you pay, click, or share an OTP.**

VerifyFirst is an AI-powered anti-scam triage web app built for **PromptWars x Quad Bengaluru (*Fraud Shield: Fighting AI-Powered Scams*)**. It helps everyday people—especially elderly parents, students, job seekers, and first-time smartphone users—spot impersonation and panic traps in seconds before any money or data is lost.

---

## Why VerifyFirst?

Modern scams in India unfold in two fast stages before money moves:

1. **The Approach:** A stranger reaches out via call, SMS, WhatsApp, email, or a fake website pretending to be Police/CBI, your Bank, Customs/FedEx, an HR recruiter, or a family member.
2. **The Hook:** They create urgency and fear—threatening *"Digital Arrest"*, demanding secrecy, imposing fake 2-hour deadlines, or pushing you to click a disguised link, install AnyDesk/TeamViewer, or send a UPI payment.

When someone is scared and rushed, technical jargon doesn't help. VerifyFirst gives a **calm, plain-English verdict**, explains **what to do right now**, and lets users **listen to the guidance aloud**.

---

## Key Features

- **Multimodal Scam Triage (`Check Message`):**
  - **Paste Text / Links:** Checks suspicious SMS, WhatsApp forwards, emails, job offers, or call notes.
  - **Upload Screenshot:** Inspects WhatsApp chats, fake police/court notices, and UPI payment requests (auto-compressed client-side for fast uploads).
  - **Voice & Audio Check:** Record what a caller is saying live (with automatic browser speech-to-text when supported) or upload an audio clip.
  - **One-Click India Scam Scenarios:** Test immediately with realistic examples (*Digital Arrest / CBI*, *Bank KYC Block*, *Customs Parcel Hold*, *Part-Time Job Task*, *Cloned Relative Voice*, and a *Safe Bank Alert*).
- **Calm, Actionable Verdict Card:**
  - High-contrast status (`Likely Scam`, `Suspicious`, or `Safe`) with explicit icons and labels.
  - **Read Aloud** button (`Web Speech API`) for accessibility and stressed readers.
  - **3-Step Immediate Action Plan**, exact **Red Flags Spotted**, **Two-Stage Cycle Breakdown**, and a **Copyable Safe Reply / Hang-Up Script**.
  - Extracted phishing links, phone numbers, and UPI handles rendered strictly as **non-clickable text** so nobody taps a malicious link by accident.
- **On a Call? (`10-Second Panic Guide`):** Interactive 4-question rapid checklist for users currently trapped on a stressful phone or video call, giving an immediate **"Hang Up"** script and next steps.
- **Recent Checks (`History`):** Searchable, filterable check history synced between server storage and browser storage.
- **Official Helplines (`Report 1930`):** Quick access to India's National Cybercrime Helpline (**1930**), **cybercrime.gov.in**, and **Sanchar Saathi (Chakshu)**.

---

## How It Works

```text
User Input (Text / Screenshot / Audio)
        │
        ▼
Client Pre-Processing (Screenshot compression if >900 KB)
        │
        ▼
Backend API (/api/analyze)
  ├── 1. Deterministic Pre-Scan (extracts URLs, shorteners, UPI IDs, phones, urgency triggers)
  ├── 2. SHA-256 In-Memory Cache (instant repeat lookups)
  └── 3. Gemini AI (gemini-4-hydrogen) Multimodal Structured Triage
        │
        ▼
Plain-English Verdict + 3 Action Steps + Safe Reply + Read Aloud
```

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend (Dual-Ready):**
  - **Express (`server.ts`)** for local full-stack development and container hosting
  - **Vercel Serverless Functions (`/api/*.ts`)** for zero-config Vercel deployment
- **AI Engine:** Google `@google/genai` SDK (`gemini-4-hydrogen` with structured JSON schema)

---

## Running Locally

### Prerequisites
- Node.js `>= 20` (tested on Node `22`)
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/)

### Setup Steps

1. **Clone the repository**
   ```bash
   git clone https://github.com/pratham2707/VerifyFirst.git
   cd VerifyFirst
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   Create a `.env` file in the project root (see `.env.example`):
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   ```

4. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build & Type Check

```bash
npm run lint    # Runs tsc --noEmit
npm run build   # Builds frontend into dist/
npm start       # Serves API + dist/ via Node.js on port 3000
```

---

## Deploying to Vercel

This repository is pre-configured with `vercel.json` and `/api/*.ts` serverless routes:

1. Push your code to GitHub.
2. Open [vercel.com/new](https://vercel.com/new) and import your repository.
3. Keep the default **Vite** preset (`npm run build` → `dist`).
4. In **Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` = your Gemini API key
5. Click **Deploy**.

---

## API Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Health status and whether `GEMINI_API_KEY` is configured |
| `/api/analyze` | `POST` | Analyzes `{ mode, text, imageBase64, audioBase64 }` and returns a structured scam verdict |
| `/api/history` | `GET` | Lists recent scam checks (up to 50) |
| `/api/history` | `DELETE` | Clears saved check history |
| `/api/history/:id` | `DELETE` | Deletes a single check record |

---

## Security & Privacy Practices

- `GEMINI_API_KEY` is used exclusively on the server/serverless backend and is never exposed to browser bundles.
- All uploads undergo strict MIME-type and payload-size validation, plus per-IP sliding-window rate limiting.
- Detected URLs and UPI handles in scam messages are displayed as plain non-clickable text.
- Users are explicitly reminded never to enter real bank PINs or OTPs.
