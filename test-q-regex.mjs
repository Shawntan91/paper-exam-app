const QUESTION_PATTERNS = [
  "第\\s*(\\d{1,3})\\s*题",
  "Question\\s*(\\d{1,3})[\\.:\\s]",
  "Q(\\d{1,3})[\\.:\\s]",
  "\\(?（?\\[?(\\d{1,3})[\\)\\]）]?[、．\\.:：\\s]+",
  "（(\\d{1,3})）\\s*",
  "\\((\\d{1,3})\\)\\s*",
  "\\[(\\d{1,3})\\]\\s*",
  "(\\d{1,3})\\s+(?=[A-Za-z\\u4e00-\\u9fa5\"'“])"
];

const FULL_QUESTION_REGEX = new RegExp(
  "(?:^|\\n+)(?:" + QUESTION_PATTERNS.map((p) => `(?:${p})`).join("|") + ")",
  "g"
);

const text = `
The ethical implications of neuroscience are profound. When researchers can monitor brain activity, [1] privacy concerns emerge. Some argue that neural data should be [2] protected, whereas others believe open access accelerates medicine.

1. [A] genuine [B] artificial [C] minimal [D] superficial
2. [A] strictly [B] loosely [C] rarely [D] barely
`;

let m;
while ((m = FULL_QUESTION_REGEX.exec(text)) !== null) {
  console.log("Matched question regex:", m[0], "index:", m.index);
}