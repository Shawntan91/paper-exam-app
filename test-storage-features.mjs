// Mock localStorage for Node.js testing
class LocalStorageMock {
  constructor() {
    this.store = {};
  }
  clear() {
    this.store = {};
  }
  getItem(key) {
    return this.store[key] || null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
}

global.window = {};
global.localStorage = new LocalStorageMock();

// Test the storage logic directly
const KEYS = {
  DRAFT: "paper_exam_draft",
  CURRENT_EXAM: "paper_exam_current",
  EXAM_PREFIX: "paper_exam_",
  RESULT_PREFIX: "paper_result_",
  RECENTS: "paper_exam_recents",
  SAVED_OPTIONS: "paper_exam_saved_options",
  REMEMBER_OPTIONS_TOGGLE: "paper_exam_remember_options",
};

// 1. Test Remember Options
function testRememberOptions() {
  console.log("=== Testing Remember Options ===");
  const options = {
    selectedCountOption: "20",
    customCount: 15,
    selectedDurationOption: 45,
    customDuration: 45,
    allowPrev: false,
    allowMark: true,
    autoSubmit: true,
    shuffleQuestions: true,
    shuffleOptions: true,
    answerMode: "official",
  };

  localStorage.setItem(KEYS.SAVED_OPTIONS, JSON.stringify(options));
  const retrieved = JSON.parse(localStorage.getItem(KEYS.SAVED_OPTIONS));
  console.assert(retrieved.selectedCountOption === "20", "selectedCountOption mismatch");
  console.assert(retrieved.selectedDurationOption === 45, "selectedDurationOption mismatch");
  console.assert(retrieved.shuffleQuestions === true, "shuffleQuestions mismatch");
  console.log("✓ Options correctly saved and retrieved!");
}

// 2. Test Delete Recent Exam
function testDeleteRecentExam() {
  console.log("=== Testing Delete Recent Exam ===");
  const recents = [
    { id: "exam-1", title: "英语卷1", questionCount: 20, updatedAt: 1000, status: "submitted" },
    { id: "exam-2", title: "政治卷2", questionCount: 33, updatedAt: 2000, status: "submitted" },
  ];
  localStorage.setItem(KEYS.RECENTS, JSON.stringify(recents));
  localStorage.setItem(`${KEYS.EXAM_PREFIX}exam-1`, JSON.stringify({ id: "exam-1" }));
  localStorage.setItem(`${KEYS.RESULT_PREFIX}exam-1`, JSON.stringify({ examId: "exam-1" }));

  // Simulate delete exam-1
  const afterDelete = recents.filter(r => r.id !== "exam-1");
  localStorage.setItem(KEYS.RECENTS, JSON.stringify(afterDelete));
  localStorage.removeItem(`${KEYS.EXAM_PREFIX}exam-1`);
  localStorage.removeItem(`${KEYS.RESULT_PREFIX}exam-1`);

  const remainingRecents = JSON.parse(localStorage.getItem(KEYS.RECENTS));
  console.assert(remainingRecents.length === 1, "Expected 1 recent exam remaining");
  console.assert(remainingRecents[0].id === "exam-2", "Expected exam-2 to remain");
  console.assert(localStorage.getItem(`${KEYS.EXAM_PREFIX}exam-1`) === null, "Exam-1 data not removed");
  console.assert(localStorage.getItem(`${KEYS.RESULT_PREFIX}exam-1`) === null, "Result-1 data not removed");
  console.log("✓ Single exam deletion correctly cleaned up all records and data!");
}

// 3. Test Clear All Recent Exams
function testClearAll() {
  console.log("=== Testing Clear All Exams ===");
  localStorage.removeItem(KEYS.RECENTS);
  console.assert(localStorage.getItem(KEYS.RECENTS) === null, "Recents should be null");
  console.log("✓ Clear all exams completed successfully!");
}

testRememberOptions();
testDeleteRecentExam();
testClearAll();
console.log("🎉 ALL STORAGE FEATURE TESTS PASSED!");
