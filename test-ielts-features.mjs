import { groupQuestionsByPassage } from "./src/utils/ieltsStorage.ts";

const mockQuestions = [
  {
    id: "q1",
    number: 1,
    type: "single_choice",
    content: "What is the topic of the text?",
    options: { A: "AI", B: "Biology", C: "Climate", D: "Physics" },
    passageId: "p1",
    passageTitle: "Reading Passage 1",
    passageContent: "Paragraph 1: AI revolution...\n\nParagraph 2: Ethical issues..."
  },
  {
    id: "q2",
    number: 2,
    type: "single_choice",
    content: "Why are neural networks black boxes?",
    options: { A: "Unclear weights", B: "High speed", C: "Small size", D: "Low power" },
    passageId: "p1",
    passageTitle: "Reading Passage 1",
    passageContent: "Paragraph 1: AI revolution...\n\nParagraph 2: Ethical issues..."
  },
  {
    id: "q3",
    number: 3,
    type: "single_choice",
    content: "What is the focus of Passage 2?",
    options: { A: "Green energy", B: "Coal", C: "Wind", D: "Solar" },
    passageId: "p2",
    passageTitle: "Reading Passage 2",
    passageContent: "Green energy is rapidly transforming the modern power grid..."
  },
  {
    id: "q4",
    number: 4,
    type: "multiple_choice",
    content: "Which renewable sources are discussed?",
    options: { A: "Solar power", B: "Wind power", C: "Hydro", D: "Nuclear" },
    passageId: "p2",
    passageTitle: "Reading Passage 2",
    passageContent: "Green energy is rapidly transforming the modern power grid..."
  }
];

console.log("Testing IELTS Passage Grouping...");
const groups = groupQuestionsByPassage(mockQuestions);
console.log("Total passage groups created:", groups.length);

groups.forEach((g, idx) => {
  console.log(`[Group ${idx + 1}] Title: ${g.passageTitle} | Questions: ${g.questionNumbers.join(", ")} | Content length: ${g.passageContent.length}`);
});

if (groups.length !== 2) {
  throw new Error(`Expected 2 groups, got ${groups.length}`);
}

if (groups[0].questionNumbers.join(",") !== "1,2") {
  throw new Error(`Expected group 1 questions 1,2, got ${groups[0].questionNumbers.join(",")}`);
}

if (groups[1].questionNumbers.join(",") !== "3,4") {
  throw new Error(`Expected group 2 questions 3,4, got ${groups[1].questionNumbers.join(",")}`);
}

console.log("✓ IELTS Passage Grouping passed 100%!");