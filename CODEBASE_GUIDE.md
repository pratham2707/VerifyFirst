# VerifyFirst — A-to-Z Codebase Guide for Junior Engineers

Welcome! You already know how VerifyFirst works as a **user**: you paste a suspicious message (or upload a screenshot or voice clip), click **Check for Scam**, and get a calm verdict in plain English.

This guide pulls back the curtain and shows you **how the entire app works under the hood**, in the exact order you should read the files—from start to finish.

---

## 1. The Big Picture (Before Opening Any Code)

Think of VerifyFirst like a restaurant with **three parts**:

1. **The Dining Area (`src/`) — The Frontend (React)**
   This is everything the user sees and clicks in the browser. It never talks to Gemini AI directly (because that would leak your secret `GEMINI_API_KEY` to anyone inspecting the browser). Instead, it sends requests to `/api/...`.
2. **The Kitchen (`server/`) — The Backend Brain**
   This is where the real detective work happens: checking inputs for safety, spotting suspicious links and UPI IDs with fast rules, calling Google's Gemini AI, and saving check history.
3. **The Waiters (`server.ts` and `api/`) — Two Ways to Serve the Kitchen**
   - When you run the app **locally** (`npm run dev`), **`server.ts`** (an Express server) takes orders from the frontend and passes them to `server/`.
   - When you deploy to **Vercel**, Vercel doesn't keep one big server running 24/7. Instead, it wakes up tiny on-demand functions inside **`api/`**, and those functions call the **exact same `server/` brain**.

> **Smart design takeaway:** Both `server.ts` and `api/` share the exact same files in `server/`. You only write the scam-checking logic once!

---

## 2. Project Folder Map (At a Glance)

```text
VerifyFirst/
├── package.json              ← Project recipe: dependencies & commands (dev, build, start)
├── index.html                ← The single HTML page that loads Google Fonts & starts React
├── vercel.json               ← Tells Vercel how to build the frontend and route /api/*
│
├── src/                      ← FRONTEND (Runs in the user's browser)
│   ├── main.tsx              ← Boot button: mounts React into index.html
│   ├── index.css             ← Tailwind CSS styling setup
│   ├── types.ts              ← Shared TypeScript "blueprints" (what a Verdict looks like)
│   ├── App.tsx               ← Top bar, navigation tabs, history sync, and page layout
│   ├── data/
│   │   └── presets.ts        ← The 6 one-click example scam scenarios
│   └── components/
│       ├── ScamChecker.tsx   ← Main screen: text/screenshot/audio inputs + Verdict card
│       ├── CallPanicGuide.tsx← "On a Call" 4-question rapid checklist
│       ├── RecentChecks.tsx  ← History list with search & filters
│       └── HelplinesModal.tsx← Pop-up window with 1930 & cybercrime.gov.in info
│
├── server/                   ← SHARED BACKEND BRAIN (Runs on server, never in browser)
│   ├── scamAnalyzer.ts       ← Pre-scan rules, cache, & Gemini AI structured analysis
│   └── historyStore.ts       ← Saves & loads recent checks as a JSON file
│
├── server.ts                 ← Local / full-stack Express server (port 3000)
└── api/                      ← Vercel serverless endpoints (production on Vercel)
    ├── _lib/http.ts          ← Shared helpers for reading JSON & rate limiting
    ├── health.ts             ← GET /api/health
    ├── analyze.ts            ← POST /api/analyze
    ├── history.ts            ← GET & DELETE /api/history
    └── history/[id].ts       ← DELETE /api/history/:id
```

---

## 3. Your Step-by-Step Reading Roadmap (Start → Finish)

If you want to understand the entire codebase without getting lost, read the files in this exact **5-stage order**.

