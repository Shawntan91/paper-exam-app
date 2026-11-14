#!/usr/bin/env python3
"""
Validate exam JSON files for broken LaTeX delimiters, control characters, and truncated formulas.
"""
import json
import re
import sys
from pathlib import Path

DATA_FILES = [
    "src/data/suda858Exams.json",
]

def validate_file(path: Path) -> list[str]:
    errors = []
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)

    for exam in data:
        eid = exam.get("id", "unknown")
        for idx, q in enumerate(exam.get("questions", []), 1):
            qnum = q.get("number", idx)
            fields = [
                ("content", q.get("content", "")),
                ("explanation", q.get("explanation", "")),
            ]
            opts = q.get("options", {})
            if isinstance(opts, dict):
                for k, v in opts.items():
                    fields.append((f"option[{k}]", v))
            elif isinstance(opts, list):
                for i, v in enumerate(opts):
                    fields.append((f"option[{i}]", v))

            for fname, text in fields:
                if not isinstance(text, str):
                    continue
                cleaned = text.replace("\\$", "")
                if cleaned.count("$") % 2 != 0:
                    errors.append(f"{path.name} [{eid} Q{qnum} {fname}]: Odd number of '$' delimiters -> {text!r}")
                for m in re.finditer(r"\$([^$]*)\$", cleaned):
                    math = m.group(1)
                    if any(c in math for c in ["\n", "\t", "\r", "\b", "\f"]):
                        errors.append(f"{path.name} [{eid} Q{qnum} {fname}]: Control char inside math -> {math!r}")
                if re.search(r"[\x00-\x09\x0b-\x1f]", text):
                    errors.append(f"{path.name} [{eid} Q{qnum} {fname}]: Illegal ASCII control char -> {text!r}")
    return errors

def main():
    all_errors = []
    for rel in DATA_FILES:
        p = Path(rel)
        if p.exists():
            all_errors.extend(validate_file(p))
    if all_errors:
        print(f"Found {len(all_errors)} validation error(s):", file=sys.stderr)
        for err in all_errors:
            print("  -", err, file=sys.stderr)
        sys.exit(1)
    print("All exam data files passed LaTeX & control character validation.")

if __name__ == "__main__":
    main()
