function detectGarbledText(text) {
  const clean = text.replace(/\s+/g, '');
  if (clean.length < 50) return false;
  const cjkMatches = clean.match(/[\u4e00-\u9fa5]/g) || [];
  const asciiLetterMatches = clean.match(/[a-zA-Z]/g) || [];
  const cjkRatio = cjkMatches.length / clean.length;
  const asciiRatio = asciiLetterMatches.length / clean.length;
  const bizarreMatches = clean.match(/[\u0080-\u00bf\u00c0-\u024f\u0250-\u036f\u0370-\u03ff\u0400-\u04ff\u0500-\u05ff\u0600-\u06ff\ue000-\uf8ff]/g) || [];
  const bizarreRatio = bizarreMatches.length / clean.length;
  const weirdPunctuation = clean.match(/[!"#$%&'()*+,\-/:;<=>?@[\\\]^_`{|}~]/g) || [];
  const punctRatio = weirdPunctuation.length / clean.length;

  return cjkRatio < 0.12 && (bizarreRatio > 0.15 || (bizarreRatio > 0.08 && punctRatio > 0.25));
}

const garbledSample = '1. 1921        ，      !"#$%&),/01。1004 5，6 7:=ADGJM1O，67RTWYZ,]`cf，ij loruwz"}~、 „…ˆ‰Š，ŒŽ  •„™。z"AœŸ¢¥¦©，ij •„¬®¬ ²、uwz"}~,µ¸¹¼  A. ½ÀÁÂÃ}ÅÆÉÌÏÒÕ B. •ØÚÛÞà,ÌÏâå C. oruè é¼ì íðñó D. ÆÉöù}ÅúüÿĀăŸĆĈ ,  ċĎ 【ċĎ】A';
const normalChinese = '1. 1921年中国共产党成立，是中华民族发展史上开天辟地的大事变。100多年来，不管形势和任务如何变化，不管遇到什么样的惊涛骇浪，我们党都始终把握历史主动。A. 拥有马克思主义科学理论指导 B. 坚持与时俱进的理论创新';
const normalEnglish = '1. What did people originally think about personal computers? A. They were only suitable for specialized scientific research. B. They would soon become completely obsolete.';

console.log('Garbled sample detected:', detectGarbledText(garbledSample));
console.log('Normal Chinese detected:', detectGarbledText(normalChinese));
console.log('Normal English detected:', detectGarbledText(normalEnglish));
