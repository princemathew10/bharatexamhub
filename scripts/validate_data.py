#!/usr/bin/env python3
"""Validate BharatExamHub exam dataset and staged PR updates against exam.schema.json."""

from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

REPO_ROOT = Path(__file__).resolve().parent.parent
SCHEMA_PATH = REPO_ROOT / "schemas" / "exam.schema.json"
EXAMS_PATH = REPO_ROOT / "public" / "data" / "exams.json"
PENDING_PATH = REPO_ROOT / "public" / "data" / "pending_updates.json"

MIN_EXPECTED_EXAMS = 110


def load_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def build_validator(schema_path: Path = SCHEMA_PATH) -> Draft202012Validator:
    schema = load_json(schema_path)
    Draft202012Validator.check_schema(schema)
    return Draft202012Validator(schema, format_checker=FormatChecker())


def check_chronology(exam: dict) -> list[str]:
    errors: list[str] = []
    dates = exam.get("important_dates") or {}
    apply_start = dates.get("apply_start")
    apply_end = dates.get("apply_end")
    prelims = dates.get("prelims_date")
    exam_end = dates.get("exam_end_date")
    mains = dates.get("mains_date")

    def parse(d: str | None) -> date | None:
        if not d:
            return None
        return date.fromisoformat(d)

    s_dt, e_dt, p_dt, pe_dt, m_dt = (
        parse(apply_start),
        parse(apply_end),
        parse(prelims),
        parse(exam_end),
        parse(mains),
    )
    if s_dt and e_dt and s_dt > e_dt:
        errors.append(f"{exam.get('id')}: apply_start ({apply_start}) > apply_end ({apply_end})")
    if e_dt and p_dt and e_dt > p_dt:
        errors.append(f"{exam.get('id')}: apply_end ({apply_end}) > prelims_date ({prelims})")
    if p_dt and pe_dt and p_dt > pe_dt:
        errors.append(f"{exam.get('id')}: prelims_date ({prelims}) > exam_end_date ({exam_end})")
    if p_dt and m_dt and p_dt > m_dt:
        errors.append(f"{exam.get('id')}: prelims_date ({prelims}) > mains_date ({mains})")
    return errors


def validate_record(record: dict, validator: Draft202012Validator) -> list[str]:
    messages: list[str] = []
    for err in sorted(validator.iter_errors(record), key=lambda e: list(e.absolute_path)):
        path_str = ".".join(str(p) for p in err.absolute_path) or "<root>"
        messages.append(f"{path_str}: {err.message}")
    if not messages:
        messages.extend(check_chronology(record))
    return messages


def main() -> int:
    validator = build_validator()
    all_errors: list[str] = []

    if not EXAMS_PATH.exists():
        print(f"ERROR: Missing dataset file at {EXAMS_PATH}", file=sys.stderr)
        return 1

    payload = load_json(EXAMS_PATH)
    exams = payload.get("exams")
    if not isinstance(exams, list):
        print("ERROR: exams.json must contain a top-level 'exams' array.", file=sys.stderr)
        return 1

    if len(exams) < MIN_EXPECTED_EXAMS:
        all_errors.append(
            f"exams.json has {len(exams)} records; expected at least {MIN_EXPECTED_EXAMS}."
        )

    seen_ids: set[str] = set()
    for idx, exam in enumerate(exams):
        eid = exam.get("id", f"<index-{idx}>")
        if eid in seen_ids:
            all_errors.append(f"Duplicate exam id detected: '{eid}'")
        seen_ids.add(eid)
        for msg in validate_record(exam, validator):
            all_errors.append(f"exams[{idx}] ({eid}): {msg}")

    # Validate any staged proposed_record entries in pending_updates.json
    if PENDING_PATH.exists():
        pending = load_json(PENDING_PATH)
        detected = pending.get("detected_updates") or []
        for idx, item in enumerate(detected):
            proposed = item.get("proposed_record")
            if proposed is not None:
                eid = item.get("exam_id", f"<pending-{idx}>")
                for msg in validate_record(proposed, validator):
                    all_errors.append(f"pending_updates.detected_updates[{idx}] ({eid}): {msg}")

    if all_errors:
        print(f"VALIDATION FAILED ({len(all_errors)} errors):", file=sys.stderr)
        for err in all_errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    from collections import Counter
    status_counts = Counter((e.get("verification") or {}).get("status", "Unknown") for e in exams)
    summary = ", ".join(f"{k}: {v}" for k, v in sorted(status_counts.items()))
    print(f"OK: {len(exams)} exams validated against {SCHEMA_PATH.name} ({summary}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
