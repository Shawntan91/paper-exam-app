const optPatterns = [
  "\\[([A-D])\\]",
  "\\(([A-D])\\)",
  "（([A-D])）",
  "([A-D])[\\)\\.\\:、．\\-\\s]"
];

const optRegex = new RegExp("(?:^|\\s+|[\\n\\r]+)(?:" + optPatterns.join("|") + ")\\s*([\\s\\S]*?)(?=(?:(?:^|\\s+|[\\n\\r]+)(?:" + optPatterns.join("|") + "))|$)", "gi");

const line1 = `[A] Apple  [B] Banana  [C] Cherry  [D] Date`;
let m;
console.log("Testing single line:");
while ((m = optRegex.exec(line1)) !== null) {
  const key = m[1] || m[2] || m[3] || m[4];
  console.log(`Option ${key}: "${m[5].trim()}"`);
}

const line2 = `(A) Apple    (B) Banana\n(C) Cherry   (D) Date`;
optRegex.lastIndex = 0;
console.log("\nTesting 2x2 lines:");
while ((m = optRegex.exec(line2)) !== null) {
  const key = m[1] || m[2] || m[3] || m[4];
  console.log(`Option ${key}: "${m[5].trim()}"`);
}
