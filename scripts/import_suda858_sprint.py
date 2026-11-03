import re
import json
import os

MD_PATH = "/Users/chenglianyu/Desktop/苏大858材料学/858冲刺预测卷与扫描件/苏州大学858材料学_冲刺预测卷选择题汇总.md"
TARGET_JSON = os.path.join(os.path.dirname(__file__), "..", "src", "data", "suda858Exams.json")
RAW_MD_DEST = os.path.join(os.path.dirname(__file__), "..", "src", "data", "raw-suda858-sprint-mock.md")

with open(MD_PATH, "r", encoding="utf-8") as f:
    text = f.read()

# Copy raw md to src/data for source preservation
with open(RAW_MD_DEST, "w", encoding="utf-8") as f:
    f.write(text)

chinese_nums = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6}

# Match volume headers
vol_pattern = re.compile(r'## 苏州大学 2027 年硕士学位研究生入学考试预测卷（([一二三四五六])）')
vol_matches = list(vol_pattern.finditer(text))

new_exams = []

for i, m in enumerate(vol_matches):
    vol_char = m.group(1)
    vol_num = chinese_nums[vol_char]
    exam_id = f"suda858-sprint-{vol_num}"
    
    start_pos = m.start()
    end_pos = vol_matches[i+1].start() if i+1 < len(vol_matches) else len(text)
    vol_text = text[start_pos:end_pos]
    
    # Split by questions
    # Question format:
    # ### 第 1 题. 反映电子自旋方向的是（ ）。
    # - A、主量子数
    # - B、角量子数
    # - C、磁量子数
    # - D、自旋角量子数
    # > **【参考答案】**：`D`  
    # > **【逐项深度辨析】**：
    # > - **A 选项**：...
    
    q_pattern = re.compile(
        r'### 第\s*(\d+)\s*题\.\s*(.*?)\n'
        r'-\s*A[、.](.*?)\n'
        r'-\s*B[、.](.*?)\n'
        r'-\s*C[、.](.*?)\n'
        r'-\s*D[、.](.*?)\n\n'
        r'>\s*\*\*【参考答案】\*\*[：:\s]*`?([A-D])`?[^\n]*\n'
        r'>\s*\*\*【逐项深度辨析】\*\*[：:\s]*\n?(.*?)'
        r'(?=\n---\n|\n### 第|\n## 苏州大学|\Z)',
        re.DOTALL
    )
    
    q_matches = list(q_pattern.finditer(vol_text))
    questions = []
    
    for qm in q_matches:
        q_num = int(qm.group(1))
        content = qm.group(2).strip()
        opt_a = qm.group(3).strip()
        opt_b = qm.group(4).strip()
        opt_c = qm.group(5).strip()
        opt_d = qm.group(6).strip()
        ans = qm.group(7).strip()
        analysis_raw = qm.group(8).strip()
        
        # Clean analysis: remove blockquote prefixes '> ' and format cleanly
        clean_analysis_lines = []
        for line in analysis_raw.split('\n'):
            cleaned = re.sub(r'^>\s*', '', line).strip()
            if cleaned:
                clean_analysis_lines.append(cleaned)
        analysis_text = '\n'.join(clean_analysis_lines)
        
        explanation = f"【参考答案】：{ans}\n【逐项深度辨析】：\n{analysis_text}"
        
        q_obj = {
            "id": f"{exam_id}-q{q_num}",
            "number": q_num,
            "type": "single_choice",
            "points": 2,
            "content": content,
            "options": {
                "A": opt_a,
                "B": opt_b,
                "C": opt_c,
                "D": opt_d
            },
            "officialAnswer": ans,
            "verifiedAnswer": ans,
            "explanation": explanation
        }
        questions.append(q_obj)
        
    q_count = len(questions)
    total_points = q_count * 2
    
    exam_obj = {
        "id": exam_id,
        "examType": "mock",
        "mockNum": vol_num,
        "sprintNum": vol_num,
        "title": f"苏州大学858材料学2027考研冲刺预测卷（{vol_char}）",
        "subtitle": f"苏大858材料学高分冲刺预测卷 · 逐项深度辨析 · 共 {q_count} 题 · 满分 {total_points} 分",
        "category": "suda858_sprint",
        "subject": "858材料学",
        "questionCount": q_count,
        "singleChoiceCount": q_count,
        "multiChoiceCount": 0,
        "totalPoints": total_points,
        "hasOfficialAnswers": True,
        "questions": questions
    }
    new_exams.append(exam_obj)
    print(f"Parsed {exam_obj['title']}: {q_count} questions")

# Load existing JSON
with open(TARGET_JSON, "r", encoding="utf-8") as f:
    existing_data = json.load(f)

# Filter out old sprint exams if any exist
existing_clean = [x for x in existing_data if not x.get("id", "").startswith("suda858-sprint-")]

# Append new exams
final_data = existing_clean + new_exams

with open(TARGET_JSON, "w", encoding="utf-8") as f:
    json.dump(final_data, f, ensure_ascii=False, indent=2)

print(f"\nSuccessfully wrote {len(final_data)} exams ({len(new_exams)} sprint exams, total {sum(len(x['questions']) for x in new_exams)} new questions) to {TARGET_JSON}!")
