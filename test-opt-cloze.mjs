const OPTION_PREFIX = "(?:^|[\\n\\r]+|\\s{2,}|\\t+)";
const OPT_KEY = "(?:(?:\\[([A-D])\\])|(?:\\(([A-D])\\))|(?:（([A-D])）)|(?:([A-D])[\\)\\.\\:、．\\-])|(?:([A-D])\\s+))";

const FULL_OPTION_REGEX = new RegExp(
  OPTION_PREFIX + OPT_KEY + "\\s*([\\s\\S]*?)(?=(?:" + OPTION_PREFIX + OPT_KEY + ")|$)",
  "g"
);

const FIRST_OPT_REGEX = new RegExp(
  OPTION_PREFIX + "(?:(?:\\[A\\])|(?:\\(A\\))|(?:（A）)|(?:A[\\)\\.\\:、．\\-])|(?:A\\s+))"
);

const block = "1. [A] genuine [B] artificial [C] minimal [D] superficial";

const firstOptionMatch = FIRST_OPT_REGEX.exec(block);
console.log("firstOptionMatch in block:", firstOptionMatch ? firstOptionMatch[0] : null);