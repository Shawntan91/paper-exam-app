import json

with open('src/data/math2027Exams.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

print('Total sets:', len(data))
for s in data:
    q_types = [q['type'] for q in s['questions']]
    print(s['id'], ':', len(s['questions']), 'questions, Choices:', q_types.count('single_choice'), 'Blanks:', q_types.count('fill_in_blank'))

print('\nSample Q1:')
print('Content:', data[0]['questions'][0]['content'])
print('Options:', data[0]['questions'][0]['options'])
print('Answer:', data[0]['questions'][0]['officialAnswer'])

print('\nSample Q11 (Fill in blank):')
print('Content:', data[0]['questions'][10]['content'])
print('Answer:', data[0]['questions'][10]['officialAnswer'])
print('Explanation:', data[0]['questions'][10]['explanation'][:120])
