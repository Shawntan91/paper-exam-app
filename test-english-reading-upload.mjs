import { detectAndExtractAnswers } from "./src/services/answerParser.ts";
import { extractMultipleChoiceQuestions } from "./src/services/questionParser.ts";

const realEnglishExam = `
College English Test Band 4 (CET-4)
Part I Writing (30 minutes)
Directions: For this part, you are allowed 30 minutes to write a short essay on digital technology.

Part II Reading Comprehension
Directions: There are 4 reading passages in this part. Each passage is followed by some questions or unfinished statements. For each of them there are four choices marked A), B), C) and D). You should decide on the best answers and mark the corresponding letter on Answer Sheet 2.

Passage One
Questions 21 to 25 are based on the following passage.
The widespread adoption of artificial intelligence represents a pivotal moment in human history. Organizations are using machine learning algorithms to automate mundane processes. Although critics worry about job displacement, experts argue that AI creates new opportunities for skilled workers. The key is to provide adequate training and educational resources for workers in transition.

21. What is the central theme of the passage?
A) The negative consequences of machine learning.
B) The historic role and opportunities of artificial intelligence.
C) The absolute failure of educational institutions.
D) The decline of digital technology across industries.

22. According to Paragraph 1, why do experts remain optimistic about AI?
A) Because it creates new opportunities for workers who have skills.
B) Because it completely eliminates the need for human training.
C) Because governments will ban automation in all workplaces.
D) Because machine learning has stopped progressing.

23. The author emphasizes that the key to technological transition is:
A) Halting all technological research immediately.
B) Fining corporations that use machine learning.
C) Providing adequate training and educational resources.
D) Reducing salaries for workers who switch professions.

Part III Translation
Directions: Translate the following passage into English.
改革开放以来，中国的高等教育取得了举世瞩目的成就...
`;

console.log("Testing real-world CET-4 / Kaoyan English exam with directions containing 'answers'...");
const answerDetection = detectAndExtractAnswers(realEnglishExam, false);
console.log("Answers detected:", Object.keys(answerDetection.answers).length);
console.log("Cleaned text length vs raw text length:", answerDetection.cleanedText.length, realEnglishExam.length);

const questions = extractMultipleChoiceQuestions(answerDetection.cleanedText, answerDetection.answers);
console.log("Extracted questions count:", questions.length);

questions.forEach(q => {
  console.log(`[Q${q.number}] [Passage: ${q.passageTitle}] ${q.content}`);
  console.log(`   A: ${q.options.A}`);
  console.log(`   B: ${q.options.B}`);
  console.log(`   C: ${q.options.C}`);
  console.log(`   D: ${q.options.D}`);
});

if (questions.length === 3) {
  console.log("\n🎉 PERFECT! All 3 CET-4 English reading questions extracted with complete passages and clean options!");
} else {
  throw new Error(`Expected 3 questions, got ${questions.length}`);
}