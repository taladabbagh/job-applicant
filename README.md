# Job Applicant

A personal, local-first AI assistant for a software-engineering job search. It finds roles across company career pages and public job feeds, de-duplicates them, scores them honestly against your CV, researches the company with cited sources, drafts tailored application material, and pre-fills application forms in your own browser.

**It never submits anything.** Every application is reviewed and submitted by you.

## What it does

| Area | What you get |
| --- | --- |
| **Profile** | Your CV as a structured, editable profile, the only source of facts for anything the assistant writes. Import a `.docx`/`.pdf`/`.txt` CV and review it before saving. Lists what's missing from the CV (work authorization, salary, notice period, metrics…) and asks you for it rather than guessing. |
| **Discovery** | Official ATS APIs for 40+ companies you can add to (Greenhouse, Lever, Ashby, Workable, SmartRecruiters), plus Remotive, Arbeitnow, Himalayas, Jobicy, Remote OK, HN "Who is hiring", and optionally Adzuna and JSearch (Google for Jobs: LinkedIn, Indeed, Glassdoor, Bayt). Filters by role keywords, exclusions, regions, remote eligibility and freshness. |
| **De-duplication** | Fingerprints company, title and location, so the same job from several sources becomes one record with all its links. Warns before you approve a second application to the same company and role. |
| **Risk checks** | Flags pay-to-apply, chat-only recruiters, personal-email contacts, reshipping/crypto patterns, anonymous or very thin listings, agencies, expired and stale posts. |
| **Scoring** | Two layers, both explained. A **quick pre-score** (`~72`): transparent, rule-based, no AI, for triage. An **AI score** (`72`): rubric-based (skills, experience level, role fit, location/eligibility) with strengths, gaps, an apply/consider/skip decision and how to improve your chances. A missing hard requirement caps the score. |
| **Research** | AI web research on the company and role. Every fact is marked **verified** (with clickable source links), **inferred**, or **unknown**. Citations are checked against pages actually fetched; anything else is downgraded to inferred. |
| **Materials** | Tailored ATS-friendly CV, cover letter, answers to application questions, and a salary suggestion with its reasoning. Exported as `.docx`. An integrity check flags any technology, number or employer not found in your profile. Edits are versioned. |
| **Browser assistant** | Opens the application page in your installed Chrome/Edge and fills empty text fields and file uploads from your approved materials. It highlights what it filled and lists everything left for you. |
| **Tracking** | Pipeline: Discovered → Analyzed → Approved → Preparing → Ready for Review → Awaiting My Submission → Submitted by Me → Interview → Rejected / Offer. Only valid moves are allowed. Includes notes, follow-up dates (auto-set 7 days after submission), an activity log, a kanban board and a dashboard. |

## Safety rules (enforced in code, not just prompts)

- **No automatic submission.** The browser assistant only uses `fill()` and `setInputFiles()`. It never clicks buttons, so it cannot press Submit/Apply/Next.
- **No decisions on your behalf.** It skips checkboxes, radio buttons and dropdowns, consent and legal-declaration fields, EEO questions, work authorization, sponsorship and salary fields. It only fills fields that are empty.
- **No CAPTCHA or bot-protection bypass.** If a CAPTCHA is detected, it stops and tells you.
- **Only "Submitted by Me" counts as submitted**, and you set it yourself after confirming.
- **No invented facts.** Prompts forbid it, and generated text is checked against your profile with warnings shown before approval.
- **No disguising AI use.** If an employer publishes an AI policy (surfaced from Greenhouse and from research), it is shown to you and respected in drafting.
- **Respectful sourcing.** Only public APIs and feeds, an honest User-Agent, at most one request per host every 0.7 s, and no logins. LinkedIn, Wellfound, Indeed, Glassdoor, Bayt and similar sites prohibit automated access, so they are **import-only**: paste the URL or the listing text.

## Quick start

Requirements: Node.js 20+ (tested on 24) and Chrome or Edge for the browser assistant.

```bash
npm install
cp .env.example .env.local      # optional: add keys (see below)
npm run dev                     # http://localhost:3000
```

Then:

