import re
import json

md_path = r'C:\Users\Administrator\Downloads\GMAT考研英语一双轨集训-23天精编题库.md'

with open(md_path, 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Parse answers from summary table
# Logic answers (100 total)
cr_ans = {}
logic_table = re.search(r'### 1\. GMAT 逻辑 100 题标准答案速查(.*?)(?=### 2\.)', content, re.DOTALL).group(1)
for line in logic_table.strip().split('\n'):
    if '|' in line and 'Day' in line:
        parts = [p.strip() for p in line.split('|') if p.strip()]
        i = 0
        while i < len(parts):
            if 'Day' in parts[i]:
                day_m = re.search(r'Day (\d+)', parts[i])
                day = int(day_m.group(1))
                answers = parts[i+1:i+6]
                start_q = (day - 1) * 5 + 1
                for idx, ans in enumerate(answers):
                    cr_ans[start_q + idx] = ans
                i += 6
            else:
                i += 1

# Reading answers (79 total)
rc_ans = {}
rc_table = re.search(r'### 2\. GMAT 阅读 23 篇标准答案速查(.*?)(?=## Day 01)', content, re.DOTALL).group(1)
for m in re.finditer(r'Q(\d+)=([A-E])', rc_table):
    rc_ans[int(m.group(1))] = m.group(2)

print(f'Parsed {len(cr_ans)} CR answers and {len(rc_ans)} RC answers from summary tables.')

def parse_options(text):
    m = re.search(r'\(A\)(.*?)\(B\)(.*?)\(C\)(.*?)\(D\)(.*?)\(E\)(.*)', text, re.DOTALL)
    if m:
        return {
            'A': m.group(1).strip(),
            'B': m.group(2).strip(),
            'C': m.group(3).strip(),
            'D': m.group(4).strip(),
            'E': m.group(5).strip(),
        }, text[:m.start()].strip()
    return None, text

# Split by day
day_chunks = re.split(r'\n(?=## Day \d+)', content)

days_data = []

for chunk in day_chunks:
    if not chunk.startswith('## Day '):
        continue
    day_header = chunk.split('\n')[0].strip()
    day_num = int(re.search(r'Day (\d+)', day_header).group(1))
    day_id = f'english-day-{day_num:02d}'
    
    # Topic type from title (e.g. 因果削弱 / 加强/支持 / 假设 / 解释矛盾 / 综合论证 / RC冲刺)
    topic_match = re.search(r'Day \d+｜(.*?)(?:\s*\+|\Z)', day_header)
    topic_name = topic_match.group(1).strip() if topic_match else "逻辑专项"
    
    # Explanations part
    ans_part = ''
    p3 = re.search(r'### 【Part 3：.*?】(.*?)(?=### 【Part 4|\Z)', chunk, re.DOTALL)
    if p3:
        ans_part = p3.group(1)
        
    # Parse CR explanations in Part 3
    # format: - 1.【答案 D】方案副作用削弱：...
    cr_exps = {}
    for line in ans_part.split('\n'):
        m_exp = re.search(r'-\s*(\d+)\.\s*【答案\s*([A-E])】\s*(.*)', line)
        if m_exp:
            cr_exps[int(m_exp.group(1))] = m_exp.group(3).strip()
            
    # Reading explanation / details from Part 3
    rc_exp_text = ''
    rc_exp_m = re.search(r'#### 2\. 阅读篇章.*?\n(.*)', ans_part, re.DOTALL)
    if rc_exp_m:
        rc_exp_text = rc_exp_m.group(1).strip()
    elif not cr_exps:
        rc_exp_text = ans_part.strip()
        
    # Parse Passage in Part 2
    articles = []
    p2 = re.search(r'### 【Part 2：GMAT 阅读精读.*?】(.*?)(?=### 【Part 3|\Z)', chunk, re.DOTALL)
    passage_id = f'passage-{day_num:02d}'
    passage_title = ''
    passage_content = ''
    
    if p2:
        rc_text = p2.group(1)
        pm = re.search(r'### Passage\s*(\d+)[^:\n]*[：:](.*?)\n\n(.*?)(?=\n\*\*Q\d+\.\*\*)', rc_text, re.DOTALL)
        if pm:
            passage_title = pm.group(2).strip()
            passage_content = pm.group(3).strip()
        else:
            # Fallback for Days 21-23 or alternative format
            pm2 = re.search(r'### Passage.*?\n\n(.*?)(?=\n\*\*Q\d+\.\*\*)', rc_text, re.DOTALL)
            if pm2:
                passage_content = pm2.group(1).strip()
                passage_title = f'Day {day_num:02d} 阅读精读文章'
                
    questions = []
    current_q_idx = 1
    
    # 1. Parse CR questions (Part 1) if present
    p1 = re.search(r'### 【Part 1：GMAT 逻辑训练 · 5 题】(.*?)(?=### 【Part 2|\Z)', chunk, re.DOTALL)
    if p1:
        cr_q_list = re.findall(r'(?:^|\n)\*\*(\d+)\.([^\*]+)\*\*(.*?)(?=(?:\n\*\*\d+\.[^\*]+\*\*|\Z))', p1.group(1), re.DOTALL)
        for orig_num_str, q_tag, q_body in cr_q_list:
            orig_num = int(orig_num_str)
            global_cr_num = (day_num - 1) * 5 + orig_num
            opts, stem = parse_options(q_body)
            correct_ans = cr_ans.get(global_cr_num, "")
            explanation = cr_exps.get(orig_num, "")
            
            q_type_name = topic_name
            if "削弱" in topic_name:
                q_type_name = "逻辑削弱题"
            elif "加强" in topic_name or "支持" in topic_name:
                q_type_name = "逻辑加强题"
            elif "假设" in topic_name:
                q_type_name = "逻辑假设题"
            elif "解释" in topic_name:
                q_type_name = "解释矛盾题"
            elif "评价" in topic_name:
                q_type_name = "论证评价题"
                
            questions.append({
                "id": f"{day_id}-q{current_q_idx}",
                "number": current_q_idx,
                "originalNumber": orig_num,
                "globalNumber": global_cr_num,
                "type": "single_choice",
                "questionType": q_type_name,
                "content": stem,
                "options": opts,
                "officialAnswer": correct_ans,
                "explanation": explanation,
                "source": f"GMAT考研英语一双轨集训 Day {day_num:02d} Part 1 {q_tag.strip()}"
            })
            current_q_idx += 1
            
    # 2. Parse RC questions (Part 2)
    rc_q_ids = []
    if p2:
        rc_q_list = re.findall(r'(?:^|\n)\*\*Q(\d+)\.\*\*(.*?)(?=(?:\n\*\*Q\d+\.\*\*|\Z))', p2.group(1), re.DOTALL)
        for orig_q_num_str, q_body in rc_q_list:
            orig_q_num = int(orig_q_num_str)
            opts, stem = parse_options(q_body)
            correct_ans = rc_ans.get(orig_q_num, "")
            
            q_id = f"{day_id}-q{current_q_idx}"
            rc_q_ids.append(q_id)
            
            questions.append({
                "id": q_id,
                "number": current_q_idx,
                "originalNumber": orig_q_num,
                "globalNumber": orig_q_num,
                "type": "single_choice",
                "questionType": "阅读理解 (RC)",
                "passageId": passage_id,
                "passageTitle": passage_title,
                "passageContent": passage_content,
                "content": stem,
                "options": opts,
                "officialAnswer": correct_ans,
                "explanation": f"标准答案：{correct_ans}\n{rc_exp_text}",
                "source": f"GMAT考研英语一双轨集训 Day {day_num:02d} Passage Q{orig_q_num}"
            })
            current_q_idx += 1
            
    if passage_content:
        articles.append({
            "id": passage_id,
            "number": day_num,
            "title": passage_title,
            "content": passage_content,
            "questionIds": rc_q_ids
        })
        
    days_data.append({
        "id": day_id,
        "day": day_num,
        "title": day_header.replace("## ", ""),
        "subject": "考研英语",
        "questionCount": len(questions),
        "articles": articles,
        "questions": questions
    })

print(f"Parsed {len(days_data)} days with total {sum(len(d['questions']) for d in days_data)} questions.")

out_path = r'C:\Users\Administrator\.gemini\antigravity\scratch\paper-exam-app\src\data\gmatEnglishExams.json'
with open(out_path, 'w', encoding='utf-8') as f:
    json.dump(days_data, f, ensure_ascii=False, indent=2)
print("Saved to", out_path)
