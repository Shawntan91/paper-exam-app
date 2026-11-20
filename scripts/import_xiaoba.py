#!/usr/bin/env python3
"""Parse 27肖秀荣8套卷 (xiaoba) OCR JSONs into src/data/xiaobaExams.json."""

import json
import re
from pathlib import Path

Q_OCR_PATH = Path("/Users/chenglianyu/.gemini/antigravity/brain/50bdf8eb-ea76-4079-929a-e7c4c11bfce4/scratch/xiaoba_questions_ocr.json")
A_OCR_PATH = Path("/Users/chenglianyu/.gemini/antigravity/brain/50bdf8eb-ea76-4079-929a-e7c4c11bfce4/scratch/xiaoba_answers_ocr.json")
OUT_PATH = Path("/Users/chenglianyu/Desktop/paperexam/src/data/xiaobaExams.json")

# Page ranges (1-indexed inclusive)
Q_RANGES = [
    (1, 10),
    (11, 20),
    (21, 31),
    (32, 41),
    (42, 51),
    (52, 62),
    (63, 72),
    (73, 82),
]

A_RANGES = [
    (1, 11),
    (12, 22),
    (23, 34),
    (35, 45),
    (46, 55),
    (56, 66),
    (67, 77),
    (78, 86),
]

CN_NUMS = ["一", "二", "三", "四", "五", "六", "七", "八"]


def clean_header_lines(text: str) -> list[str]:
    lines = []
    for raw in text.split("\n"):
        line = raw.strip()
        if not line:
            continue
        # Skip running headers/footers
        if re.search(r"2027\s*考研政治冲刺\s*8\s*套卷", line):
            continue
        if re.match(r"^[•·\s\dIJOQ]*考研政治冲刺8套卷", line):
            continue
        if re.match(r"^号研政治冲刺8套卷", line):
            continue
        if re.match(r"^\d+$", line) and int(line) > 33:
            # likely a page number
            continue
        lines.append(line)
    return lines


def parse_questions_for_set(pages: list[dict], start_pg: int, end_pg: int) -> dict[int, dict]:
    all_lines = []
    for p in pages:
        if start_pg <= p["page"] <= end_pg:
            all_lines.extend(clean_header_lines(p["text"]))

    # Stop at 三、材料分析题 if present
    filtered_lines = []
    for line in all_lines:
        if re.match(r"^三[、.]\s*材料分析题", line):
            break
        if re.match(r"^(一|二)[、.]\s*(单|多)项选择题", line):
            continue
        if "下列每小题给出的四个选项中" in line or "至少有两个选项是符合题目要求的" in line or "多选或少选均不得分" in line or "只有一个选项是最符合题目要求的" in line:
            continue
        filtered_lines.append(line)

    # Split into question blocks 1..33
    q_blocks: dict[int, list[str]] = {}
    cur_num = None
    expected_next = 1

    for line in filtered_lines:
        # Normalize common OCR typos on question numbers
        norm_line = re.sub(r"^I(\d)\s*[.、．]", r"1\1.", line)
        norm_line = re.sub(r"^：\s*社会主义改革开放理论", "22. 社会主义改革开放理论", norm_line)
        norm_line = re.sub(r"^7\s*[.、．]\s*科技装备强是农业强国的重要特征", "17. 科技装备强是农业强国的重要特征", norm_line)
        norm_line = re.sub(r"^\.\s*某资本家经营的企业原工作时间", "4. 某资本家经营的企业原工作时间", norm_line)
        m = re.match(r"^(\d{1,2})\s*[.、．,，。:：]\s*(.*)$", norm_line)
        if m:
            num = int(m.group(1))
            if expected_next <= num <= min(33, expected_next + 2):
                cur_num = num
                expected_next = num + 1
                q_blocks[cur_num] = [m.group(2)] if m.group(2) else []
                continue
        if cur_num is not None:
            q_blocks[cur_num].append(norm_line)

    parsed = {}
    for num, lines in q_blocks.items():
        # Find options A, B, C, D
        stem_lines = []
        options = {}
        cur_opt = None
        for line in lines:
            # Check if line starts with A. / B. / C. / D. (or A、 etc.)
            om = re.match(r"^([ABCD])\s*[.、．]\s*(.*)$", line)
            if om:
                cur_opt = om.group(1)
                options[cur_opt] = om.group(2).strip()
            else:
                if cur_opt is None:
                    stem_lines.append(line)
                else:
                    options[cur_opt] = (options[cur_opt] + " " + line).strip()

        # Handle inline options if any (e.g. A. xxx B. xxx)
        if len(options) < 4:
            full_text = "\n".join(lines)
            parts = re.split(r"(?:^|\s)([ABCD])\s*[.、．]\s*", full_text)
            if len(parts) >= 9:
                stem_text = parts[0].strip()
                new_opts = {}
                for i in range(1, len(parts) - 1, 2):
                    k = parts[i]
                    v = parts[i + 1].strip()
                    if k in "ABCD" and k not in new_opts:
                        new_opts[k] = re.sub(r"\s+", " ", v)
                if len(new_opts) == 4:
                    stem_lines = [stem_text]
                    options = new_opts

        stem = "".join(stem_lines).strip()
        # Clean up extra spaces in Chinese text
        stem = re.sub(r"\s+", " ", stem)
        for k in list(options.keys()):
            options[k] = re.sub(r"\s+", " ", options[k]).strip()

        parsed[num] = {
            "content": stem,
            "options": options,
        }
    return parsed


