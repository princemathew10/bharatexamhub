# BharatExamHub — Unified Indian Exam & Cutoff Tracker

[**Live Public Dashboard:**](https://princemathew10.github.io/bharatexamhub/)

**BharatExamHub** is a fast, mobile-first, publicly accessible static web application built with **React, Vite, Tailwind CSS v4, and Lucide Icons** tracking **115 major & niche Indian exams across 12 categories** — audited against official portals and triangulated coaching calendars as of **27 December 2026**, with semi-weekly PR-gated updates via **GitHub Actions**.

---

## Pages & Key Features (3 Focused Pages)

- **Explore Exams (`#/`)**
  - Browse all **115 exams** with filters for **12 Categories**, Exam Level (`National` / `State`), Application Status (`Open Now`, `Closing Soon < 7d`, `Admit Card / Ongoing`, `Upcoming`, `Awaiting Next Cycle`), Active Month, and keyword search (incl. `status_note`).
  - Honest verification provenance pills: **Verified Official**, **Triangulated Coaching Sources**, **Tentative Calendar**, and **Notification Awaited**.
  - Unmistakable **`Add to My Tracker` / `Remove from Tracker`** toggle button directly on every exam card, plus live stage badge once tracked.
  - One-click **Share Filtered View** button encoding active filters into GitHub Pages-safe HashRouter URLs.
  - Slide-over **Cutoffs & Details Drawer** with 3-year category-wise cutoffs (`UR`, `OBC`, `EWS`, `SC`, `ST`, `PwBD`), triangulated source links, official PDF SHA-256 hash, complete dates schedule, tracker stage selector, `.ics` export, and Google Calendar link.
- **My Exam Tracker (`#/tracker`)**
  - Dedicated personal tracking workspace persisted in browser `localStorage` (zero login required) with cross-tab sync, Undo toast on removal, and portable **Backup / Import JSON**.
  - **7-Stage Application Progress Stepper:** `Targeting / Watching` → `Applied & Fee Paid` → `Admit Card Ready` → `Prelims / CBT Given` → `Mains / Skill Test` → `Interview / DV` → `Result / Completed`.
  - **“Don’t Miss Out” Action Alerts:** Automatically surfaces unapplied open/closing-soon exams (`critical`) and live admit cards / ongoing exams not yet marked ready (`warning`) with 1-click stage-update buttons.
  - Per-exam **6-item Checklist**, **Application / Roll No.**, and **Personal Prep Notes**.
  - **Upcoming Deadlines** chronological view for your tracked exams only, with **Export My Schedule (`.ics`)** (3-day reminders) and per-event **Google Calendar** links.
- **Smart Eligibility Finder (`#/eligibility`)**
  - Supports **Class 10 / Matriculation**, Class 12, 3-Year Diploma, Graduation, Postgraduation, and CA/CS/CMA across 6 streams.
  - Computes exact calendar age (`years / months / days`) against each exam's `age_cutoff_reference_date`, category/PwBD/Ex-SM relaxations, and State PSC out-of-state UR norms, with direct **`Add to My Tracker` / `Remove from Tracker`** buttons on every result card.

---

## Exhaustive Coverage (115 Fact-Checked Exams · 12 Categories)

| Category | Count | Exams Covered |
| --- | --- | --- |
| **State PSC (21 States/UTs)** | 22 | UPPSC PCS, BPSC 72nd CCE, MPPSC SSE, RPSC RAS, GPSC Class 1–2, MPSC Rajyaseva, TNPSC Group I, KPSC KAS, UKPSC PCS, WBCS, OPSC OCS, CGPSC SSE, HPSC HCS, PPSC PCS, JPSC CCE, TGPSC Group I, APPSC Group I & II, APSC CCE, HPPSC HPAS, JKPSC CCE, Kerala PSC KAS |
| **Engineering & Science** | 19 | JEE Main, JEE Advanced, GATE, BITSAT, IIT JAM, UPSC ESE (IES), **BARC OCES/DGFS**, **BHEL ET/ST**, **BEL Trainee Engineer**, **Bihar BSEIDC AE/JE**, **OSSC CTSRE JE**, **NMDC JE**, **CEED**, **UCEED**, **ISRO ICRB Scientist**, **DRDO CEPTAM**, **AAI JE ATC**, **NIC Scientist 'B'**, **UPPSC AE** |
| **Teaching & Research** | 15 | UGC NET, Joint CSIR-UGC NET, CTET, **UPTET**, **OTET**, **HTET**, **UPESSC UP TGT**, **TG TET**, **UPESSC Asst Professor**, **BPSC TRE 4.0**, **DSSSB Teacher**, **KVS**, **NVS**, **EMRS (NESTS)**, **REET** |
| **Courts & Judiciary** | 15 | **Supreme Court JCA**, **Supreme Court Junior Court Attendant**, **Kerala HC Assistant**, **UPPSC PCS-J**, **Gujarat HC Steno & Translator**, **Delhi HC JJA**, **Delhi HC PA/SPA**, **Allahabad HC RO/ARO & CA**, **MP HC Assistant Gr-3**, **Patna HC Assistant**, **Bombay HC Clerk**, **HP HC Clerk**, **Orissa HC Steno/DEO**, **Rajasthan HC JJA/Clerk**, **Punjab & Haryana HC Clerk (SSSC)** |
| **SSC & Railways** | 13 | SSC CGL, SSC CHSL, SSC MTS & Havaldar, SSC GD Constable, SSC JE, SSC Stenographer, SSC Selection Post Phase XIV, RRB NTPC Graduate, RRB NTPC UG, RRB Group D, RRB ALP, RRB JE, RRB Technician |
| **Banking & Insurance** | 12 | SBI PO, SBI Clerk, IBPS PO, IBPS Clerk (CSA), IBPS SO, IBPS RRB PO, IBPS RRB Clerk, NICL AO, NIACL AO, OICL AO, UIIC Assistant, LIC AAO |
| **Defence & Police** | 6 | UPSC NDA I, UPSC CDS I, UPSC CAPF AC, UPSC EPFO, AFCAT, SSC CPO |
| **Management & Law** | 4 | CAT, XAT, CMAT, CLAT UG |
| **Regulatory Bodies** | 3 | RBI Grade B, SEBI Grade A, NABARD Grade A |
| **Civil Services** | 2 | UPSC CSE, UPSC IFoS |
| **Higher Education** | 2 | CUET UG, CUET PG |
| **Medical** | 2 | NEET UG, UPSC CMS |

*(Note: Bold items highlight the 40 niche exams added in Schema `v1.2.0`.)*

---

## Multi-Source Triangulation & Anti-Breakage Sync Pipeline

```text
bharatexamhub/
├── .github/workflows/
│   ├── deploy.yml               # Validates 110+ schema records, builds Vite app, deploys GitHub Pages
│   └── semi-weekly-sync.yml     # Mon & Thu 02:00 UTC scraper -> PR via create-pull-request
├── public/data/
│   ├── exams.json               # Live 115-exam dataset fetched dynamically at runtime
│   └── pending_updates.json     # Staged scraper output awaiting human PR review
├── schemas/
│   └── exam.schema.json         # Strict JSON Schema Draft 2020-12 (12 categories)
├── scripts/
│   ├── validate_data.py         # Enforces schema, unique IDs, >=110 exams & date chronology
│   └── sync_exams.py            # Official retries/SSL-fallback/Playwright + Coaching triangulation + Gemini
└── tests/utils.test.mjs         # Node built-in unit tests (incl. tracker CRUD & alerts)
```

> **Required GitHub Actions setup:** Enable **Settings → Actions → General → Workflow permissions → "Allow GitHub Actions to create and approve pull requests"** so `semi-weekly-sync.yml` can open staging PRs on `bot/semi-weekly-exam-sync`. Optionally add a `GEMINI_API_KEY` repository secret to enable structured LLM extraction from downloaded official PDFs.

---

## Local Development

```bash
npm install
npm run dev
node --test tests/utils.test.mjs
npm run lint
npm run build
```

### Python Validator & Sync CLI

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r scripts/requirements.txt

# Validate live exams.json + pending_updates.json
python scripts/validate_data.py

# Offline self-test (regex parser + coaching triangulation consensus + corrupt-record rejection)
python scripts/sync_exams.py --dry-run
```

---

## Disclaimer

Always confirm final exam dates, vacancies, reservation rules, and eligibility requirements directly on the linked official portals before submitting applications.
