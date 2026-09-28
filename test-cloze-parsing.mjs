import { extractMultipleChoiceQuestions } from "./src/services/questionParser.ts";

const clozeSample = `
Section I Use of English
Directions:
Read the following text. Choose the best word(s) for each numbered blank and mark A, B, C or D on the ANSWER SHEET. (10 points)

The ethical implications of neuroscience are profound. When researchers can monitor brain activity, [1] privacy concerns emerge. Some argue that neural data should be [2] protected, whereas others believe open access accelerates medicine.

1. [A] genuine [B] artificial [C] minimal [D] superficial
2. [A] strictly [B] loosely [C] rarely [D] barely
`;

const res = extractMultipleChoiceQuestions(clozeSample);
console.log("Extracted questions:", res.length);
res.forEach(q => {
  console.log(`Q${q.number}: stem='${q.content}', passage='${q.passageTitle}', optA='${q.options.A}'`);
});