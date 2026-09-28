const chunk = `
Section I Use of English
Directions:
Read the following text. Choose the best word(s) for each numbered blank and mark A, B, C or D on the ANSWER SHEET. (10 points)

The ethical implications of neuroscience are profound. When researchers can monitor brain activity, [1] privacy concerns emerge. Some argue that neural data should be [2] protected, whereas others believe open access accelerates medicine.

1. [A] genuine [B] artificial [C] minimal [D] superficial
2. [A] strictly [B] loosely [C] rarely [D] barely
`;

const qMatchOld = /(?:^|\n+)(?:(?:第\s*(\d{1,3})\s*题)|(?:Question\s*(\d{1,3}))|(?:Q(\d{1,3}))|(?:\(?（?\[?(\d{1,3})[\)\]）]?[、．\.:：\s]+)|(?:（(\d{1,3})）\s*)|(?:\((\d{1,3})\)\s*)|(?:\[(\d{1,3})\]\s*))/g.exec(chunk);
console.log("Old qMatch index:", qMatchOld ? qMatchOld.index : null);
console.log("Old matched text:", qMatchOld ? qMatchOld[0] : null);

const qMatchNew = /(?:^|\n+)\s*(?:(?:第\s*(\d{1,3})\s*题)|(?:Question\s*(\d{1,3}))|(?:Q(\d{1,3}))|(?:\(?（?\[?(\d{1,3})[\)\]）]?[、．\.:：\s]+))\s*(?:\[A\]|\(A\)|（A）|A[\)\.\:、．\-]|\bA\s+)/i.exec(chunk);
console.log("New qMatch index:", qMatchNew ? qMatchNew.index : null);
console.log("New matched text:", qMatchNew ? qMatchNew[0] : null);