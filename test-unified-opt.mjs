const OPT_PREFIX = "(?:^|[\\n\\r]+|\\s+)";
const OPT_KEY = "(?:(?:\\[([A-D])\\])|(?:\\(([A-D])\\))|(?:（([A-D])）)|(?:([A-D])[\\)\\.\\:、．\\-]))";
const NAKED_OPT = "(?:(?:^|[\\n\\r]+|\\s{2,})([A-D])\\s+)";

const SINGLE_OPTION_REGEX = new RegExp(
  "(?:" + OPT_PREFIX + OPT_KEY + "|" + NAKED_OPT + ")" +
  "\\s*([\\s\\S]*?)(?=(?:" + OPT_PREFIX + OPT_KEY + "|" + NAKED_OPT + ")|$)",
  "g"
);

const FIRST_OPT_REGEX = new RegExp(
  "(?:" + OPT_PREFIX + "(?:\\[A\\]|\\(A\\)|（A）|A[\\)\\.\\:、．\\-]))|(?:(?:^|[\\n\\r]+|\\s{2,})A\\s+)"
);

const testBlocks = [
  "1. [A] genuine [B] artificial [C] minimal [D] superficial",
  "2. A. strictly  B. loosely  C. rarely  D. barely",
  "21. What did the company do?\nA. It adopted a new system.\nB. It sold a division.\nC. It built a bridge.\nD. It hired a director.",
  "22. The author believes that a successful career is:\n[A] built on lifelong learning.\n[B] a matter of pure luck.\n[C] easily achieved without effort.\n[D] dependent on a wealthy family."
];

testBlocks.forEach((block, idx) => {
  const m = FIRST_OPT_REGEX.exec(block);
  const stem = block.slice(0, m ? m.index : 0).trim();
  const optionsSlice = block.slice(m ? m.index : 0);
  const options = {};
  SINGLE_OPTION_REGEX.lastIndex = 0;
  let opt;
  while ((opt = SINGLE_OPTION_REGEX.exec(optionsSlice)) !== null) {
    const key = (opt[1] || opt[2] || opt[3] || opt[4] || opt[5])?.toUpperCase();
    const content = (opt[6] || "").trim();
    if (key) options[key] = content;
  }
  console.log(`[Test ${idx + 1}] stem='${stem}'`);
  console.log("   options:", options);
});