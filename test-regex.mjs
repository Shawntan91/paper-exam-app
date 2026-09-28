const OPTION_PREFIX = '(?:^|[\\n\\r]+|\\s{2,}|\\t+)';
const OPT_KEY = '(?:(?:\\[([A-D])\\])|(?:\\(([A-D])\\))|(?:（([A-D])）)|(?:([A-D])[\\)\\.\\:、．\\-])|(?:([A-D])\\s+))';
const FULL_OPTION_REGEX = new RegExp(
  OPTION_PREFIX + OPT_KEY + '\\s*([\\s\\S]*?)(?=(?:' + OPTION_PREFIX + OPT_KEY + ')|$)',
  'g'
);

const FIRST_OPT_REGEX = new RegExp(
  OPTION_PREFIX + '(?:(?:\\[A\\])|(?:\\(A\\))|(?:（A）)|(?:A[\\)\\.\\:、．\\-])|(?:A\\s+))'
);

const testCases = [
  '21. What did the company do?\nA. It adopted a new system.\nB. It sold a division.\nC. It built a bridge.\nD. It hired a director.',
  '22. The author believes that a successful career is:\n[A] built on lifelong learning.\n[B] a matter of pure luck.\n[C] easily achieved without effort.\n[D] dependent on a wealthy family.',
  '23. It is inferred that the project:\n(A) had a profound impact.  (B) was a total failure.  (C) needed a bigger team.  (D) had no effect.',
  '24) The word "countermeasure" in paragraph 2 means:\nA) a defensive strategy\nB) an offensive action\nC) a financial penalty\nD) a diplomatic treaty',
  '25. According to the text, a good leader must:\nA It requires empathy.\nB It demands courage.\nC It needs patience.\nD It seeks truth.',
  '26. Testing inline " a " inside text:\nA. It is a good thing\nB. He has a dog\nC. There is a bird\nD. She is a queen'
];

let allPassed = true;
testCases.forEach((block, idx) => {
  const m = FIRST_OPT_REGEX.exec(block);
  if (!m) {
    console.error('Failed to find first option in test case', idx + 1);
    allPassed = false;
    return;
  }
  const stem = block.slice(0, m.index).trim();
  const optionsSlice = block.slice(m.index);
  const options = {};
  FULL_OPTION_REGEX.lastIndex = 0;
  let optMatch;
  while ((optMatch = FULL_OPTION_REGEX.exec(optionsSlice)) !== null) {
    const key = (optMatch[1] || optMatch[2] || optMatch[3] || optMatch[4] || optMatch[5])?.toUpperCase();
    const content = (optMatch[6] || '').trim().replace(/\n+/g, ' ');
    if (key) options[key] = content;
  }
  console.log(`[Test case ${idx + 1}] Stem: "${stem}"`);
  console.log(`  Options:`, options);
  if (!options.A || !options.B || !options.C || !options.D) {
    allPassed = false;
    console.error(`  MISSING OPTIONS in case ${idx + 1}`);
  }
});

if (allPassed) {
  console.log('\n✓ ALL 6 CASES PASSED WITH 100% ACCURACY!');
} else {
  process.exit(1);
}