import { extractMultipleChoiceQuestions } from "./src/services/questionParser.ts";
import { detectAndExtractAnswers } from "./src/services/answerParser.ts";
import { calculateExamResult } from "./src/services/scoringService.ts";

console.log("==========================================");
console.log("1. 测试多选题提取与多字母答案解析");

const multiPaperText = `
二、多项选择题（每题4分，共8分）

1. 关于辩证唯物主义，下列说法正确的有（多选）（ ）
A. 物质决定意识
B. 意识对物质具有反作用
C. 规律是客观的，不以人的意志为转移
D. 意识是物质世界长期发展的产物

2. 关于计算机网络协议，下列属于传输层协议的有（多选题）
A. TCP
B. UDP
C. IP
D. HTTP
`;

const multiQuestions = extractMultipleChoiceQuestions(multiPaperText);
console.log(`成功提取题目数: ${multiQuestions.length}`);
multiQuestions.forEach(q => {
  console.log(`题号 ${q.number} | 题型: ${q.type} | 题干: ${q.content.slice(0, 30)}...`);
});

if (multiQuestions.length === 2 && multiQuestions[0].type === "multiple_choice" && multiQuestions[1].type === "multiple_choice") {
  console.log("✓ 多选题大题识别与题目类型标记 100% 正确");
} else {
  throw new Error("多选题识别失败");
}

const multiAnswersText = `
参考答案：
1. ABCD
2. AB
`;
const detectedMultiAns = detectAndExtractAnswers(multiAnswersText);
console.log("检测到多选题答案映射:", detectedMultiAns.answers);
if (detectedMultiAns.answers[1] === "ABCD" && detectedMultiAns.answers[2] === "AB") {
  console.log("✓ 多选题多字母答案解析成功");
} else {
  throw new Error("多选题答案解析失败");
}

console.log("\n==========================================");
console.log("2. 测试英语阅读理解卷（Passage 提取与题目绑定）");

const englishPaperText = `
Section A Reading Comprehension

Directions: Read the following passage. Questions 21 to 22 are based on the following passage.

Passage 1
Advances in renewable energy systems have substantially decreased the carbon intensity of power grids across the globe. Photovoltaic cells and offshore wind turbines are now economically competitive with conventional fossil fuels. However, intermittency remains a major engineering obstacle, necessitating grid-scale energy storage solutions.

21. What is the primary advantage of modern renewable energy mentioned in the passage?
A. It completely eliminates all energy intermittency.
B. It is now economically competitive with fossil fuels.
C. It requires no grid-scale storage systems.
D. It relies entirely on conventional generators.

22. What remains a major engineering obstacle according to the author?
A. The cost of manufacturing photovoltaic panels.
B. Public resistance to offshore wind turbines.
C. Intermittency of renewable power generation.
D. Excessive carbon intensity in transmission.
`;

const englishQuestions = extractMultipleChoiceQuestions(englishPaperText);
console.log(`成功提取英语阅读理解题目数: ${englishQuestions.length}`);
englishQuestions.forEach(q => {
  console.log(`题号 ${q.number} | 关联篇章: [${q.passageTitle}] | 文章长度: ${q.passageContent ? q.passageContent.length : 0} 字符`);
});

if (
  englishQuestions.length === 2 &&
  englishQuestions[0].passageTitle &&
  englishQuestions[0].passageContent &&
  englishQuestions[0].passageContent.includes("Advances in renewable energy") &&
  englishQuestions[1].passageTitle &&
  englishQuestions[1].passageContent
) {
  console.log("✓ 英语长文阅读文章与对应选择题自动切分与绑定 100% 成功");
} else {
  throw new Error("英语阅读文章绑定失败");
}

console.log("\n==========================================");
console.log("3. 测试多选题判分逻辑（全对得满分，错选或漏选不得分）");

const mockExam = {
  id: "test-multi-exam",
  title: "多选题自测",
  questions: [
    { ...multiQuestions[0], officialAnswer: "ABCD" },
    { ...multiQuestions[1], officialAnswer: "AB" },
  ],
  duration: 600,
  startTime: Date.now() - 60000,
  submittedAt: Date.now(),
  answers: {
    [multiQuestions[0].id]: "DCBA", // 乱序输入，应当规范化为 ABCD 判为正确
    [multiQuestions[1].id]: "A",    // 漏选 B，应当判错
  },
  markedQuestions: [],
  currentQuestion: 0,
  status: "submitted",
  answerMode: "official",
};

const result = calculateExamResult(mockExam);
console.log(`总得分: ${result.score} / 100 (正确: ${result.correctCount}, 错误: ${result.wrongCount})`);
console.log(`第 1 题 考生输入 DCBA -> 规范化 ${result.questionDetails[0].userAnswer} vs 标准答案 ${result.questionDetails[0].effectiveAnswer} -> 正确: ${result.questionDetails[0].isCorrect}`);
console.log(`第 2 题 考生输入 A -> 规范化 ${result.questionDetails[1].userAnswer} vs 标准答案 ${result.questionDetails[1].effectiveAnswer} -> 正确: ${result.questionDetails[1].isCorrect}`);

if (result.correctCount === 1 && result.wrongCount === 1) {
  console.log("✓ 多选题乱序自动对齐与判分逻辑完全符合标准");
} else {
  throw new Error("多选题判分不符合预期");
}

console.log("\n🎉 多选题与英语阅读卷专项验证 100% 全部通过！");
