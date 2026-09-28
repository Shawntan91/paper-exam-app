const OPTION_PREFIX = "(?:^|[\\n\\r]+|\\s{2,}|\\t+)";
const OPT_KEY = "(?:(?:\\[([A-D])\\])|(?:\\(([A-D])\\))|(?:（([A-D])）)|(?:([A-D])[\\)\\.\\:、．\\-])|(?:([A-D])\\s+))";

// Bracket options like [A] or (A) or (A) or A. after question number:
// Can have single space or start of line
const FIRST_OPT_REGEX = /(?:^|[\n\r]+|\s+)(?:\[A\]|\(A\)|（A）|A[\)\.\:、．\-])|(?:^|[\n\r]+|\s{2,})A\s+/;

const block1 = "1. [A] genuine [B] artificial [C] minimal [D] superficial";
const block2 = "1. A. genuine  B. artificial  C. minimal  D. superficial";
const block3 = "21. The passage is a report on digital transformation.\nA. It helps.\nB. It hurts.";

[block1, block2, block3].forEach((b, i) => {
  const m = FIRST_OPT_REGEX.exec(b);
  console.log(`Block ${i + 1} match:`, m ? m[0] : null, "at index:", m ? m.index : null);
});