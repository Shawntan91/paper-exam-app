import { extractMultipleChoiceQuestions } from "./src/services/questionParser.ts";

const sample1 = `
Part I Writing (30 minutes)
Write an essay on personal growth...

Part II Reading Comprehension
Section A
Directions: Questions 21 to 25 are based on the following passage.

Passage One
The global economy is entering a new phase of digital transformation. Companies are adopting cloud computing at unprecedented scales. This technological shift improves agility.

21. What is the main topic of the passage?
A) Cloud computing and digital transformation.
B) The failure of traditional companies.
C) High costs of hardware infrastructure.
D) Government regulations on software.

22) According to Paragraph 1, companies are adopting cloud computing because:
A. It reduces operational overhead.
B. It eliminates all cybersecurity risks.
C. It replaces all human workers.
D. It is mandated by international law.

23 The author mentions "unprecedented scales" to emphasize:
(A) The rapid speed and breadth of adoption.
(B) The physical weight of cloud servers.
(C) The financial loss of small businesses.
(D) The decline of internet connectivity.

24. Which of the following is true according to the text?
[A] Digital transformation is slowing down.
[B] Traditional methods are superior.
[C] Cloud computing adoption is widespread.
[D] Hardware costs are rising.
`;

const res = extractMultipleChoiceQuestions(sample1);
console.log("Extracted question count:", res.length);
res.forEach(q => {
  console.log(`[Q${q.number}] ${q.content.slice(0, 40)}... | Options: A=${q.options.A.slice(0, 20)}..., B=${q.options.B.slice(0, 20)}... | Passage=${q.passageTitle}`);
});

if (res.length === 4) {
  console.log("✓ All 4 diverse English question formats successfully extracted!");
} else {
  throw new Error(`Expected 4 questions, got ${res.length}`);
}
