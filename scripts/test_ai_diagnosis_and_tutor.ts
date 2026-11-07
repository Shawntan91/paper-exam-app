import { POST as explainPost } from "../src/app/api/ai-explain/route";
import { POST as tutorPost } from "../src/app/api/ai-tutor/route";
import { NextRequest } from "next/server";

function createMockReq(body: any): NextRequest {
  return new NextRequest("http://localhost:3000/api/mock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function runTests() {
  console.log("=== Testing AI Explain Subject Inference & Output ===");

  // Test 1: Politics Dialectics Question (the exact bug from user report)
  const politicsReq = createMockReq({
    question: {
      id: "pol-q1",
      content: "唯物辩证法认为，矛盾是事物发展的源泉和动力。下列关于矛盾同一性和斗争性的说法正确的是：",
      options: {
        A: "同一性是相对的，斗争性是绝对的",
        B: "斗争性是相对的，同一性是绝对的",
        C: "矛盾双方既对立又统一",
        D: "矛盾的斗争性决定事物的根本性质",
      },
      explanation: "【解析】矛盾同一性是有条件的、相对的；矛盾斗争性是无条件的、绝对的。A正确，B错误，C正确。",
    },
    examTitle: "多选题精练",
    subject: "",
    userAnswer: "D",
    correctAnswer: "AC",
  });

  const polRes = await explainPost(politicsReq);
  const polData = await polRes.json();
  console.log("Politics diagnosis title test:");
  if (polData.explanation.includes("考研政治") && !polData.explanation.includes("858材料科学基础")) {
    console.log("✅ Passed: Correctly identified as 考研政治, NOT 858!");
  } else {
    console.error("❌ Failed: Diagnosis title has wrong subject!", polData.explanation.slice(0, 100));
    process.exit(1);
  }

  // Test 2: Check wrongSelected vs correctSelected in AC vs D
  console.log("Politics wrong option analysis test:");
  if (polData.explanation.includes("错选干扰项【D】") && !polData.explanation.includes("错选干扰项【A】") && !polData.explanation.includes("错选干扰项【C】")) {
    console.log("✅ Passed: Only D is marked as wrongSelected, A and C are not marked as wrong!");
  } else {
    console.error("❌ Failed: Wrong selected contains correct options!");
    process.exit(1);
  }

  // Test 3: Check missed options
  if (polData.explanation.includes("遗漏正选项【A、C】")) {
    console.log("✅ Passed: Correctly listed missed options A and C!");
  } else {
    console.error("❌ Failed: Missed options missing!");
    process.exit(1);
  }

  // Test 4: Check for empty slots: no "（）", no "（……）"
  if (/（\s*）|（\s*……\s*）|\(\s*\)/.test(polData.explanation)) {
    console.error("❌ Failed: Explanation contains empty slots!");
    process.exit(1);
  } else {
    console.log("✅ Passed: Zero empty slots found in diagnosis!");
  }

  // Test 5: Unknown subject falls back to generic template, NOT 858
  const genericReq = createMockReq({
    question: {
      id: "gen-q1",
      content: "关于某专业核心理论的综合判断，下列说法正确的是：",
      options: { A: "论断一", B: "论断二", C: "论断三", D: "论断四" },
    },
    examTitle: "综合专业试卷",
    userAnswer: "A",
    correctAnswer: "B",
  });
  const genRes = await explainPost(genericReq);
  const genData = await genRes.json();
  if (genData.explanation.includes("考研专业课") && !genData.explanation.includes("858材料科学基础")) {
    console.log("✅ Passed: Unknown subject falls back to 考研专业课, NOT 858!");
  } else {
    console.error("❌ Failed: Unknown subject fell back to 858!");
    process.exit(1);
  }

  console.log("\n=== Testing AI Tutor Heuristic Evaluation ===");

  // Test 6: Multi-choice answer formats (ABC, A,B,C, A B C, A、B、C, 选ABC)
  const formats = ["ABC", "A,B,C", "A B C", "A、B、C", "选ABC", "选A B C", "abc", "A, C, B"];
  for (const fmt of formats) {
    const tutorReq = createMockReq({
      question: {
        id: "q-40",
        type: "multiple_choice",
        content: "多选测试题干",
        officialAnswer: "ABC",
        options: { A: "选项A", B: "选项B", C: "选项C", D: "选项D" },
      },
      userAnswer: fmt,
      subject: "考研政治",
      action: "evaluate",
    });
    const tRes = await tutorPost(tutorReq);
    const tData = await tRes.json();
    if (tData.isCorrect === true) {
      console.log(`✅ Passed: format "${fmt}" accepted as correct!`);
    } else {
      console.error(`❌ Failed: format "${fmt}" rejected!`, tData);
      process.exit(1);
    }
  }

  // Test 7: Multi-choice incorrect feedback
  const wrongTutorReq = createMockReq({
    question: {
      id: "q-40",
      type: "multiple_choice",
      content: "多选测试题干",
      officialAnswer: "ABC",
      options: { A: "选项A", B: "选项B", C: "选项C", D: "选项D" },
    },
    userAnswer: "ABD",
    subject: "考研政治",
    action: "evaluate",
  });
  const wRes = await tutorPost(wrongTutorReq);
  const wData = await wRes.json();
  if (wData.isCorrect === false && wData.reply.includes("多选了干扰项 **[D]**") && wData.reply.includes("少选了正确项 **[C]**")) {
    console.log("✅ Passed: specific multi-choice incorrect feedback provided (extra D, missed C)!");
  } else {
    console.error("❌ Failed: specific incorrect feedback not found!", wData.reply);
    process.exit(1);
  }

  // Test 8: Single-choice formats
  for (const singleFmt of ["B", "选B", "b"]) {
    const sTutorReq = createMockReq({
      question: {
        id: "q-single",
        type: "single_choice",
        content: "单选测试题干",
        officialAnswer: "B",
      },
      userAnswer: singleFmt,
      subject: "考研英语",
      action: "evaluate",
    });
    const sRes = await tutorPost(sTutorReq);
    const sData = await sRes.json();
    if (sData.isCorrect === true) {
      console.log(`✅ Passed: single choice format "${singleFmt}" accepted as correct!`);
    } else {
      console.error(`❌ Failed: single choice format "${singleFmt}" rejected!`, sData);
      process.exit(1);
    }
  }

  console.log("\n🎉 ALL TESTS PASSED SUCCESSFULLY!");
}

runTests().catch((err) => {
  console.error("Test failed with exception:", err);
  process.exit(1);
});
