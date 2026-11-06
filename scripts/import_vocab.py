#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
一键导入并替换 1000 考研核心词库
用法：
  python3 scripts/import_vocab.py my_words.json
  python3 scripts/import_vocab.py my_words.txt
  python3 scripts/import_vocab.py my_words.csv
"""

import sys
import os
import json
import csv
import re

TARGET_JSON_PATH = os.path.join(os.path.dirname(__file__), "..", "src", "data", "kaoyan1000Words.json")

def clean_str(val):
    return str(val).strip() if val is not None else ""

def load_input_file(filepath):
    if not os.path.exists(filepath):
        print(f"❌ 找不到文件: {filepath}")
        sys.exit(1)

    ext = os.path.splitext(filepath)[1].lower()
    items = []

    if ext == ".json":
        with open(filepath, "r", encoding="utf-8") as f:
            data = json.load(f)
            if isinstance(data, list):
                items = data
            elif isinstance(data, dict) and "words" in data:
                items = data["words"]
            else:
                print("❌ JSON 格式不符合要求（需为数组）")
                sys.exit(1)

    elif ext in [".txt"]:
        with open(filepath, "r", encoding="utf-8") as f:
            lines = f.readlines()
        for idx, line in enumerate(lines):
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            # 支持: word 或者 word,meaning 或 word\tmeaning
            parts = re.split(r"[\t,]", line, maxsplit=2)
            word = parts[0].strip()
            meaning = parts[1].strip() if len(parts) > 1 else ""
            items.append({
                "word": word,
                "meaning": meaning,
            })

    elif ext in [".csv"]:
        with open(filepath, "r", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                word = row.get("word") or row.get("单词") or ""
                if word:
                    items.append({
                        "word": word.strip(),
                        "phonetic": row.get("phonetic") or row.get("音标") or "",
                        "meaning": row.get("meaning") or row.get("释义") or row.get("词性及释义") or "",
                        "example": row.get("example") or row.get("例句") or row.get("真题例句") or "",
                        "frequency": row.get("frequency") or row.get("考频") or 50,
                        "level": row.get("level") or row.get("等级") or "B",
                        "category": row.get("category") or row.get("类别") or "core",
                        "exam_years": row.get("exam_years") or row.get("考察年份") or "2015,2018,2022",
                    })

    return items

def standardize_vocab(raw_items):
    standardized = []
    seen = set()

    for item in raw_items:
        word = clean_str(item.get("word")).lower()
        if not word or word in seen:
            continue
        seen.add(word)

        phonetic = clean_str(item.get("phonetic")) or f"/{word}/"
        if not phonetic.startswith("/"):
            phonetic = f"/{phonetic}/"

        meaning = clean_str(item.get("meaning")) or "常见核心考研考点释义"
        example = clean_str(item.get("example")) or f"This is an illustrative context for {word} in academic readings."
        
        try:
            freq = int(item.get("frequency") or 50)
        except:
            freq = 50

        level = clean_str(item.get("level")) or "B"
        if level not in ["A", "B", "C"]:
            level = "B"

        cat = clean_str(item.get("category")).lower()
        if cat not in ["polymeaning", "academic", "core"]:
            if "熟词僻义" in meaning:
                cat = "polymeaning"
            else:
                cat = "core"

        years = clean_str(item.get("exam_years")) or "2015,2018,2022"

        standardized.append({
            "word": word,
            "phonetic": phonetic,
            "meaning": meaning,
            "example": example,
            "frequency": freq,
            "level": level,
            "category": cat,
            "exam_years": years
        })

    return standardized

def main():
    if len(sys.argv) < 2 or sys.argv[1] in ["-h", "--help"]:
        print("用法: python3 scripts/import_vocab.py <你的词汇文件.json/.txt/.csv>")
        print("支持格式:")
        print("  1. JSON 数组: [{\"word\": \"...\", \"meaning\": \"...\"}, ...]")
        print("  2. TXT 纯文本: 每行一个单词，或 word,meaning")
        print("  3. CSV 文件: 包含 word/单词、meaning/释义等表头")
        sys.exit(0)

    input_file = sys.argv[1]
    raw_items = load_input_file(input_file)
    print(f"📖 读取到原始词条: {len(raw_items)} 条")

    standardized = standardize_vocab(raw_items)
    print(f"✨ 去重与标准化后: {len(standardized)} 条")

    # 写入目标 JSON
    with open(TARGET_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(standardized, f, ensure_ascii=False, indent=2)

    print(f"✅ 成功写入网站词库: {os.path.relpath(TARGET_JSON_PATH)}")
    print("🚀 建议执行: npm run build && git commit -am 'feat: update 1000 vocab' && git push")

if __name__ == "__main__":
    main()
