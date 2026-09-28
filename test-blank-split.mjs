const CLOZE_BLANK_REGEX = /(\[(\d{1,2})\]|___(\d{1,2})___|\((\d{1,2})\)|(?:\b(\d{1,2})\s*_{2,}))/g;

const text = "The ethical implications [1] are profound. Some argue that (2) is good, while others 3 _____ say no. Also ___4___ exists.";

const tokens = text.split(CLOZE_BLANK_REGEX);
console.log("Tokens count:", tokens.length);
for (let i = 0; i < tokens.length; i++) {
  const t = tokens[i];
  if (t && /^(?:\[\d+\]|\(\d+\)|___\d+___|\d+\s*_+)$/.test(t)) {
    const num = t.replace(/\D/g, "");
    console.log(`Token [${i}]: BLANK [${num}]`);
  }
}