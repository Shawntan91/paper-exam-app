import json

with open('src/data/gmatEnglishExams.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

print('Total days:', len(data))
print('Total questions:', sum(len(d['questions']) for d in data))

for d in data[:5]:
    types = [q['questionType'] for q in d['questions']]
    print(f"{d['id']}: {d['title']} -> {len(d['questions'])} Qs (Articles: {len(d['articles'])}) Types: {list(set(types))}")

print('\nCheck Day 21 (RC only):')
print(data[20]['id'], data[20]['title'], len(data[20]['questions']), 'Qs, Articles:', len(data[20]['articles']))

print('\nCheck Sample Question 1:')
q1 = data[0]['questions'][0]
print('ID:', q1['id'])
print('Type:', q1['questionType'])
print('Stem:', q1['content'][:80])
print('Answer:', q1['officialAnswer'])
print('Options:', list(q1['options'].keys()))

print('\nCheck Sample Question 6 (Reading Comprehension):')
q6 = data[0]['questions'][5]
print('ID:', q6['id'])
print('Type:', q6['questionType'])
print('Passage Title:', q6['passageTitle'])
print('Passage Content Length:', len(q6['passageContent']))
print('Stem:', q6['content'][:80])
print('Answer:', q6['officialAnswer'])
print('Options:', list(q6['options'].keys()))
