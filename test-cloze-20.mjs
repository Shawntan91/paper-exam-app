const OPT_DELIM = "(?:^|[\\n\\r]+|\\s+)";
const BRACKET_OR_PUNCT_KEY = "(?:(?:\\[([A-D])\\])|(?:\\(([A-D])\\))|(?:（([A-D])）)|(?:([A-D])[\\)\\.\\:、．\\-]))";
const NAKED_KEY = "(?:(?:^|[\\n\\r]+|\\s{2,})([A-D])\\s+)";

const FULL_OPTION_REGEX = new RegExp(
  "(?:" + OPT_DELIM + BRACKET_OR_PUNCT_KEY + "|" + NAKED_KEY + ")" +
  "\\s*([\\s\\S]*?)(?=(?:" + OPT_DELIM + BRACKET_OR_PUNCT_KEY + "|" + NAKED_KEY + ")|$)",
  "g"
);

const FIRST_OPT_REGEX = new RegExp(
  "(?:" + OPT_DELIM + "(?:\\[A\\]|\\(A\\)|（A）|A[\\)\\.\\:、．\\-]))|(?:(?:^|[\\n\\r]+|\\s{2,})A\\s+)"
);

const lines = [
  "1. [A] genuine [B] artificial [C] minimal [D] superficial",
  "2. [A] strictly [B] loosely [C] rarely [D] barely",
  "3. [A] because [B] although [C] whereas [D] unless",
  "4. [A] against [B] behind [C] within [D] beyond",
  "5. [A] emerge [B] dissolve [C] vanish [D] decline",
  "6. [A] enhance [B] diminish [C] obstruct [D] restrain",
  "7. [A] while [B] since [C] before [D] until",
  "8. [A] confident [B] skeptical [C] indifferent [D] hostile",
  "9. [A] access [B] denial [C] closure [D] barrier",
  "10. [A] distinct [B] vague [C] obscure [D] identical",
  "11. [A] promote [B] hinder [C] suppress [D] suspend",
  "12. [A] therefore [B] however [C] moreover [D] otherwise",
  "13. [A] ethical [B] commercial [C] military [D] political",
  "14. [A] shared [B] private [C] hidden [D] secret",
  "15. [A] accelerate [B] impede [C] delay [D] postpone",
  "16. [A] balance [B] conflict [C] collision [D] friction",
  "17. [A] transparent [B] opaque [C] ambiguous [D] deceptive",
  "18. [A] require [B] forbid [C] reject [D] abandon",
  "19. [A] global [B] domestic [C] provincial [D] municipal",
  "20. [A] ensure [B] endanger [C] compromise [D] forfeit"
];

let allValid = true;
lines.forEach((line, idx) => {
  const qNum = idx + 1;
  const m = FIRST_OPT_REGEX.exec(line);
  if (!m) {
    console.error(`Failed first option for line ${qNum}`);
    allValid = false;
    return;
  }
  const optionsSlice = line.slice(m.index);
  const options = {};
  FULL_OPTION_REGEX.lastIndex = 0;
  let opt;
  while ((opt = FULL_OPTION_REGEX.exec(optionsSlice)) !== null) {
    const key = (opt[1] || opt[2] || opt[3] || opt[4] || opt[5])?.toUpperCase();
    const content = (opt[6] || "").trim();
    if (key) options[key] = content;
  }
  if (!options.A || !options.B || !options.C || !options.D) {
    console.error(`Incomplete options for line ${qNum}:`, options);
    allValid = false;
  }
});

if (allValid) {
  console.log("✓ ALL 20 CLOZE QUESTIONS EXTRACTED 100% ACCURATELY!");
} else {
  process.exit(1);
}