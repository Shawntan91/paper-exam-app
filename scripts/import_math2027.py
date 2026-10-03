import fitz
import re
import json
import os

pdf_path = r'C:\Users\Administrator\Downloads\【2027客观题】特训10套卷_合订本(含全解与评分细则).pdf'
doc = fitz.open(pdf_path)

def extract_page_lines(page):
    d = page.get_text('dict')
    spans = []
    for b in d['blocks']:
        if 'lines' in b:
            for l in b['lines']:
                for s in l['spans']:
                    t = s['text'].strip()
                    if t:
                        spans.append((s['bbox'], t))
    spans.sort(key=lambda s: s[0][1])
    lines = []
    for bbox, text in spans:
        joined = False
        if lines:
            last_line = lines[-1]
            last_y_center = (last_line['bbox'][1] + last_line['bbox'][3]) / 2
            y_center = (bbox[1] + bbox[3]) / 2
            if abs(y_center - last_y_center) < 7:
                last_line['spans'].append((bbox, text))
                last_line['bbox'] = [
                    min(last_line['bbox'][0], bbox[0]),
                    min(last_line['bbox'][1], bbox[1]),
                    max(last_line['bbox'][2], bbox[2]),
                    max(last_line['bbox'][3], bbox[3])
                ]
                joined = True
        if not joined:
            lines.append({'bbox': list(bbox), 'spans': [(bbox, text)]})
    result_lines = []
    for l in lines:
        l['spans'].sort(key=lambda s: s[0][0])
        line_text = ' '.join(s[1] for s in l['spans'])
        result_lines.append(line_text)
    return result_lines

# Read answer table from page 24 for clean verification
p24_lines = extract_page_lines(doc[23])

sets = []

for s in range(10):
    set_num = s + 1
    set_id = f'math2027-set-{set_num:02d}'
    
    # Question pages: 1 + s*2, 2 + s*2
    qp1 = 1 + s * 2
    qp2 = qp1 + 1
    qlines = extract_page_lines(doc[qp1]) + extract_page_lines(doc[qp2])
    qtext = '\n'.join(qlines)
    
    # Title from first page
    title_match = re.search(r'(2027年考研数学.*?卷）)', qtext)
    set_title = title_match.group(1) if title_match else f'2027年考研数学（二）客观题特训第{set_num}套'
    
    # Explanations: 24 + s*3, 24 + s*3 + 1, 24 + s*3 + 2
    ep1 = 24 + s * 3
    ep2 = ep1 + 1
    ep3 = ep1 + 2
    elines = extract_page_lines(doc[ep1]) + extract_page_lines(doc[ep2]) + extract_page_lines(doc[ep3])
    etext = '\n'.join(elines)
    
    # Parse explanations map
    e_blocks = re.findall(r'【第\s*(\d+)\s*题】(.*?)(?=(?:【第\s*\d+\s*题】|\n第[一二三四五六七八九十]+套|\Z))', etext, re.DOTALL)
    exp_map = {}
    for qn, eb in e_blocks:
        exp_map[int(qn)] = eb.strip()
        
    # Parse questions
    q_blocks = re.findall(r'(?:^|\n)(\d+)\.\s*(.*?)(?=(?:\n\d+\.|\n二、|\n【第[一二三四五六七八九十]+套|\Z))', qtext, re.DOTALL)
    
    questions = []
    for qn_str, qbody in q_blocks:
        qn = int(qn_str)
        exp_body = exp_map.get(qn, '')
        
        # Extract official answer from exp_body
        ans_m = re.search(r'标准答案[：:\s]*([^\n【]+)', exp_body)
        official_ans = ans_m.group(1).strip().strip('()（）') if ans_m else ''
        
        if qn <= 10:
            # Choice question
            m = re.search(r'\(A\)(.*?)\(B\)(.*?)\(C\)(.*?)\(D\)(.*)', qbody, re.DOTALL)
            if m:
                stem = qbody[:m.start()].strip()
                opts = {
                    'A': m.group(1).strip(),
                    'B': m.group(2).strip(),
                    'C': m.group(3).strip(),
                    'D': m.group(4).strip()
                }
            else:
                stem = qbody.strip()
                opts = {}
            questions.append({
                'id': f'{set_id}-q{qn}',
                'number': qn,
                'type': 'single_choice',
                'points': 5,
                'content': stem,
                'options': opts,
                'officialAnswer': official_ans,
                'explanation': exp_body,
                'source': f'2027客观题特训 SET-{set_num:02d}'
            })
        else:
            # Fill in blank question
            blank_content = qbody.strip()
            questions.append({
                'id': f'{set_id}-q{qn}',
                'number': qn,
                'type': 'fill_in_blank',
                'points': 5,
                'content': blank_content,
                'options': {},
                'officialAnswer': official_ans,
                'explanation': exp_body,
                'source': f'2027客观题特训 SET-{set_num:02d}'
            })
            
    sets.append({
        'id': set_id,
        'set': set_num,
        'title': set_title,
        'subject': '考研数学',
        'questionCount': len(questions),
        'choiceCount': 10,
        'blankCount': 6,
        'durationMinutes': 55 if set_num < 9 else 65,
        'totalPoints': 80,
        'questions': questions
    })

total_q = sum(len(s['questions']) for s in sets)
print(f'Successfully prepared {len(sets)} sets with {total_q} questions!')
out_path = r'C:\Users\Administrator\.gemini\antigravity\scratch\paper-exam-app\src\data\math2027Exams.json'
with open(out_path, 'w', encoding='utf-8') as f:
    json.dump(sets, f, ensure_ascii=False, indent=2)
print('Saved to', out_path)
