#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
将 /Users/chenglianyu/Desktop/858选择题导入文件/ 中的最新预测/仿真选择题（答案均衡版）
导入并合并至 src/data/suda858Exams.json，保持与现有题库结构、解析渲染完全一致。
"""

import json
import os
import re

IMPORT_DIR = "/Users/chenglianyu/Desktop/858选择题导入文件"
TARGET_JSON = os.path.join(os.path.dirname(__file__), "..", "src", "data", "suda858Exams.json")

SOURCES = [
    {
        "md": os.path.join(IMPORT_DIR, "2027-858-Muse版预测卷_选择题60题_答案均衡版.md"),
        "ans": os.path.join(IMPORT_DIR, "2027-858-Muse版预测卷_选择题60题_答案均衡版_答案.txt"),
        "sets": {
            "A": {
                "id": "suda858-muse-a",
                "title": "苏州大学858材料学2027 Muse版预测卷（A卷）",
                "subtitle": "2027 Muse版预测卷 A卷 · 答案均衡版 · 共 30 题 · 满分 60 分",
                "focus": "结合键电负性、晶体学基础、缺陷扩散、相图相变与力学功能性质",
            },
            "B": {
                "id": "suda858-muse-b",
                "title": "苏州大学858材料学2027 Muse版预测卷（B卷）",
                "subtitle": "2027 Muse版预测卷 B卷 · 答案均衡版 · 共 30 题 · 满分 60 分",
                "focus": "能带导体绝缘体、滑移系与位错强化、铁碳相图与高分子聚集态",
            },
        },
    },
    {
        "md": os.path.join(IMPORT_DIR, "2027-858-第一套仿真卷_选择题60题_答案均衡版.md"),
        "ans": os.path.join(IMPORT_DIR, "2027-858-第一套仿真卷_选择题60题_答案均衡版_答案.txt"),
        "sets": {
            "A": {
                "id": "suda858-sim1-a",
                "title": "苏州大学858材料学2027第一套仿真押题卷（A卷）",
                "subtitle": "2027 第一套仿真押题卷 A卷 · 答案均衡版 · 共 30 题 · 满分 60 分",
                "focus": "四要素与结合键势能曲线、晶体缺陷、非晶高分子与光学热学性能",
            },
            "B": {
                "id": "suda858-sim1-b",
                "title": "苏州大学858材料学2027第一套仿真押题卷（B卷）",
                "subtitle": "2027 第一套仿真押题卷 B卷 · 答案均衡版 · 共 30 题 · 满分 60 分",
                "focus": "能级杂化与晶体密堆积、固相反应烧结、相变过冷与形变再结晶",
            },
        },
    },
]


def load_answer_txt(path: str):
    ans_map = {}
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            m = re.match(r"^\s*(\d+)\.\s*([A-D])\s*$", line.strip())
            if m:
                ans_map[int(m.group(1))] = m.group(2)
    return ans_map


def parse_md_file(md_path: str, ans_path: str, set_configs: dict):
    with open(md_path, "r", encoding="utf-8") as f:
        text = f.read()

    txt_answers = load_answer_txt(ans_path)
    assert len(txt_answers) == 60, f"Expected 60 answers in {ans_path}, got {len(txt_answers)}"

    # Split into question blocks starting with "### A1." / "### B1." ...
    q_blocks = re.split(r"(?=^### [AB]\d+\.\s*)", text, flags=re.MULTILINE)
    parsed_by_paper = {"A": [], "B": []}

    for block in q_blocks:
        header_m = re.match(r"^### ([AB])(\d+)\.\s*(.+)$", block, flags=re.MULTILINE)
        if not header_m:
            continue

        paper_letter = header_m.group(1)  # "A" or "B"
        local_num = int(header_m.group(2))  # 1..30
        global_num = local_num if paper_letter == "A" else 30 + local_num

        # Trim trailing section headers or horizontal rules
        body = block[header_m.end():]
        body = re.split(r"\n##\s+二、|\n---\s*(?:\n|$)", body, maxsplit=1)[0].strip()

        stem_first_line = header_m.group(3).strip()

        # Extract考点 if present
        topic_m = re.search(r"^- \*\*考点\*\*[：:]\s*(.+)$", body, flags=re.MULTILINE)
        topic = topic_m.group(1).strip() if topic_m else ""

        # Find options block: A. ... B. ... C. ... D. ... before **答案：X**
        ans_m = re.search(r"^\*\*答案[：:]\s*([A-D])\*\*", body, flags=re.MULTILINE)
        assert ans_m, f"Missing answer in {md_path} {paper_letter}{local_num}"
        ans = ans_m.group(1).strip()
        assert txt_answers[global_num] == ans, (
            f"Answer mismatch in {md_path} {paper_letter}{local_num} (global {global_num}): "
            f"md={ans}, txt={txt_answers[global_num]}"
        )

        before_ans = body[:ans_m.start()].strip()
        # Check if stem spans multiple lines before options A.
        opt_start_m = re.search(r"^A\.\s+", before_ans, flags=re.MULTILINE)
        assert opt_start_m, f"Missing option A in {md_path} {paper_letter}{local_num}"

        pre_opt = before_ans[:opt_start_m.start()].strip()
        extra_stem_lines = [
            ln.strip()
            for ln in pre_opt.splitlines()
            if ln.strip() and not re.match(r"^- \*\*考点\*\*", ln.strip())
        ]
        content = stem_first_line
        if extra_stem_lines:
            content = content + "\n" + "\n".join(extra_stem_lines)

        opts_text = before_ans[opt_start_m.start():].strip()
        opt_matches = list(re.finditer(r"^([A-D])\.\s+(.*?)(?=^[A-D]\.\s+|\Z)", opts_text, flags=re.MULTILINE | re.DOTALL))
        assert len(opt_matches) == 4, f"Expected 4 options in {md_path} {paper_letter}{local_num}, got {len(opt_matches)}"
        options = {m.group(1): m.group(2).strip() for m in opt_matches}

        # Extract explanation section after **答案：X**
        after_ans = body[ans_m.end():].strip()
        # Clean up formatting slightly so MathText renders cleanly
        after_ans_lines = []
        for ln in after_ans.splitlines():
            stripped = ln.rstrip()
            if stripped == "**解析：**" or stripped == "**解析:**":
                after_ans_lines.append("**【深度解析】**")
            elif stripped.startswith("**易错提醒：**"):
                after_ans_lines.append("**【易错提醒】** " + stripped.replace("**易错提醒：**", "").strip())
            elif stripped.startswith("**命题依据：**"):
                after_ans_lines.append("**【命题依据】** " + stripped.replace("**命题依据：**", "").strip())
            elif stripped.startswith("**难度 / 预测：**"):
                after_ans_lines.append("**【难度 / 预测】** " + stripped.replace("**难度 / 预测：**", "").strip())
            else:
                after_ans_lines.append(stripped)

        header_lines = [f"【参考答案】 {ans}"]
        if topic:
            header_lines.append(f"【核心考点】 {topic}")
        explanation = "\n".join(header_lines + after_ans_lines).strip()

        set_id = set_configs[paper_letter]["id"]
        parsed_by_paper[paper_letter].append({
            "id": f"{set_id}-q{local_num}",
            "number": local_num,
            "type": "single_choice",
            "points": 2,
            "content": content,
            "options": options,
            "officialAnswer": ans,
            "verifiedAnswer": ans,
            "explanation": explanation,
        })

    result_exams = []
    for paper_letter in ["A", "B"]:
        cfg = set_configs[paper_letter]
        qs = parsed_by_paper[paper_letter]
        assert len(qs) == 30, f"Expected 30 questions in {cfg['id']}, got {len(qs)}"
        result_exams.append({
            "id": cfg["id"],
            "examType": "mock",
            "title": cfg["title"],
            "subtitle": cfg["subtitle"],
            "category": "suda858_ext",
            "subject": "858材料学",
            "questionCount": len(qs),
            "singleChoiceCount": len(qs),
            "multiChoiceCount": 0,
            "totalPoints": len(qs) * 2,
            "hasOfficialAnswers": True,
            "questions": qs,
        })
    return result_exams


def main():
    new_exams = []
    for src in SOURCES:
        exams = parse_md_file(src["md"], src["ans"], src["sets"])
        new_exams.extend(exams)
        for ex in exams:
            print(f"Parsed {ex['id']} ({ex['title']}): {ex['questionCount']} questions, {ex['totalPoints']} points")

    with open(TARGET_JSON, "r", encoding="utf-8") as f:
        existing_exams = json.load(f)

    new_ids = {ex["id"] for ex in new_exams}
    preserved_exams = [ex for ex in existing_exams if ex.get("id") not in new_ids]

    # Place new mock exams right after mock-2027 (or sprint-6) and before real exams cleanly, or keep order clean:
    # Existing order: 10 real exams, 2 mock-100, 6 sprint exams. Let's append new_exams cleanly.
    merged_exams = preserved_exams + new_exams

    with open(TARGET_JSON, "w", encoding="utf-8") as f:
        json.dump(merged_exams, f, ensure_ascii=False, indent=2)

    total_q = sum(ex.get("questionCount", len(ex.get("questions", []))) for ex in merged_exams)
    print(f"\nUpdated {os.path.relpath(TARGET_JSON)}: {len(merged_exams)} exams, {total_q} total questions.")


if __name__ == "__main__":
    main()
