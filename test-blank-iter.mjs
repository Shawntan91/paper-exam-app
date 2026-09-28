function parseTextWithClozeBlanks(text) {
  const blankRegex = /(?:\[(\d{1,2})\]|___(\d{1,2})___|\((\d{1,2})\)|(?:\b(\d{1,2})\s*_{2,}))/g;
  const segments = [];
  let lastIndex = 0;
  let m;

  while ((m = blankRegex.exec(text)) !== null) {
    if (m.index > lastIndex) {
      segments.push({ isBlank: false, text: text.slice(lastIndex, m.index) });
    }
    const num = parseInt(m[1] || m[2] || m[3] || m[4], 10);
    segments.push({ isBlank: true, blankNum: num, text: m[0] });
    lastIndex = blankRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ isBlank: false, text: text.slice(lastIndex) });
  }

  return segments;
}

const text = "The ethical implications [1] are profound. Some argue that (2) is good, while others 3 _____ say no. Also ___4___ exists.";
const segs = parseTextWithClozeBlanks(text);
console.log("Parsed segments:", segs);