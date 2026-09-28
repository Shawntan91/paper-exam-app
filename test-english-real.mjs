import { extractMultipleChoiceQuestions } from "./src/services/questionParser.ts";

const cetPaper = `
Part I Writing (30 minutes)
Directions: For this part, you are allowed 30 minutes to write an essay on the importance of mutual understanding...

Part II Reading Comprehension (40 minutes)
Section A
Passage One
Questions 46 to 50 are based on the following passage.
In a culture that emphasizes individual achievement, loneliness is an increasingly common malady. New research suggests that chronic social isolation triggers physical changes in the human body.

46. What do we learn from the new research?
A) Chronic loneliness causes physical harm to humans.
B) Individual achievement eliminates social isolation.
C) Modern culture protects people from loneliness.
D) Human bodies can easily adapt to isolation.

47. What does the author suggest in the first paragraph?
A) Social isolation is rarely harmful.
B) Loneliness is deeply tied to cultural values.
C) Individual achievement is overrated.
D) Chronic diseases are becoming less frequent.

Part III Translation
Directions: Translate the following text into English...
`;

const res = extractMultipleChoiceQuestions(cetPaper);
console.log("Extracted questions from CET paper count:", res.length);
res.forEach(q => {
  console.log(`Q${q.number}: stem="${q.content}" | A="${q.options.A}" | B="${q.options.B}" | passage="${q.passageTitle}"`);
});

// Kaoyan English format with [A], [B], [C], [D]
const kaoyanPaper = `
Section II Reading Comprehension
Part A
Directions:
Read the following four texts. Answer the questions below each text by choosing [A], [B], [C] or [D]. (40 points)

Text 1
France, which prides itself on its culinary traditions, is facing a revolution in its food industry. Fast food chains and ready-made meals are replacing long lunches.

21. The food industry in France is undergoing changes because _______.
[A] culinary traditions are being revived
[B] fast food and ready meals are gaining popularity
[C] French people spend more time on lunch
[D] supermarkets are closing down

22. According to the author, the traditional French lunch was _______.
[A] quick and cheap
[B] replaced by dinner
[C] lengthy and valued
[D] neglected by older generations
`;

const resKy = extractMultipleChoiceQuestions(kaoyanPaper);
console.log("\nExtracted questions from Kaoyan paper count:", resKy.length);
resKy.forEach(q => {
  console.log(`Q${q.number}: stem="${q.content}" | A="${q.options.A}" | B="${q.options.B}" | passage="${q.passageTitle}"`);
});