### Stage 1: The Starting Gate (How the App Boots)
1. **`package.json`** — Look at `"scripts"` (`dev`, `build`, `start`, `lint`) and `"dependencies"` (`react`, `express`, `@google/genai`, `lucide-react`, `tailwindcss`). This tells you what tools power the project.
2. **`index.html`** — Notice there is only `<div id="root"></div>` and `<script src="/src/main.tsx">`. Everything you see on screen gets injected inside that one `div`.
3. **`src/main.tsx`** — The tiny 5-line spark plug that mounts `<App />` into `#root`.
4. **`src/types.ts`** — Read this early! It defines `ScamAnalysisResult` and `AnalyzeRequestPayload`. Think of these as the **contract** between the frontend and backend—both sides agree on the exact shape of every verdict.

---

### Stage 2: The Frontend Shell & Screens (What the User Sees)
5. **`src/App.tsx`** — The traffic controller of the UI:
   - Holds `activeTab` (`'checker'`, `'call-guide'`, or `'history'`).
   - Holds `activeResult` (the verdict currently shown on the right side).
   - Holds `history` (synced between `/api/history` on the server and `localStorage` in the browser so checks don't vanish on serverless cold starts).
   - Renders the top navigation bar, whichever tab is active, the footer, and `<HelplinesModal />`.
6. **`src/data/presets.ts`** — Just an array of 6 realistic Indian scam messages (plus 1 safe bank SMS) used for the one-click example buttons.
7. **`src/components/ScamChecker.tsx`** — The star of the frontend. Read it in two halves:
   - **Top half (State & Helpers):** Tracks the chosen mode (`text`, `image`, or `audio`), handles screenshot compression (`prepareImageForUpload` shrinks large phone screenshots so uploads stay fast and under Vercel's size limit), records microphone audio (`MediaRecorder` + optional browser speech-to-text), and sends `POST /api/analyze` inside `runAnalysis()`.
   - **Bottom half (JSX UI):** Left column renders the input box + presets; right column renders either the 3-step guide (empty state), loading skeleton, or `<VerdictCard />` (verdict banner, **Read Aloud** button, 3 action steps, red flags, safe non-clickable links, and copyable reply script).
8. **`src/components/CallPanicGuide.tsx`** — Pure frontend state! Stores Yes/No answers for 4 quick questions; as soon as any answer is `"Yes"`, it immediately shows the red **"Hang up immediately"** alert.
9. **`src/components/RecentChecks.tsx`** & **`src/components/HelplinesModal.tsx`** — Clean display components for filtering/searching saved checks and showing emergency helpline info.

---

### Stage 3: The Local Server vs. Vercel Waiters (The Bridge)
10. **`server.ts`** — Open this to see how local development works:
    - Creates an Express app on port `3000`.
    - Sets up routes (`/api/health`, `/api/analyze`, `/api/history`, `/api/history/:id`).
    - Attaches Vite in development mode (so one server serves both the React UI and the API!) or serves the built `dist/` folder in production.
11. **`api/` folder** (`api/_lib/http.ts`, `api/health.ts`, `api/analyze.ts`, `api/history.ts`, `api/history/[id].ts`) — Look at `api/analyze.ts`. It's only ~40 lines! On Vercel, each file in `api/` automatically becomes its own web endpoint. All it does is validate the HTTP method, parse the JSON body, check the rate limit, and call `analyzeScam()` from `server/scamAnalyzer.ts`.

---

### Stage 4: The Brain (Where the Real Magic Happens)
12. **`server/scamAnalyzer.ts`** — This is the smartest file in the whole repository. Follow it top-to-bottom:
    1. **`validateAndSanitizeInput()`** — Rejects empty text, unsupported file types, or oversized uploads before wasting any AI call.
    2. **`buildCacheKey()` & `analysisCache`** — Creates a SHA-256 fingerprint of the input. If the exact same message/image was checked in the last 30 minutes, it returns the cached answer instantly (`cached: true`).
    3. **`extractDeterministicSignals()`** — Runs fast regular expressions (<2 ms, no AI needed) to pull out URLs, suspicious shorteners (`bit.ly`, etc.), UPI IDs (`name@ybl`), Indian phone numbers, and trigger phrases (`digital arrest`, `kyc expired`, `anydesk`).
    4. **`SYSTEM_INSTRUCTION` & `RESPONSE_SCHEMA`** — Tells Gemini (`gemini-4-hydrogen`) *who* it is (a calm anti-scam advisor for non-technical users) and forces Gemini to reply in **strict JSON** matching `ScamAnalysisResult`—never messy unpredictable paragraphs.
    5. **`callGeminiWithRetry()`** — Sends the text, image, or audio bytes + pre-scan clues to Gemini and automatically retries briefly if the network hiccups.
13. **`server/historyStore.ts`** — Reads and writes the latest 50 checks to a JSON file using atomic writes (writes a temporary file first, then renames it so a crash never corrupts the file). Falls back to the OS temp folder (`/tmp`) when running on read-only serverless hosts like Vercel.

---

### Stage 5: Deployment Wiring (The Finish Line)
14. **`vercel.json`** — The final file to inspect: tells Vercel to run `npm run build`, serve `dist/`, allow up to 30 seconds for `/api/*.ts` calls, and route non-API URLs back to `index.html`.

---

## 4. End-to-End Trace: What Happens When You Click "Check for Scam"?

Follow one real click from start to finish:

1. **User clicks** `"Check for Scam"` in `ScamChecker.tsx`.
2. **`handleSubmit()`** packages `{ mode, text, imageBase64, audioBase64 }` and calls `fetch('/api/analyze', { method: 'POST', ... })`.
3. **Browser sends HTTP POST** to `/api/analyze`:
   - Locally → handled by `server.ts`.
   - On Vercel → handled by `api/analyze.ts`.
4. **Rate limiter** checks that this IP hasn't sent more than 30 requests in the last minute.
5. **`analyzeScam()`** in `server/scamAnalyzer.ts`:
   - Validates input size and file type.
   - Checks the in-memory SHA-256 cache for an instant hit.
   - Runs `extractDeterministicSignals()` to catch suspicious links, UPI handles, and urgency keywords.
   - Calls `ai.models.generateContent({ model: 'gemini-4-hydrogen', ... })` using the server's `GEMINI_API_KEY`.
   - Combines Gemini's structured JSON verdict with the extracted links/phones/UPI handles.
6. **`appendHistory()`** in `server/historyStore.ts` saves the result (up to 50 recent items).
7. **Backend responds** with HTTP `200` and `{ result }`.
8. **`ScamChecker.tsx`** calls `onResult(data.result)` → **`App.tsx`** updates `activeResult`, updates `history`, and saves a backup copy in `localStorage`.
9. **React re-renders** the right-hand `<VerdictCard />` with the color-coded + icon verdict, 3 steps, red flags, safe reply script, and **Read Aloud** button.

---

## 5. Five Golden Tips for Studying or Modifying This Code

- **Never put secrets in `src/`:** Anything inside `src/` is shipped to the user's browser. Keep `GEMINI_API_KEY` strictly in `server/` and `api/`.
- **Change the data shape in `src/types.ts` first:** If you ever add a new field to the verdict (like a `"confidenceLabel"`), update `src/types.ts` → `RESPONSE_SCHEMA` in `server/scamAnalyzer.ts` → `VerdictCard` in `src/components/ScamChecker.tsx`.
- **Keep links non-clickable:** In `ScamChecker.tsx`, extracted scam links are intentionally rendered inside `<div>` text boxes instead of `<a>` tags so users can't accidentally click a phishing URL.
- **Run `npm run lint` after edits:** It runs TypeScript's compiler (`tsc --noEmit`) across both frontend and backend files to catch typos before you deploy.
- **One command to rule local dev:** `npm run dev` starts both the backend API and the React frontend together on `http://localhost:3000`.
