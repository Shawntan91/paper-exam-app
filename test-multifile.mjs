import { extractMultipleChoiceQuestions } from "./src/services/questionParser.ts";
import { detectAndExtractAnswers } from "./src/services/answerParser.ts";

console.log("==========================================");
console.log("测试多文件模式：试卷与独立答案文件分离解析");

// 1. 试卷文件（纯选择题，无任何答案）
const separatePaperText = `
一、单项选择题（每题4分，共16分）

1. 关于面心立方晶体结构（FCC）的晶体学特征，下列说法正确的是（ ）
A. 配位数为 8，致密度为 0.68
B. 配位数为 12，致密度为 0.74
C. 配位数为 6，致密度为 0.52
D. 配位数为 12，致密度为 0.68

2. 纯金属在均匀形核过程中，临界形核功与临界形核自由能变化的关系为（ ）
A. ΔG* = 1/3 ΔGV
B. ΔG* = 1/2 σ
C. ΔG* = 1/3 σA*
D. ΔG* = 2/3 V*ΔGV

3. 刃型位错的伯格斯矢量与位错线方向的几何关系为（ ）
A. 互相平行
B. 互相垂直
C. 夹角为 45°
D. 夹角随机无规律

4. 冷变形金属退火回复阶段的主要微观机制是（ ）
A. 点缺陷淬灭与位错重排
B. 晶界快速迁移与新晶粒形核
C. 晶粒显著粗化
D. 马氏体相变
`;

// 2. 独立答案文件（例如来自 答案.docx / 答案.pdf / 记事本.txt）
const separateAnswerText = `
材料科学基础选择题参考答案及评分细则：
1. B
2. C
3. B
4. A
`;

// 解析试卷
const questions = extractMultipleChoiceQuestions(separatePaperText);
console.log(`从试卷文件中提取到题目数: ${questions.length} 道`);

// 解析独立答案文件
const answerDetect = detectAndExtractAnswers(separateAnswerText, true);
console.log("从独立答案文件中提取到的标准答案映射:", answerDetect.answers);

// 模拟后端自动合并
for (const q of questions) {
  if (answerDetect.answers[q.number]) {
    q.officialAnswer = answerDetect.answers[q.number];
  }
}

console.log("\n绑定结果核验:");
questions.forEach(q => {
  console.log(`题号 ${q.number} -> 官方标准答案: ${q.officialAnswer}`);
});

if (
  questions.length === 4 &&
  questions[0].officialAnswer === "B" &&
  questions[1].officialAnswer === "C" &&
  questions[2].officialAnswer === "B" &&
  questions[3].officialAnswer === "A"
) {
  console.log("\n✓ 多文件试卷与独立答案自动分离提取并绑定 100% 成功！");
} else {
  throw new Error("多文件绑定失败");
}