def parse_answers_for_set(pages: list[dict], start_pg: int, end_pg: int) -> dict[int, dict]:
    all_lines = []
    for p in pages:
        if start_pg <= p["page"] <= end_pg:
            all_lines.extend(clean_header_lines(p["text"]))

    # Parse 答案速查 table as fallback
    quick_ans: dict[int, str] = {}
    in_quick = False
    cur_q_num = None
    for line in all_lines:
        if "答案速" in line:
            in_quick = True
            continue
        if in_quick:
            if re.match(r"^1\s*[.、．,，。:：]?\s*答", line):
                break
            if re.match(r"^\d{1,2}$", line):
                n = int(line)
                if 1 <= n <= 33:
                    cur_q_num = n
            elif re.match(r"^[ABCD]{1,4}$", line) and cur_q_num is not None:
                quick_ans[cur_q_num] = line
                cur_q_num = None
            else:
                for qn_s, ans_s in re.findall(r"(\d{1,2})\s+([ABCD]{1,4})", line):
                    qn = int(qn_s)
                    if 1 <= qn <= 33:
                        quick_ans[qn] = ans_s
                tail_m = re.search(r"(\d{1,2})$", line)
                if tail_m and 1 <= int(tail_m.group(1)) <= 33:
                    cur_q_num = int(tail_m.group(1))

    # Find detailed explanations: starts with "1. 答案" or "1.答案"
    # Stop at "三、材料分析题"
    detail_lines = []
    in_details = False
    for line in all_lines:
        if re.match(r"^三[、.]\s*材料分析题", line):
            break
        if not in_details:
            if re.match(r"^1\s*[.、．,，。:：]?\s*答[案秦索菜]", line):
                in_details = True
                detail_lines.append(line)
        else:
            if re.match(r"^二[、.]\s*多项选择题", line):
                continue
            detail_lines.append(line)

    # Split into question blocks 1..33
    a_blocks: dict[int, list[str]] = {}
    cur_num = None
    expected_next = 1
    for line in detail_lines:
        m = re.match(r"^(\d{1,2})\s*[.、．,，。:：]?\s*答[案秦索菜]\s*[:：]?\s*([ABCD]+)?(.*)$", line)
        if m:
            num = int(m.group(1))
            if expected_next <= num <= min(33, expected_next + 2):
                cur_num = num
                expected_next = num + 1
                a_blocks[cur_num] = [line]
                continue
        if cur_num is not None:
            a_blocks[cur_num].append(line)

    parsed = {}
    for num in range(1, 34):
        lines = a_blocks.get(num, [])
        ans = ""
        exp = ""
        if lines:
            first = lines[0]
            m = re.match(r"^\d{1,2}\s*[.、．,，。:：]?\s*答[案秦索菜]\s*[:：]?\s*([ABCD]+)", first)
            ans = m.group(1) if m else ""
            exp_lines = []
            rest_first = re.sub(r"^\d{1,2}\s*[.、．,，。:：]?\s*答[案秦索菜]\s*[:：]?\s*[ABCD]*\s*", "", first).strip()
            if rest_first:
                exp_lines.append(rest_first)
            for l in lines[1:]:
                exp_lines.append(l)
            exp = "".join(exp_lines).strip()
            exp = re.sub(r"^简析\s*[:：]?\s*", "", exp)
        if not ans and num in quick_ans:
            ans = quick_ans[num]
        parsed[num] = {
            "officialAnswer": ans,
            "explanation": exp,
        }
    return parsed


def main():
    q_pages = json.loads(Q_OCR_PATH.read_text(encoding="utf-8"))
    a_pages = json.loads(A_OCR_PATH.read_text(encoding="utf-8"))

    exams = []
    for idx in range(8):
        set_num = idx + 1
        q_start, q_end = Q_RANGES[idx]
        a_start, a_end = A_RANGES[idx]

        q_map = parse_questions_for_set(q_pages, q_start, q_end)
        a_map = parse_answers_for_set(a_pages, a_start, a_end)

        questions = []
        missing_q = []
        missing_opt = []
        missing_a = []
        for num in range(1, 34):
            q_data = q_map.get(num, {})
            a_data = a_map.get(num, {})
            if not q_data.get("content"):
                missing_q.append(num)
            opts = q_data.get("options", {})
            if len(opts) != 4:
                missing_opt.append((num, list(opts.keys())))
            ans = a_data.get("officialAnswer", "")
            if not ans:
                missing_a.append(num)

            q_type = "single_choice" if num <= 16 else "multiple_choice"
            points = 1 if num <= 16 else 2

            questions.append({
                "id": f"xiaoba-set{set_num}-q{num}",
                "number": num,
                "type": q_type,
                "points": points,
                "content": q_data.get("content", ""),
                "options": opts,
                "officialAnswer": ans,
                "explanation": a_data.get("explanation", ""),
            })

        print(f"Set {set_num}: {len(questions)} qs | missing_q={missing_q} | missing_opt={missing_opt} | missing_a={missing_a}")

        exams.append({
            "id": f"xiaoba-set-{set_num}",
            "setNum": set_num,
            "title": f"2027 考研政治肖秀荣冲刺8套卷（第{CN_NUMS[idx]}套）选择题及答案",
            "questionCount": 33,
            "singleChoiceCount": 16,
            "multiChoiceCount": 17,
            "totalPoints": 50,
            "questions": questions,
        })

    OUT_PATH.write_text(json.dumps(exams, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_PATH}")


if __name__ == "__main__":
    main()
