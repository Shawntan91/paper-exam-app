const optPatterns = [
  "\\[([A-D])\\]",
  "\\(([A-D])\\)",
  "（([A-D])）",
  "([A-D])[\\)\\.\\:、．\\-\\s]"
];

const optRegex = new RegExp("(?:^|\\s+|[\\n\\r]+)(?:" + optPatterns.join("|") + ")\\s*([\\s\\S]*?)(?=(?:(?:^|\\s+|[\\n\\r]+)(?:" + optPatterns.join("|") + "))|$)", "gi");

const testSlice = `
A) Cloud computing.
B) The failure of traditional companies.
C) High costs.
D) Government regulations.
`;

let optMatch;
while ((optMatch = optRegex.exec(testSlice)) !== null) {
  const key = optMatch[1] || optMatch[2] || optMatch[3] || optMatch[4];
  const content = (optMatch[5] || "").trim();
  console.log(`Option ${key}: "${content}"`);
}
