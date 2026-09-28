// Delimiter before option:
// For [A], (A), (A), A., A): single space or newline or line-start
// For naked A: multiple spaces or newline or line-start
const OPT_PREFIX = "(?:^|[\\n\\r]+|\\s+)";
const OPT_KEY = "(?:(?:\\[([A-D])\\])|(?:\\(([A-D])\\))|(?:（([A-D])）)|(?:([A-D])[\\)\\.\\:、．\\-]))";
const NAKED_OPT = "(?:(?:^|[\\n\\r]+|\\s{2,})([A-D])\\s+)";

const SINGLE_OPTION_REGEX = new RegExp(
  "(?:" + OPT_PREFIX + OPT_KEY + "|" + NAKED_OPT + ")" +
  "\\s*([\\s\\S]*?)(?=(?:" + OPT_PREFIX + OPT_KEY + "|" + NAKED_OPT + ")|$)",
  "g"
);

const block1 = "1. [A] genuine [B] artificial [C] minimal [D] superficial";
const options = {};
let m;
while ((m = SINGLE_OPTION_REGEX.exec(block1)) !== null) {
  const key = (m[1] || m[2] || m[3] || m[4] || m[5])?.toUpperCase();
  const content = (m[6] || "").trim();
  if (key) options[key] = content;
}
console.log("Parsed Cloze options:", options);