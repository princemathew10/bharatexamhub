# BharatExamHub — Unified Indian Exam & Cutoff Tracker

[**Live Public Dashboard:**](https://princemathew10.github.io/bharatexamhub/)

**BharatExamHub** is a fast, mobile-first, publicly accessible static web application built with **React, Vite, Tailwind CSS v4, and Lucide Icons** tracking **75 major Indian government, regulatory, state PSC (21 States/UTs), defence, railway, banking, insurance, entrance, and teaching exams** — audited against official portals and triangulated coaching calendars as of **26 December 2026**, with semi-weekly PR-gated updates via **GitHub Actions**.

---

## Key Features

- **Dashboard & Filterable Timeline (`#/`)**
  - Filter by **11 Categories**, Exam Level (`National` / `State`), Application Status (`Open Now`, `Closing Soon < 7d`, `Admit Card / Ongoing`, `Upcoming`, `Awaiting Next Cycle`), Active Month, and keyword search (including `status_note`).
  - Honest verification provenance pills: **Verified Official**, **Triangulated Coaching Sources**, **Tentative Calendar**, and **Notification Awaited** — never marking closed exams as open or guessing dates.
  - One-click **Share Filtered View** button encoding active filters into GitHub Pages-safe HashRouter URLs (e.g., `#/?category=State+PSC&status=open_now`).
  - Slide-over **Cutoffs & Details Drawer** showing 3-year category-wise cutoffs (`UR`, `OBC`, `EWS`, `SC`, `ST`, `PwBD`), triangulated reference source links, official PDF SHA-256 hash, complete milestone dates (incl. multi-day `exam_end_date`), and eligibility snapshot.
- **Interactive Exam Calendar (`#/calendar`)**
  - Category color-coded Monthly Grid (with selected-day inspector) and Chronological Agenda view.
  - One-click **`.ics` export** (per event or bulk filtered schedule with 3-day reminders) and **Add to Google Calendar** links.
- **Smart Eligibility Finder (`#/eligibility`)**
  - Supports **Class 10 / Matriculation** (SSC MTS, SSC GD, RRB Group D), Class 12, Diploma, Graduation, Postgraduation, and CA/CS/CMA.
  - Computes exact calendar age (`years / months / days`) against each exam's `age_cutoff_reference_date` (handling leap years and exact birthday boundaries), category/PwBD/Ex-SM relaxations, State PSC out-of-state UR norms, streams, percentages, and final-year provisional status.
- **Zero-Rebuild Data Layer**
  - Runtime fetch of `./data/exams.json` via `import.meta.env.BASE_URL` validated strictly against `schemas/exam.schema.json` (JSON Schema Draft 2020-12).

---

## Exhaustive Coverage (75 Fact-Checked Exams)

| Category | Count | Exams Covered |
| --- | --- | --- |
| **Civil Services** | 2 | UPSC CSE, UPSC IFoS |
| **SSC & Railways** | 13 | SSC CGL, SSC CHSL, SSC MTS & Havaldar, SSC GD Constable, SSC JE, SSC Stenographer, SSC Selection Post Phase XIV, RRB NTPC Graduate, RRB NTPC UG, RRB Group D, RRB ALP, RRB JE, RRB Technician |
| **Banking & Insurance** | 12 | SBI PO, SBI Clerk, IBPS PO, IBPS Clerk (CSA), IBPS SO, IBPS RRB PO, IBPS RRB Clerk, NICL AO, NIACL AO, OICL AO, UIIC Assistant, LIC AAO |
| **Regulatory Bodies** | 3 | RBI Grade B, SEBI Grade A, NABARD Grade A |
| **State PSC (21 States/UTs)** | 22 | UPPSC PCS (UP), BPSC 72nd CCE (Bihar), MPPSC SSE (MP), RPSC RAS (Rajasthan), GPSC Class 1–2 (Gujarat), MPSC Rajyaseva (Maharashtra), TNPSC Group I (TN), KPSC KAS (Karnataka), UKPSC PCS (Uttarakhand), WBCS (WB), OPSC OCS (Odisha), CGPSC SSE (Chhattisgarh), HPSC HCS (Haryana), PPSC PCS (Punjab), JPSC CCE (Jharkhand), TGPSC Group I (Telangana), APPSC Group I & Group II (AP), APSC CCE (Assam), HPPSC HPAS (HP), JKPSC CCE (J&K), Kerala PSC KAS (Kerala) |
| **Defence & Police** | 6 | UPSC NDA I, UPSC CDS I, UPSC CAPF AC, UPSC EPFO, AFCAT, SSC CPO |
| **Engineering & Science** | 6 | JEE Main, JEE Advanced, GATE, BITSAT, IIT JAM, UPSC ESE (IES) |
| **Medical** | 2 | NEET UG, UPSC CMS |
| **Management & Law** | 4 | CAT, XAT, CMAT, CLAT UG |
| **Higher Education** | 2 | CUET UG, CUET PG |
| **Teaching & Research** | 3 | UGC NET, Joint CSIR-UGC NET, CTET |

---

## Multi-Source Triangulation & Anti-Breakage Sync Pipeline

```text
bharatexamhub/
├── .github/workflows/
│   ├── deploy.yml               # Validates 70+ schema records, builds Vite app, deploys GitHub Pages
│   └── semi-weekly-sync.yml     # Mon & Thu 02:00 UTC scraper -> PR via create-pull-request
├── public/data/
│   ├── exams.json               # Live 75-exam dataset fetched dynamically at runtime
│   └── pending_updates.json     # Staged scraper output awaiting human PR review
├── schemas/
│   └── exam.schema.json         # Strict JSON Schema Draft 2020-12
├── scripts/
│   ├── validate_data.py         # Enforces schema, unique IDs, >=70 exams & date chronology
│   └── sync_exams.py            # Official retries/SSL-fallback/Playwright + Coaching triangulation + Gemini
└── tests/utils.test.mjs         # Node built-in unit tests
```

When an official govt website is blocked, down, or publishes a scanned image PDF, `scripts/sync_exams.py` automatically falls back to `COACHING_TRIANGULATION_SOURCES` (`testbook.com`, `adda247.com`, `careerpower.in`, `edutap.in`, `drishtiias.com`, `answerwriting.com`, `masaischool.com`, `exams.fyi`), checks cross-source date agreement, and explicitly labels records **`Triangulated Coaching Sources`** (never falsely labeling them `Verified Official`).

---

## Local Development

```bash
npm install
npm run dev
node --test tests/utils.test.mjs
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

# Live sync (optional GEMINI_API_KEY secret for AI structuring)
GEMINI_API_KEY=your_key python scripts/sync_exams.py --sources upsc,ibps,nabard,mppsc
```

---

## GitHub Pages & Secret Setup

1. **GitHub Pages:** **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. **PR Automation:** **Settings → Actions → General → Workflow permissions → Read and write permissions** + check **Allow GitHub Actions to create and approve pull requests**.
3. **Optional AI Structuring:** **Settings → Secrets and variables → Actions → New repository secret → `GEMINI_API_KEY`**.
4. **Semi-Weekly Runs:** `.github/workflows/semi-weekly-sync.yml` runs every Monday & Thursday at `02:00 UTC` (or manually via `workflow_dispatch`). Merging its staged PR updates the live site automatically.

---

## Disclaimer

Always confirm final exam dates, vacancies, reservation rules, and eligibility requirements directly on the linked official portals before submitting applications.