1. **Profile**: import your CV (needs AI) or fill in the profile, then answer the "questions for you".
2. **Find new jobs**: the first run takes about 30–60 s.
3. Review **Jobs** sorted by best match, and run **Analyze with AI** on the promising ones.
4. **Approve** a job, then **Draft with AI** (or start from your profile without AI), edit the drafts, and approve.
5. Use **Open & pre-fill** in the browser assistant, check everything, and submit it yourself. Then click **I submitted it**.

For production mode, run `npm run build && npm start`. Discovery can also run headless with `npm run discover` (optionally with source ids, e.g. `npm run discover -- remotive himalayas`).

To start from a file instead of the UI, put a profile JSON at `data/profile.seed.json` before the first run. See `examples/profile.example.json` for the shape.

## Configuration (`.env.local`)

Everything is optional. Without any keys you still get discovery, pre-scores, tracking, baseline CVs and the browser assistant.

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Enables AI analysis, research, CV import and drafting. Alternatively run `ant auth login` once; the SDK picks up that sign-in automatically. |
| `AI_MODEL` | Defaults to `claude-opus-5-5`. |
| `AI_WEB_RESEARCH` | `false` disables live web research during analysis. |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Free key from developer.adzuna.com for European listings. |
| `JSEARCH_API_KEY` | RapidAPI JSearch key: LinkedIn/Indeed/Glassdoor/Bayt via Google for Jobs, without scraping them. |
| `BROWSER_CHANNEL` | `chrome` (default) or `msedge`. |
| `JOB_APPLICANT_DATA_DIR` | Store data somewhere other than `./data`. |

Restart the app after changing `.env.local`.

> If you use Claude Code and it warns that its own `/login` is expiring, run `/login` there first. Otherwise Claude Code may switch to the `ant auth login` credential, which bills that Console organization.

AI calls use server-side refusal fallbacks (`fallbacks: "default"`). If the primary model declines a request, the API retries on a fallback model automatically.

## Privacy

- All data stays on your machine, in `data/`: the SQLite database, generated documents and a separate browser profile. `data/`, `reference/` (for your original CV files) and `.env*` are git-ignored.
- AI requests send your profile and the job listing to the Claude API **with your email and phone removed**. Contact details are added locally when documents and forms are produced.
- The browser assistant uses its own profile (`data/browser-profile`), not your everyday browser profile. Sign in to job sites there once if you need to.

## Architecture

```
src/
  app/                 Next.js App Router pages (client) + API routes
    api/               jobs, profile, discovery, materials, documents, browser, stats…
  components/          UI kit, shell, job/analysis/application views, charts
  lib/
    db.ts, repo.ts     SQLite (better-sqlite3) schema and data access
    sources/           discovery adapters (ATS APIs, aggregators, keyed APIs)
    discovery.ts       settings, adapter registry, runs
    scoring.ts         heuristic pre-score;  skills.ts tech taxonomy;  risk.ts scam/quality flags
    ai/                Claude client, analysis + research, materials, CV/job extraction
    importers.ts       CV files and job URLs (ATS APIs → schema.org JobPosting → AI)
    documents.ts       .docx CV and cover letter
    automation.ts      Playwright form pre-filling (fill-only, never clicks)
scripts/discover.ts    headless discovery run
```

Stack: Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS 4, TypeScript, better-sqlite3, Anthropic TypeScript SDK (structured outputs via Zod, adaptive thinking, web search/fetch server tools), playwright-core, docx, mammoth, unpdf.

## Limitations

- **Coverage.** Company boards only cover companies you list and that use a supported ATS (Workday, Taleo, iCIMS and custom career sites aren't supported; import those manually). LinkedIn, Wellfound and similar sites are import-only by design.
- **Location parsing** is heuristic. "Remote" listings that are restricted to a country are usually caught, but not always; the AI analysis checks eligibility again.
- **The pre-score is keyword-based.** It can't judge depth of experience. Use it to triage, then trust the AI analysis.
- **The AI can be wrong.** Research is limited to what's publicly reachable, and unverified claims are labelled. Read the sources before relying on a fact.
- **Browser assistant.** Multi-page application flows need you to click Next and then press **Fill current page** again. Fields inside cross-origin iframes or custom widgets may be skipped. Sites may still flag automation; if so, fill the form manually.
- **Single user, local only.** There's no authentication. Don't expose the server to a network.
- **AI usage costs money** on your Anthropic account. The Settings page shows the running token count.
