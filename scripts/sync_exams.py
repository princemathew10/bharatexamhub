#!/usr/bin/env python3
"""
BharatExamHub resilient semi-weekly exam notification scraper & PR-staging pipeline.

Key resilience properties:
- Multi-source HTTP fetching with rotating browser headers, retries, SSL fallback
  (verify=False on legacy govt cert chains), and Playwright headless fallback for
  JS-rendered portals (e.g., SSC, NTA).
- Coaching portal triangulation fallback (Testbook, Adda247, CareerPower, EduTap,
  AnswerWriting, Masai Resources, exams.fyi) whenever official portals are unreachable,
  bot-blocked, or publish scanned PDFs. Never labels triangulated dates as Verified Official.
- Isolated per-portal try/except blocks so one broken site never aborts the run.
- Notification PDF download with SHA-256 deduplication and pypdf -> pdfplumber fallback.
- Deterministic regex extraction + optional Gemini API structured JSON extraction
  (GEMINI_API_KEY secret) constrained to schemas/exam.schema.json.
- Strict jsonschema Draft 2020-12 validation before staging any update into
  public/data/pending_updates.json for GitHub Pull Request review.
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import io
import json
import logging
import os
import re
import sys
import urllib3
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))

from validate_data import (  # noqa: E402
    EXAMS_PATH,
    PENDING_PATH,
    SCHEMA_PATH,
    build_validator,
    load_json,
    validate_record,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%SZ",
)
log = logging.getLogger("bharatexamhub.sync")

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
]

MAX_PDF_BYTES = 18 * 1024 * 1024  # 18 MB safeguard

# Primary official govt notice boards
PORTAL_CONFIGS: dict[str, dict[str, Any]] = {
    "upsc": {
        "exam_id": "upsc-cse",
        "label": "UPSC Active Examinations",
        "url": "https://www.upsc.gov.in/examination-calendar/",
        "keywords": ["civil services", "csp", "calendar", "notification"],
        "js_rendered": False,
    },
    "ssc": {
        "exam_id": "ssc-cgl",
        "label": "SSC Notice Board (CGL / CHSL / MTS)",
        "url": "https://ssc.gov.in/",
        "keywords": ["combined graduate level", "cgle", "chsle", "mts", "notice"],
        "js_rendered": True,
    },
    "ibps": {
        "exam_id": "ibps-po",
        "label": "IBPS CRP Notifications",
        "url": "https://www.ibps.in/",
        "keywords": ["po/mt", "probationary", "crp-po", "crp_po", "crp po"],
        "js_rendered": False,
    },
    "nta_jee": {
        "exam_id": "jee-main",
        "label": "NTA JEE Main Public Notices",
        "url": "https://jeemain.nta.nic.in/",
        "keywords": ["information bulletin", "admit card", "session", "notice"],
        "js_rendered": True,
    },
    "nta_cuet": {
        "exam_id": "cuet-pg",
        "label": "NTA CUET PG Notices",
        "url": "https://nta.gov.in/exams/cuet-pg",
        "keywords": ["bulletin", "cuet", "notification", "schedule"],
        "js_rendered": True,
    },
    "nabard": {
        "exam_id": "nabard-grade-a",
        "label": "NABARD Career Notices",
        "url": "https://www.nabard.org/careers-notices1.aspx",
        "keywords": ["grade a", "assistant manager", "rdbs", "notification"],
        "js_rendered": False,
    },
    "mppsc": {
        "exam_id": "mppsc-sse",
        "label": "MPPSC Advertisements",
        "url": "https://mppsc.mp.gov.in/",
        "keywords": ["state service", "2027", "advertisement", "prelims"],
        "js_rendered": False,
    },
}

# Secondary open-access coaching / calendar aggregators for triangulation fallback
COACHING_TRIANGULATION_SOURCES: dict[str, list[dict[str, str]]] = {
    "upsc-cse": [
        {"name": "LotusArise UPSC Calendar", "url": "https://lotusarise.com/upsc/upsc-calendar/"},
        {"name": "VINI IAS UPSC 2027", "url": "https://www.viniias.com/exams/upsc/upsc-2027"},
    ],
    "ssc-cgl": [
        {"name": "Testbook SSC Calendar", "url": "https://testbook.com/news/ssc-new-exam-calendar-2026-27-out/"},
        {"name": "CareerPower SSC Calendar", "url": "https://www.careerpower.in/ssc-calendar.html"},
    ],
    "ssc-mts": [
        {"name": "exams.fyi SSC MTS", "url": "https://www.exams.fyi/exams/ssc-mts"},
        {"name": "Testbook SSC MTS", "url": "https://testbook.com/ssc-mts"},
    ],
    "ibps-po": [
        {"name": "CareerPower IBPS Calendar", "url": "https://www.careerpower.in/ibps-calendar.html"},
        {"name": "Bhagya Achievers IBPS", "url": "https://bhagyaachievers.com/important-dates/ibps-calendar-2026-27-complete-exam-schedule-for-po-clerk-so-amp-rrb"},
    ],
    "nabard-grade-a": [
        {"name": "EduTap NABARD", "url": "https://edutap.in/news/nabard-grade-a-detailed-notification-2026/"},
        {"name": "Adda247 NABARD", "url": "https://www.adda247.com/exams/bank/nabard-grade-a-recruitment-2027-notification-out/"},
    ],
    "mppsc-sse": [
        {"name": "Drishti IAS MPPSC", "url": "https://www.drishtiias.com/blog/mppsc-state-service-exam-2027-notification"},
        {"name": "PSCNotes MPPSC", "url": "https://pscnotes.com/madhya-pradesh/notice/mppsc-state-service-examination-notification-2027-52362"},
    ],
    "jee-main": [
        {"name": "Masai NTA Calendar", "url": "https://www.masaischool.com/resources/nta-exam-calendar-2027"},
    ],
    "cuet-pg": [
        {"name": "Masai NTA Calendar", "url": "https://www.masaischool.com/resources/nta-exam-calendar-2027"},
    ],
    "state-psc-default": [
        {"name": "AnswerWriting State PSC 2027", "url": "https://answerwriting.com/state-psc-exam-calendar-2027"},
        {"name": "UnlockIAS State PCS", "url": "https://www.unlockias.in/upcoming-government-exams/state-pcs"},
    ],
}


class ResilientFetcher:
    """HTTP fetcher with retry backoff, legacy govt SSL fallback, and Playwright fallback."""

    def __init__(self, timeout: tuple[int, int] | int = (10, 15)) -> None:
        self.timeout = timeout
        self.session = requests.Session()
        retry = Retry(
            total=2,
            backoff_factor=0.5,
            status_forcelist=[429, 500, 502, 503, 504],
            allowed_methods=["GET", "HEAD"],
        )
        adapter = HTTPAdapter(max_retries=retry)
        self.session.mount("https://", adapter)
        self.session.mount("http://", adapter)

    def _headers(self, idx: int = 0) -> dict[str, str]:
        return {
            "User-Agent": USER_AGENTS[idx % len(USER_AGENTS)],
            "Accept": "text/html,application/xhtml+xml,application/pdf,*/*;q=0.8",
            "Accept-Language": "en-IN,en-GB;q=0.9,en;q=0.8",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        }

    def fetch_html(self, url: str, prefer_playwright: bool = False) -> dict[str, Any]:
        result: dict[str, Any] = {
            "ok": False,
            "url": url,
            "html": "",
            "method": "requests",
            "ssl_fallback_used": False,
            "error": None,
        }
        playwright_tried = False

        if prefer_playwright:
            playwright_tried = True
            pw_res = self._fetch_with_playwright(url)
            if pw_res["ok"]:
                return pw_res
            log.info("Playwright fallback unavailable/failed for %s (%s); trying requests.", url, pw_res.get("error"))

        try:
            resp = self.session.get(url, headers=self._headers(0), timeout=self.timeout, verify=True)
            if resp.status_code in (403, 429, 503) and not playwright_tried:
                playwright_tried = True
                pw_res = self._fetch_with_playwright(url)
                if pw_res["ok"]:
                    return pw_res
            resp.raise_for_status()
            if self._looks_like_js_shell(resp.text) and not playwright_tried:
                playwright_tried = True
                pw_res = self._fetch_with_playwright(url)
                if pw_res["ok"]:
                    return pw_res
            result.update({"ok": True, "html": resp.text, "method": "requests"})
            return result
        except requests.exceptions.SSLError as ssl_err:
            log.warning("SSL verification failed for %s (%s); retrying with verify=False", url, ssl_err)
            try:
                urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
                resp = self.session.get(url, headers=self._headers(1), timeout=self.timeout, verify=False)
                resp.raise_for_status()
                result.update(
                    {
                        "ok": True,
                        "html": resp.text,
                        "method": "requests-ssl-fallback",
                        "ssl_fallback_used": True,
                    }
                )
                return result
            except Exception as fallback_err:
                result["error"] = f"SSL fallback failed: {fallback_err}"
                return result
        except Exception as exc:
            if not playwright_tried:
                playwright_tried = True
                pw_res = self._fetch_with_playwright(url)
                if pw_res["ok"]:
                    return pw_res
            result["error"] = str(exc)
            return result

    def fetch_bytes(self, url: str) -> tuple[bytes | None, bool, str | None]:
        """Download binary content (e.g. notification PDF) with SSL verification fallback."""
        ssl_fallback = False
        try:
            resp = self.session.get(url, headers=self._headers(2), timeout=30, verify=True, stream=True)
            resp.raise_for_status()
        except requests.exceptions.SSLError:
            urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
            ssl_fallback = True
            try:
                resp = self.session.get(url, headers=self._headers(2), timeout=30, verify=False, stream=True)
                resp.raise_for_status()
            except Exception as exc:
                return None, ssl_fallback, str(exc)
        except Exception as exc:
            return None, ssl_fallback, str(exc)

        buf = io.BytesIO()
        for chunk in resp.iter_content(chunk_size=65536):
            if chunk:
                buf.write(chunk)
                if buf.tell() > MAX_PDF_BYTES:
                    return None, ssl_fallback, f"PDF exceeded {MAX_PDF_BYTES // (1024 * 1024)}MB safety limit"
        return buf.getvalue(), ssl_fallback, None

    @staticmethod
    def _looks_like_js_shell(html: str) -> bool:
        stripped = (html or "").strip()
        if len(stripped) < 1200 and ("__next" in stripped or 'id="root"' in stripped or 'id="app"' in stripped):
            return True
        return False

    def _fetch_with_playwright(self, url: str) -> dict[str, Any]:
        try:
            from playwright.sync_api import sync_playwright
        except ImportError as exc:
            return {"ok": False, "url": url, "html": "", "method": "playwright", "error": f"playwright not installed: {exc}"}

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                context = browser.new_context(
                    user_agent=USER_AGENTS[0],
                    ignore_https_errors=True,
                )
                page = context.new_page()
                page.goto(url, wait_until="networkidle", timeout=25000)
                html = page.content()
                browser.close()
                return {
                    "ok": True,
                    "url": url,
                    "html": html,
                    "method": "playwright",
                    "ssl_fallback_used": False,
                    "error": None,
                }
        except Exception as exc:
            return {"ok": False, "url": url, "html": "", "method": "playwright", "error": str(exc)}


def extract_pdf_text(pdf_bytes: bytes) -> dict[str, Any]:
    """Extract PDF text via pypdf with automatic pdfplumber fallback for complex/layout tables."""
    text = ""
    engine = "none"

    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(pdf_bytes))
        pages_text = [(page.extract_text() or "") for page in reader.pages[:15]]
        text = "\n".join(pages_text).strip()
        engine = "pypdf"
    except Exception as exc:
        log.warning("pypdf extraction failed (%s); falling back to pdfplumber", exc)

    if len(text) < 300:
        try:
            import pdfplumber

            with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
                pages_text = [(page.extract_text() or "") for page in pdf.pages[:15]]
                plumber_text = "\n".join(pages_text).strip()
            if len(plumber_text) > len(text):
                text = plumber_text
                engine = "pdfplumber"
        except Exception as exc:
            log.warning("pdfplumber extraction failed (%s)", exc)

    needs_ocr = len(text) < 120
    return {
        "text": text,
        "engine": engine,
        "char_count": len(text),
        "needs_manual_ocr": needs_ocr,
    }


def extract_candidates_from_html(html: str, base_url: str, keywords: list[str]) -> list[dict[str, str]]:
    """Find candidate PDF notification links matching exam keywords."""
    soup = BeautifulSoup(html, "html.parser")
    found: list[dict[str, str]] = []
    seen_urls: set[str] = set()
    kw_lower = [k.lower() for k in keywords]

    for anchor in soup.find_all("a", href=True):
        href = anchor["href"].strip()
        if not href or href.startswith(("#", "javascript:", "mailto:")):
            continue
        abs_url = urljoin(base_url, href)
        label = " ".join(anchor.get_text(" ", strip=True).split())
        combined = f"{label} {abs_url}".lower()
        is_pdf = ".pdf" in abs_url.lower()
        matches_kw = any(kw in combined for kw in kw_lower)
        if is_pdf and matches_kw and abs_url not in seen_urls:
            seen_urls.add(abs_url)
            found.append({"title": label or abs_url.rsplit("/", 1)[-1], "url": abs_url})
    return found[:5]


def parse_dates_regex(text: str) -> dict[str, Any]:
    """Deterministic fallback extractor for common Indian exam notice dates, vacancies, and age caps."""
    dates_found: list[str] = []

    for d, m, y in re.findall(r"\b(\d{1,2})[/.\-](\d{1,2})[/.\-](20[2-3]\d)\b", text):
        try:
            iso = f"{int(y):04d}-{int(m):02d}-{int(d):02d}"
            datetime.strptime(iso, "%Y-%m-%d")
            dates_found.append(iso)
        except ValueError:
            continue

    month_map = {
        "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
        "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6,
        "jul": 7, "july": 7, "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
        "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
    }
    for d, mon, y in re.findall(
        r"\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9}),?\s+(20[2-3]\d)\b", text
    ):
        m_num = month_map.get(mon.lower())
        if not m_num:
            continue
        try:
            iso = f"{int(y):04d}-{m_num:02d}-{int(d):02d}"
            datetime.strptime(iso, "%Y-%m-%d")
            dates_found.append(iso)
        except ValueError:
            continue

    vac_match = re.search(
        r"\b(\d{2,6})\s+(?:approx(?:imate)?\.?\s+|tentative\s+)?(?:total\s+)?(?:vacanc(?:y|ies)|posts?)\b",
        text,
        re.IGNORECASE,
    ) or re.search(
        r"\b(?:total\s+)?(?:vacanc(?:y|ies)|posts?)\s*(?:[:=\-–]|is|are|approx\.?|about)?\s*(\d{2,6})\b",
        text,
        re.IGNORECASE,
    )
    vacancies = int(vac_match.group(1)) if vac_match else None

    age_match = re.search(r"\b(1[6-9]|2[0-5])\s*(?:to|-|–)\s*(2[5-9]|3\d|4\d)\s*years?\b", text, re.IGNORECASE)
    min_age = int(age_match.group(1)) if age_match else None
    max_age = int(age_match.group(2)) if age_match else None

    return {
        "dates_found": sorted(set(dates_found)),
        "vacancies_approx": vacancies,
        "min_age": min_age,
        "max_age_ur": max_age,
    }


def compute_triangulated_dates(source_date_lists: dict[str, list[str]]) -> dict[str, Any]:
    """Compare date sets extracted from multiple coaching portals and surface cross-source consensus."""
    vote_counter: Counter[str] = Counter()
    for _src_name, dlist in source_date_lists.items():
        for dt in set(dlist):
            vote_counter[dt] += 1

    agreed = sorted([dt for dt, cnt in vote_counter.items() if cnt >= 2])
    single_source = sorted([dt for dt, cnt in vote_counter.items() if cnt == 1])
    return {
        "sources_responded": len(source_date_lists),
        "agreed_dates": agreed,
        "single_source_dates": single_source,
        "consensus_reached": len(agreed) > 0,
    }


def triangulate_from_coaching(exam_id: str, fetcher: ResilientFetcher) -> dict[str, Any]:
    """Fetch secondary coaching/calendar pages when an official portal is blocked or unreadable."""
    sources = COACHING_TRIANGULATION_SOURCES.get(exam_id) or COACHING_TRIANGULATION_SOURCES.get("state-psc-default", [])
    checked: list[dict[str, str]] = []
    date_lists: dict[str, list[str]] = {}
    errors: list[str] = []

    for src_item in sources:
        try:
            res = fetcher.fetch_html(src_item["url"], prefer_playwright=False)
            if not res["ok"]:
                errors.append(f"{src_item['name']}: {res.get('error')}")
                continue
            soup = BeautifulSoup(res["html"], "html.parser")
            text = soup.get_text(" ", strip=True)[:25000]
            parsed = parse_dates_regex(text)
            date_lists[src_item["name"]] = parsed["dates_found"]
            checked.append({"name": src_item["name"], "url": src_item["url"]})
        except Exception as exc:
            errors.append(f"{src_item['name']}: {type(exc).__name__}: {exc}")

    consensus = compute_triangulated_dates(date_lists)
    return {
        "sources_checked": checked,
        "consensus": consensus,
        "errors": errors,
    }


def structure_with_gemini(text: str, baseline_record: dict[str, Any], schema: dict[str, Any]) -> dict[str, Any] | None:
    """Optional Gemini API extractor converting raw PDF notification text into a schema-valid exam record."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key or len(text.strip()) < 100:
        return None

    prompt = (
        "You are updating a structured JSON record for an Indian government/entrance exam.\n"
        "Using ONLY facts explicitly stated in the official notification excerpt below, "
        "return an updated JSON object adhering strictly to the provided JSON Schema. "
        "Preserve all baseline fields that are not contradicted or updated by the excerpt. "
        "Use YYYY-MM-DD for dates, or null if absent.\n\n"
        f"JSON SCHEMA:\n{json.dumps(schema)[:10000]}\n\n"
        f"BASELINE RECORD:\n{json.dumps(baseline_record)}\n\n"
        f"NOTIFICATION EXCERPT:\n{text[:18000]}"
    )

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.0,
            ),
        )
        if response.text:
            return json.loads(response.text)
    except ImportError:
        pass
    except Exception as exc:
        log.warning("google-genai call failed (%s); attempting REST fallback", exc)

    try:
        endpoint = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.5-flash:generateContent?key={api_key}"
        )
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "temperature": 0.0,
            },
        }
        resp = requests.post(endpoint, json=payload, timeout=45)
        resp.raise_for_status()
        body = resp.json()
        raw_text = body["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(raw_text)
    except Exception as exc:
        log.warning("Gemini REST fallback failed: %s", exc)
        return None


def scrape_portal(
    source_key: str,
    cfg: dict[str, Any],
    fetcher: ResilientFetcher,
    baseline_by_id: dict[str, dict[str, Any]],
    schema: dict[str, Any],
    validator: Any,
) -> tuple[dict[str, Any], list[dict[str, Any]], list[dict[str, Any]]]:
    """Isolated per-portal scraper with automatic coaching triangulation fallback."""
    source_report: dict[str, Any] = {
        "source": source_key,
        "label": cfg["label"],
        "url": cfg["url"],
        "status": "unknown",
        "method": None,
        "ssl_fallback_used": False,
        "pdf_links_found": 0,
        "triangulation_used": False,
        "triangulated_dates": [],
        "error": None,
    }
    updates: list[dict[str, Any]] = []
    validation_errors: list[dict[str, Any]] = []

    try:
        exam_id = cfg["exam_id"]
        baseline = baseline_by_id.get(exam_id)
        fetch_res = fetcher.fetch_html(cfg["url"], prefer_playwright=cfg.get("js_rendered", False))
        source_report["method"] = fetch_res.get("method")
        source_report["ssl_fallback_used"] = bool(fetch_res.get("ssl_fallback_used"))

        # If official portal is unreachable/blocked, triangulate across coaching portals
        if not fetch_res["ok"]:
            source_report["status"] = "official_unreachable"
            source_report["error"] = fetch_res.get("error")
            tri = triangulate_from_coaching(exam_id, fetcher)
            source_report["triangulation_used"] = True
            source_report["triangulated_dates"] = tri["consensus"]["agreed_dates"][:12]
            if tri["consensus"]["consensus_reached"] and baseline:
                now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                proposed = copy.deepcopy(baseline)
                proposed["verification"] = {
                    "status": "Triangulated Coaching Sources",
                    "last_checked_iso": now_iso,
                    "source_pdf_hash": None,
                    "sources_checked": tri["sources_checked"],
                }
                errs = validate_record(proposed, validator)
                if not errs:
                    updates.append(
                        {
                            "source": source_key,
                            "exam_id": exam_id,
                            "structuring_mode": "coaching-triangulation",
                            "needs_manual_ocr": False,
                            "detected_dates_hint": tri["consensus"]["agreed_dates"][:12],
                            "proposed_record": proposed,
                        }
                    )
            return source_report, updates, validation_errors

        candidates = extract_candidates_from_html(
            fetch_res["html"], cfg["url"], cfg["keywords"]
        )
        source_report["pdf_links_found"] = len(candidates)
        source_report["status"] = "ok"

        if not baseline or not candidates:
            return source_report, updates, validation_errors

        top = candidates[0]
        pdf_bytes, pdf_ssl_fb, pdf_err = fetcher.fetch_bytes(top["url"])
        if pdf_ssl_fb:
            source_report["ssl_fallback_used"] = True
        if pdf_err or not pdf_bytes:
            source_report["error"] = f"PDF fetch skipped: {pdf_err}"
            return source_report, updates, validation_errors

        pdf_hash = hashlib.sha256(pdf_bytes).hexdigest()
        existing_hash = (baseline.get("verification") or {}).get("source_pdf_hash")
        if existing_hash == pdf_hash:
            source_report["status"] = "unchanged"
            return source_report, updates, validation_errors

        extracted = extract_pdf_text(pdf_bytes)
        regex_meta = parse_dates_regex(extracted["text"])
        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

        # If PDF is scanned/unreadable, fall back to coaching triangulation (do not label Verified Official!)
        if extracted["needs_manual_ocr"]:
            tri = triangulate_from_coaching(exam_id, fetcher)
            source_report["triangulation_used"] = True
            source_report["triangulated_dates"] = tri["consensus"]["agreed_dates"][:12]
            proposed = copy.deepcopy(baseline)
            proposed["official_notification_pdf_url"] = top["url"]
            proposed["verification"] = {
                "status": "Triangulated Coaching Sources" if tri["consensus"]["consensus_reached"] else "Tentative Calendar",
                "last_checked_iso": now_iso,
                "source_pdf_hash": pdf_hash,
                "sources_checked": [{"name": "Official PDF (Scanned)", "url": top["url"]}] + tri["sources_checked"],
            }
            extraction_mode = "ocr-needed+triangulation"
        else:
            proposed = structure_with_gemini(extracted["text"], baseline, schema)
            extraction_mode = "gemini" if proposed else "regex-metadata"
            if not proposed:
                proposed = copy.deepcopy(baseline)
                proposed["official_notification_pdf_url"] = top["url"]
                if regex_meta["vacancies_approx"]:
                    proposed["vacancies_approx"] = regex_meta["vacancies_approx"]
                if regex_meta["min_age"] is not None:
                    proposed["eligibility"]["min_age"] = regex_meta["min_age"]
                if regex_meta["max_age_ur"] is not None:
                    proposed["eligibility"]["max_age_ur"] = regex_meta["max_age_ur"]
            proposed["verification"] = {
                "status": "Verified Official",
                "last_checked_iso": now_iso,
                "source_pdf_hash": pdf_hash,
                "sources_checked": [{"name": cfg["label"], "url": top["url"]}],
            }

        errs = validate_record(proposed, validator)
        if errs:
            validation_errors.append(
                {
                    "source": source_key,
                    "exam_id": exam_id,
                    "pdf_url": top["url"],
                    "errors": errs,
                }
            )
        else:
            updates.append(
                {
                    "source": source_key,
                    "exam_id": exam_id,
                    "pdf_title": top["title"],
                    "pdf_url": top["url"],
                    "pdf_sha256": pdf_hash,
                    "extraction_engine": extracted["engine"],
                    "structuring_mode": extraction_mode,
                    "needs_manual_ocr": extracted["needs_manual_ocr"],
                    "detected_dates_hint": regex_meta["dates_found"][:12],
                    "proposed_record": proposed,
                }
            )
    except Exception as exc:
        source_report["status"] = "error"
        source_report["error"] = f"{type(exc).__name__}: {exc}"

    return source_report, updates, validation_errors


def run_dry_run(validator: Any, baseline_by_id: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """Offline self-test verifying regex extraction, multi-source triangulation, schema pass, and rejection."""
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    sample_text = (
        "MPPSC State Service Exam 2027. Notification dated 24 December 2026. "
        "Apply online 26-12-2026 to 08-01-2027. 361 vacancies. Age limit: 21 to 40 years as on 01.01.2027."
    )
    parsed = parse_dates_regex(sample_text)
    assert "2026-12-26" in parsed["dates_found"], f"Expected 2026-12-26 in {parsed}"
    assert "2027-01-08" in parsed["dates_found"], f"Expected 2027-01-08 in {parsed}"
    assert parsed["vacancies_approx"] == 361, f"Expected 361 vacancies in {parsed}"
    assert parsed["min_age"] == 21 and parsed["max_age_ur"] == 40, f"Unexpected age: {parsed}"

    # Verify coaching triangulation consensus math
    tri_check = compute_triangulated_dates(
        {
            "Drishti IAS": ["2026-12-26", "2027-01-08", "2027-02-07"],
            "PSCNotes": ["2026-12-26", "2027-01-08", "2027-02-07", "2027-09-99"],
        }
    )
    assert tri_check["consensus_reached"] is True
    assert "2027-02-07" in tri_check["agreed_dates"]
    assert "2027-09-99" not in tri_check["agreed_dates"]

    valid_rec = copy.deepcopy(baseline_by_id["mppsc-sse"])
    valid_errors = validate_record(valid_rec, validator)
    assert not valid_errors, f"Baseline MPPSC record unexpectedly invalid: {valid_errors}"

    corrupt_rec = copy.deepcopy(baseline_by_id["upsc-cse"])
    corrupt_rec["important_dates"]["apply_end"] = "not-a-date"
    corrupt_rec["verification"]["status"] = "UnverifiedRumour"
    corrupt_errors = validate_record(corrupt_rec, validator)
    assert len(corrupt_errors) >= 2, f"Expected schema rejection, got: {corrupt_errors}"

    log.info(
        "Dry-run self-test PASSED: regex extracted %d dates, triangulation agreed on %d dates, "
        "valid record passed, corrupt record rejected with %d schema errors.",
        len(parsed["dates_found"]),
        len(tri_check["agreed_dates"]),
        len(corrupt_errors),
    )

    return {
        "last_run_iso": now_iso,
        "pipeline_status": "dry_run_ok",
        "gemini_enabled": bool(os.environ.get("GEMINI_API_KEY", "").strip()),
        "sources_checked": [
            {
                "source": key,
                "label": cfg["label"],
                "url": cfg["url"],
                "status": "skipped_dry_run",
                "method": "offline-selftest",
                "ssl_fallback_used": False,
                "pdf_links_found": 0,
                "triangulation_used": False,
                "triangulated_dates": [],
                "error": None,
            }
            for key, cfg in PORTAL_CONFIGS.items()
        ],
        "detected_updates": [],
        "validation_errors": [],
        "dry_run_checks": {
            "regex_dates_extracted": parsed["dates_found"],
            "regex_vacancies": parsed["vacancies_approx"],
            "triangulation_agreed_dates": tri_check["agreed_dates"],
            "valid_record_passed": True,
            "corrupt_record_rejected_errors": corrupt_errors,
        },
        "notes": "Offline dry-run completed successfully including coaching triangulation consensus checks.",
    }


def apply_staged_updates(validator: Any) -> int:
    """Merge schema-validated proposed_record entries from pending_updates.json into exams.json."""
    pending = load_json(PENDING_PATH)
    updates = pending.get("detected_updates") or []
    if not updates:
        log.info("No staged updates in pending_updates.json to apply.")
        return 0

    dataset = load_json(EXAMS_PATH)
    exams_list = dataset["exams"]
    index_by_id = {e["id"]: idx for idx, e in enumerate(exams_list)}

    applied = 0
    for item in updates:
        rec = item.get("proposed_record")
        if not rec:
            continue
        errs = validate_record(rec, validator)
        if errs:
            log.error("Refusing to apply invalid record %s: %s", item.get("exam_id"), errs)
            return 1
        eid = rec["id"]
        if eid in index_by_id:
            exams_list[index_by_id[eid]] = rec
        else:
            exams_list.append(rec)
        applied += 1

    dataset["last_updated_iso"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    EXAMS_PATH.write_text(json.dumps(dataset, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    pending["detected_updates"] = []
    pending["pipeline_status"] = "applied"
    PENDING_PATH.write_text(json.dumps(pending, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    log.info("Applied %d validated exam updates into %s.", applied, EXAMS_PATH)
    return 0


def write_pending_payload(payload: dict[str, Any]) -> None:
    PENDING_PATH.parent.mkdir(parents=True, exist_ok=True)
    PENDING_PATH.write_text(json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="BharatExamHub semi-weekly exam sync pipeline")
    parser.add_argument("--dry-run", action="store_true", help="Run offline regex + triangulation + schema self-test")
    parser.add_argument("--sources", type=str, default="", help="Comma-separated source keys to check")
    parser.add_argument("--apply-staged", action="store_true", help="Merge validated pending_updates.json entries into exams.json")
    args = parser.parse_args()

    schema = load_json(SCHEMA_PATH)
    validator = build_validator(SCHEMA_PATH)

    if args.apply_staged:
        return apply_staged_updates(validator)

    dataset = load_json(EXAMS_PATH)
    baseline_by_id = {exam["id"]: exam for exam in dataset.get("exams", [])}

    if args.dry_run:
        report = run_dry_run(validator, baseline_by_id)
        write_pending_payload(report)
        return 0

    selected_keys = (
        [k.strip() for k in args.sources.split(",") if k.strip() in PORTAL_CONFIGS]
        if args.sources
        else list(PORTAL_CONFIGS.keys())
    )
    if not selected_keys:
        log.error("No valid portal sources matched '%s'. Available: %s", args.sources, list(PORTAL_CONFIGS.keys()))
        return 1

    fetcher = ResilientFetcher()
    sources_checked: list[dict[str, Any]] = []
    detected_updates: list[dict[str, Any]] = []
    validation_errors: list[dict[str, Any]] = []

    for key in selected_keys:
        log.info("Checking portal source: %s (%s)", key, PORTAL_CONFIGS[key]["url"])
        report, updates, errs = scrape_portal(
            key, PORTAL_CONFIGS[key], fetcher, baseline_by_id, schema, validator
        )
        sources_checked.append(report)
        detected_updates.extend(updates)
        validation_errors.extend(errs)
        log.info(
            "  -> %s (pdfs=%d, tri=%s, updates=%d, err=%s)",
            report["status"],
            report["pdf_links_found"],
            report["triangulation_used"],
            len(updates),
            report["error"],
        )

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    any_ok = any(s["status"] in ("ok", "unchanged") or s["triangulation_used"] for s in sources_checked)
    payload = {
        "last_run_iso": now_iso,
        "pipeline_status": "updates_staged" if detected_updates else ("completed" if any_ok else "degraded_no_reach"),
        "gemini_enabled": bool(os.environ.get("GEMINI_API_KEY", "").strip()),
        "sources_checked": sources_checked,
        "detected_updates": detected_updates,
        "validation_errors": validation_errors,
        "notes": "Review detected_updates diff carefully. Merge PR to trigger live GitHub Pages deployment.",
    }
    write_pending_payload(payload)
    log.info(
        "Pipeline finished: %d sources checked, %d updates staged, %d validation rejections.",
        len(sources_checked),
        len(detected_updates),
        len(validation_errors),
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
