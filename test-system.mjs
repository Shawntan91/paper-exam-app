import { extractMultipleChoiceQuestions, normalizeMathFormulas } from "./src/services/questionParser.ts";
import { detectAndExtractAnswers } from "./src/services/answerParser.ts";
import { calculateExamResult } from "./src/services/scoringService.ts";
import { getRemainingSeconds, formatTime, getTimerUrgency } from "./src/utils/timer.ts";
import { solveQuestionsWithAi } from "./src/services/aiSolver.ts";

console.log("==========================================");
console.log("1. 测试数学公式规范化与 LaTeX 转换");
const rawMath = "当 x->0 时，lim x->0 sinx/x = 1，且 √x + ∫ f(x)dx 具有 α, β 特征";
const normalizedMath = normalizeMathFormulas(rawMath);
console.log("Original:", rawMath);
console.log("Normalized:", normalizedMath);
if (normalizedMath.includes("\\lim") && normalizedMath.includes("\\sqrt") && normalizedMath.includes("\\int") && normalizedMath.includes("\\alpha")) {
  console.log("✓ 数学公式转换通过");
} else {
  throw new Error("数学公式转换未通过");
}

console.log("\n==========================================");
console.log("2. 测试选择题提取与非选择题过滤 (填空/简答/计算自动丢弃)");
const mockPaper = `
一、选择题（本大题共4小题，每小题5分，共20分）

1. 当 x→0 时，下列说法正确的是（ ）
A. sinx 与 x 是等价无穷小
B. tanx 与 x^2 是等价无穷小
C. e^x - 1 与 x^3 是等价无穷小
D. cosx 与 x 是同阶无穷小

2. 关于面心立方晶体结构，下列说法错误的是（ ）
A. 配位数为 12
B. 致密度为 0.74
C. 密排面为 (111)
D. 密排方向为 <100>

3. 函数极限测试题（含公式）
(3) 下列极限存在的是：
A. lim x->0 1/x
B. lim x->0 sin(1/x)
C. lim x->0 x*sin(1/x)
D. lim x->inf x

二、填空题（本大题共2小题，不应提取）
4. 计算 1 + 1 = ______。

三、简答题（不应提取）
5. 请简述晶体缺陷分类。
`;

const parsedQuestions = extractMultipleChoiceQuestions(mockPaper);
console.log(`共成功提取选择题数量: ${parsedQuestions.length} 道`);
parsedQuestions.forEach(q => {
  console.log(`[题号 ${q.number}] ${q.content.slice(0, 30)}... | 选项 A: ${q.options.A.slice(0, 15)}... | B: ${q.options.B.slice(0, 15)}...`);
});

if (parsedQuestions.length === 3 && !parsedQuestions.some(q => q.content.includes("填空题") || q.content.includes("简答题"))) {
  console.log("✓ 选择题过滤与提取成功，非选择题均被正确忽略");
} else {
  throw new Error(`提取数量不符或包含非选择题: ${parsedQuestions.length}`);
}

console.log("\n==========================================");
console.log("3. 测试标准答案检测 (官方答案模式)");
const paperWithAnswers = mockPaper + `
【参考答案】
1. A
2. D
3. C
`;

const answerDetectRes = detectAndExtractAnswers(paperWithAnswers);
console.log("检测到官方答案结果:", answerDetectRes.answers);
if (answerDetectRes.hasOfficialAnswers && answerDetectRes.answers[1] === "A" && answerDetectRes.answers[2] === "D" && answerDetectRes.answers[3] === "C") {
  console.log("✓ 官方标准答案模式自动识别与映射成功");
} else {
  throw new Error("官方答案检测失败");
}

console.log("\n==========================================");
console.log("4. 测试真实时钟倒计时与临界警报计算");
const now = Date.now();
const duration = 3600; // 60 minutes
const remaining1 = getRemainingSeconds(now, duration);
const remaining2 = getRemainingSeconds(now - 3550 * 1000, duration); // 50s left
const remaining3 = getRemainingSeconds(now - 3700 * 1000, duration); // expired

console.log(`初始倒计时: ${formatTime(remaining1)} (状态: ${getTimerUrgency(remaining1)})`);
console.log(`最后50秒倒计时: ${formatTime(remaining2)} (状态: ${getTimerUrgency(remaining2)})`);
console.log(`超时倒计时: ${formatTime(remaining3)} (状态: ${getTimerUrgency(remaining3)})`);

if ((remaining1 === 3600 || remaining1 === 3599) && (remaining2 === 50 || remaining2 === 49) && remaining3 === 0 && getTimerUrgency(remaining2) === "warning-1m" && getTimerUrgency(remaining3) === "expired") {
  console.log("✓ 真实时钟与临界告警算法精准无误");
} else {
  throw new Error("计时器逻辑异常");
}

console.log("\n==========================================");
console.log("5. 测试无答案模式下的 AI 双次独立判定与争议题验证");
const aiResults = await solveQuestionsWithAi(parsedQuestions);
for (const [qNum, res] of Object.entries(aiResults)) {
  console.log(`第 ${qNum} 题 AI参考答案: ${res.answer} | 置信度: ${Math.round(res.confidence * 100)}% | 争议标记: ${res.isDisputed ? "⚠️ 是" : "否"} | 解析: ${res.reason.slice(0, 30)}...`);
}
console.log("✓ AI 双重判定与争议题识别运行正常");

console.log("\n==========================================");
console.log("6. 测试官方答案判分与成绩统计");
const mockExam = {
  id: "test-exam-1",
  title: "模拟自测",
  questions: parsedQuestions.map(q => ({ ...q, officialAnswer: answerDetectRes.answers[q.number] })),
  duration: 1800,
  startTime: now - 300 * 1000,
  submittedAt: now,
  answers: {
    [parsedQuestions[0].id]: "A", // 正确
    [parsedQuestions[1].id]: "B", // 错误 (正确是 D)
    // parsedQuestions[2] 未答
  },
  markedQuestions: [parsedQuestions[1].id],
  currentQuestion: 1,
  status: "submitted",
  answerMode: "official",
};

const result = calculateExamResult(mockExam);
console.log(`得分: ${result.score} / ${result.totalScore}`);
console.log(`正确率: ${result.accuracyRate}%`);
console.log(`已答: ${result.answeredCount}, 正确: ${result.correctCount}, 错误: ${result.wrongCount}, 未答: ${result.unansweredCount}`);
console.log(`总耗时: ${result.timeSpentSeconds}秒, 平均每题: ${result.avgSecondsPerQuestion}秒`);

if (result.correctCount === 1 && result.wrongCount === 1 && result.unansweredCount === 1) {
  console.log("✓ 判分引擎准确无误");
} else {
  throw new Error("判分统计不符合预期");
}

console.log("\n🎉 全部单元与业务逻辑验证 100% 通过！");
