import { extractMultipleChoiceQuestions } from "./src/services/questionParser.ts";

const fullClozeTest = `
Section I Use of English
Directions:
Read the following text. Choose the best word(s) for each numbered blank and mark A, B, C or D on the ANSWER SHEET. (10 points)

The ethical implications of neuroscience are profound. When researchers can monitor brain activity, [1] privacy concerns emerge. Some argue that neural data should be [2] protected, whereas others believe open access accelerates medicine.

1. [A] genuine [B] artificial [C] minimal [D] superficial
2. [A] strictly [B] loosely [C] rarely [D] barely
3. [A] because [B] although [C] whereas [D] unless
4. [A] against [B] behind [C] within [D] beyond
`;

const res = extractMultipleChoiceQuestions(fullClozeTest);
console.log("Extracted questions count:", res.length);
res.forEach(q => {
  console.log(`[Q${q.number}] [Cloze: ${q.isCloze}] stem="${q.content}" | Passage: "${q.passageTitle}" | Options: A=${q.options.A}, B=${q.options.B}`);
});

if (res.length === 4 && res[0].isCloze && res[0].options.A === "genuine") {
  console.log("\n✓ CLOZE TEST EXTRACTION PASSED 100%!");
} else {
  process.exit(1);
}