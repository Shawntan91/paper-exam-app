const text = `
Section I Use of English
Directions:
Read the following text. Choose the best word(s) for each numbered blank and mark A, B, C or D on the ANSWER SHEET. (10 points)

The ethical implications of neuroscience are profound. When researchers can monitor brain activity, [1] privacy concerns emerge. Some argue that neural data should be [2] protected, whereas others believe open access accelerates medicine.

1. [A] genuine [B] artificial [C] minimal [D] superficial
2. [A] strictly [B] loosely [C] rarely [D] barely
`;

const headerRegex = /(?:^|\n+)[ \t]*(?:#*\s*|【\s*|\[\s*)?(?:(?:(?:Section\s*[I一1]\s*)?(?:Use\s*of\s*English|英语知识运用|完形填空|完型填空|Cloze(?:\s*Test)?))|(?:(?:Passage|Text)\s*([A-Za-z0-9一二三四IVX]+))|(?:Reading\s*Comprehension\s*(?:(?:Passage|Text)\s*([A-Za-z0-9一二三四IVX]+))?)|(?:Directions\s*:[^\n]*(?:Questions\s*(\d+)\s*(?:to|[-~至到])\s*(\d+)|numbered\s*blanks?)[^\n]*))/gi;

let m;
while ((m = headerRegex.exec(text)) !== null) {
  console.log("Matched passage header:", m[0], "at index:", m.index);
}