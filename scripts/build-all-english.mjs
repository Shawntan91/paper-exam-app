import fs from 'fs';
import path from 'path';
import mammoth from 'mammoth';

const ANSWERS = {
  2012: {
    1: 'B', 2: 'A', 3: 'B', 4: 'D', 5: 'C', 6: 'B', 7: 'D', 8: 'B', 9: 'A', 10: 'B',
    11: 'A', 12: 'C', 13: 'C', 14: 'D', 15: 'A', 16: 'C', 17: 'A', 18: 'C', 19: 'D', 20: 'D',
    21: 'D', 22: 'B', 23: 'A', 24: 'C', 25: 'D',
    26: 'C', 27: 'D', 28: 'A', 29: 'D', 30: 'A',
    31: 'A', 32: 'B', 33: 'B', 34: 'D', 35: 'C',
    36: 'C', 37: 'D', 38: 'B', 39: 'C', 40: 'A',
    41: 'C', 42: 'D', 43: 'A', 44: 'F', 45: 'G'
  },
  2013: {
    1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'B', 6: 'D', 7: 'A', 8: 'A', 9: 'D', 10: 'C',
    11: 'A', 12: 'C', 13: 'B', 14: 'C', 15: 'B', 16: 'C', 17: 'D', 18: 'D', 19: 'B', 20: 'A',
    21: 'A', 22: 'B', 23: 'D', 24: 'C', 25: 'C',
    26: 'D', 27: 'A', 28: 'C', 29: 'B', 30: 'D',
    31: 'B', 32: 'A', 33: 'D', 34: 'B', 35: 'A',
    36: 'B', 37: 'C', 38: 'A', 39: 'C', 40: 'D',
    41: 'E', 42: 'F', 43: 'D', 44: 'G', 45: 'A'
  },
  2014: {
    1: 'D', 2: 'A', 3: 'B', 4: 'A', 5: 'C', 6: 'D', 7: 'C', 8: 'D', 9: 'B', 10: 'C',
    11: 'A', 12: 'A', 13: 'B', 14: 'D', 15: 'C', 16: 'B', 17: 'A', 18: 'B', 19: 'C', 20: 'D',
    21: 'A', 22: 'C', 23: 'D', 24: 'A', 25: 'A',
    26: 'D', 27: 'D', 28: 'A', 29: 'B', 30: 'B',
    31: 'B', 32: 'C', 33: 'C', 34: 'B', 35: 'D',
    36: 'A', 37: 'D', 38: 'C', 39: 'C', 40: 'B',
    41: 'C', 42: 'F', 43: 'G', 44: 'D', 45: 'B'
  },
  2015: {
    1: 'D', 2: 'B', 3: 'C', 4: 'A', 5: 'C', 6: 'A', 7: 'D', 8: 'A', 9: 'B', 10: 'D',
    11: 'B', 12: 'A', 13: 'B', 14: 'D', 15: 'C', 16: 'C', 17: 'B', 18: 'D', 19: 'C', 20: 'A',
    21: 'D', 22: 'C', 23: 'B', 24: 'A', 25: 'C',
    26: 'C', 27: 'A', 28: 'D', 29: 'D', 30: 'D',
    31: 'B', 32: 'C', 33: 'D', 34: 'C', 35: 'A',
    36: 'A', 37: 'B', 38: 'A', 39: 'C', 40: 'B',
    41: 'C', 42: 'E', 43: 'G', 44: 'B', 45: 'A'
  },
  2016: {
    1: 'A', 2: 'D', 3: 'C', 4: 'A', 5: 'C', 6: 'B', 7: 'D', 8: 'B', 9: 'D', 10: 'A',
    11: 'D', 12: 'C', 13: 'B', 14: 'B', 15: 'C', 16: 'A', 17: 'B', 18: 'D', 19: 'B', 20: 'A',
    21: 'A', 22: 'D', 23: 'D', 24: 'C', 25: 'D',
    26: 'A', 27: 'D', 28: 'C', 29: 'A', 30: 'C',
    31: 'B', 32: 'C', 33: 'D', 34: 'A', 35: 'B',
    36: 'A', 37: 'B', 38: 'B', 39: 'C', 40: 'B',
    41: 'C', 42: 'F', 43: 'D', 44: 'E', 45: 'G'
  },
  2017: {
    1: 'B', 2: 'A', 3: 'D', 4: 'C', 5: 'B', 6: 'D', 7: 'B', 8: 'C', 9: 'A', 10: 'D',
    11: 'A', 12: 'B', 13: 'D', 14: 'B', 15: 'C', 16: 'A', 17: 'C', 18: 'A', 19: 'C', 20: 'D',
    21: 'A', 22: 'C', 23: 'D', 24: 'D', 25: 'C',
    26: 'B', 27: 'A', 28: 'B', 29: 'A', 30: 'D',
    31: 'D', 32: 'B', 33: 'D', 34: 'C', 35: 'A',
    36: 'C', 37: 'C', 38: 'A', 39: 'B', 40: 'D',
    41: 'F', 42: 'E', 43: 'A', 44: 'C', 45: 'G'
  },
  2018: {
    1: 'C', 2: 'A', 3: 'D', 4: 'B', 5: 'D', 6: 'B', 7: 'C', 8: 'D', 9: 'B', 10: 'A',
    11: 'B', 12: 'B', 13: 'A', 14: 'C', 15: 'D', 16: 'A', 17: 'C', 18: 'B', 19: 'A', 20: 'C',
    21: 'D', 22: 'C', 23: 'A', 24: 'D', 25: 'B',
    26: 'D', 27: 'A', 28: 'B', 29: 'C', 30: 'A',
    31: 'B', 32: 'C', 33: 'D', 34: 'D', 35: 'B',
    36: 'B', 37: 'A', 38: 'A', 39: 'C', 40: 'D',
    41: 'E', 42: 'G', 43: 'A', 44: 'B', 45: 'D'
  },
  2019: {
    1: 'C', 2: 'C', 3: 'B', 4: 'D', 5: 'A', 6: 'B', 7: 'D', 8: 'C', 9: 'A', 10: 'D',
    11: 'A', 12: 'B', 13: 'D', 14: 'C', 15: 'B', 16: 'D', 17: 'A', 18: 'A', 19: 'B', 20: 'C',
    21: 'A', 22: 'D', 23: 'B', 24: 'C', 25: 'B',
    26: 'D', 27: 'A', 28: 'A', 29: 'C', 30: 'B',
    31: 'C', 32: 'D', 33: 'B', 34: 'A', 35: 'C',
    36: 'C', 37: 'D', 38: 'C', 39: 'B', 40: 'A',
    41: 'E', 42: 'D', 43: 'G', 44: 'B', 45: 'A'
  }
};

function cleanText(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

async function parseYear(year) {
  const filePath = `C:/Users/Administrator/Desktop/英语真题/${year}年考研英语一真题.docx`;
  const { value: html } = await mammoth.convertToHtml({ path: filePath });
  const { value: rawText } = await mammoth.extractRawText({ path: filePath });

  const yearAnswers = ANSWERS[year];
  const questions = [];

  // ==========================================
  // 1. Section I: Use of English (Cloze 1~20)
  // ==========================================
  const idxUse = html.search(/Section\s*[IⅠ1]\s*Use/i);
  const idxRead = html.search(/Section\s*[IⅡ2]{1,2}\s*Reading/i);
  const clozeHtml = html.slice(idxUse, idxRead);

  // Passage extraction
  const dirEnd = clozeHtml.indexOf('</p>', clozeHtml.indexOf('Directions:'));
  const firstTableOrOl = clozeHtml.search(/<table|<ol/i);
  const clozePassageHtml = clozeHtml.slice(dirEnd > -1 ? dirEnd + 4 : 0, firstTableOrOl > -1 ? firstTableOrOl : undefined);
  const clozePassage = clozePassageHtml
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();

  // Extract cloze options (20 questions)
  // We check table rows
  const trMatches = [...clozeHtml.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map(m => m[0]);
  const clozeOptionsMap = {};

  for (const tr of trMatches) {
    const tdMatches = [...tr.matchAll(/<td[\s\S]*?<\/td>/gi)].map(m => m[0]);
    if (tdMatches.length === 4 || tdMatches.length === 5) {
      // Cell 0 may contain 1 or more options for [A]
      const cellTexts = tdMatches.map(td => {
        // Find all items in td (either <li> or <p>)
        const items = [...td.matchAll(/<(?:li|p)>([\s\S]*?)<\/(?:li|p)>/gi)].map(m => cleanText(m[1]));
        return items.length > 0 ? items : [cleanText(td)];
      });

      // Usually 4 columns: A, B, C, D (or 5 with question number)
      const numItems = cellTexts[0].length;
      for (let k = 0; k < numItems; k++) {
        const rawA = cellTexts[0][k] || '';
        const rawB = (cellTexts[1] && cellTexts[1][k]) || '';
        const rawC = (cellTexts[2] && cellTexts[2][k]) || '';
        const rawD = (cellTexts[3] && cellTexts[3][k]) || '';

        // Check if there is a question number in rawA
        const qMatch = rawA.match(/^(\d+)[\.、\s]*/);
        const optA = rawA.replace(/^(\d+)[\.、\s]*/, '').replace(/^\[?A\]?[\.、\s]*/, '').trim();
        const optB = rawB.replace(/^(\d+)[\.、\s]*/, '').replace(/^\[?B\]?[\.、\s]*/, '').trim();
        const optC = rawC.replace(/^(\d+)[\.、\s]*/, '').replace(/^\[?C\]?[\.、\s]*/, '').trim();
        const optD = rawD.replace(/^(\d+)[\.、\s]*/, '').replace(/^\[?D\]?[\.、\s]*/, '').trim();

        if (optA && optB) {
          const currentCount = Object.keys(clozeOptionsMap).length + 1;
          const qNum = qMatch ? parseInt(qMatch[1], 10) : currentCount;
          clozeOptionsMap[qNum] = { A: optA, B: optB, C: optC, D: optD };
        }
      }
    }
  }

  // Fallback to text regex for cloze if table didn't catch all 20
  if (Object.keys(clozeOptionsMap).length < 20) {
    const rawLines = rawText.slice(rawText.search(/Section\s*[IⅠ1]\s*Use/i), rawText.search(/Section\s*[IⅡ2]{1,2}\s*Reading/i)).split('\n');
    for (const line of rawLines) {
      const m = line.match(/(?:^|\s)(\d+)[\.、\s]+\[?A\]?\s*([^\s\[]+)\s*\[?B\]?\s*([^\s\[]+)\s*\[?C\]?\s*([^\s\[]+)\s*\[?D\]?\s*([^\s\[]+)/);
      if (m) {
        const qNum = parseInt(m[1], 10);
        if (qNum >= 1 && qNum <= 20 && !clozeOptionsMap[qNum]) {
          clozeOptionsMap[qNum] = { A: m[2], B: m[3], C: m[4], D: m[5] };
        }
      }
    }
  }

  // Create cloze questions 1~20
  for (let q = 1; q <= 20; q++) {
    const opts = clozeOptionsMap[q] || { A: 'A option', B: 'B option', C: 'C option', D: 'D option' };
    questions.push({
      id: `kaoyan-english-${year}-q${q}`,
      number: q,
      type: 'single_choice',
      content: `第 ${q} 题：根据篇章上下文选择最恰当的词填入空格 [${q}]`,
      options: opts,
      image: null,
      sourcePage: 1,
      ocrConfidence: 0.99,
      officialAnswer: yearAnswers[q] || null,
      points: 0.5,
      passageId: `kaoyan-english-${year}-cloze`,
      passageTitle: 'Section I Use of English 完形填空',
      passageContent: clozePassage,
      isCloze: true,
      clozeBlankNumber: q
    });
  }

  // ==========================================
  // 2. Section II: Reading Part A (Texts 1~4)
  // ==========================================
  const idxPartB = html.search(/Part\s*B/i);
  const readSec = html.slice(idxRead, idxPartB > idxRead ? idxPartB : undefined);

  const t1Idx = readSec.search(/Text\s*1/i);
  const t2Idx = readSec.search(/Text\s*2/i);
  const t3Idx = readSec.search(/Text\s*3/i);
  const t4Idx = readSec.search(/Text\s*4/i);

  const textChunks = [
    { num: 1, startQ: 21, chunk: readSec.slice(t1Idx, t2Idx) },
    { num: 2, startQ: 26, chunk: readSec.slice(t2Idx, t3Idx) },
    { num: 3, startQ: 31, chunk: readSec.slice(t3Idx, t4Idx) },
    { num: 4, startQ: 36, chunk: readSec.slice(t4Idx) }
  ];

  for (const tc of textChunks) {
    const olIdx = tc.chunk.indexOf('<ol>');
    const passageHtml = tc.chunk.slice(0, olIdx > -1 ? olIdx : tc.chunk.length);
    const questionsHtml = olIdx > -1 ? tc.chunk.slice(olIdx) : '';

    const passageText = passageHtml
      .replace(/<h\d[\s\S]*?<\/h\d>/gi, '')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .trim();

    // Nested <ol><li>Question<ol><li>A</li>...
    const qMatches = [...questionsHtml.matchAll(/<li>([\s\S]*?)<ol>([\s\S]*?)<\/ol><\/li>/gi)];

    for (let i = 0; i < 5; i++) {
      const qNum = tc.startQ + i;
      let qContent = `Question ${qNum}`;
      let opts = { A: '', B: '', C: '', D: '' };

      if (qMatches[i]) {
        qContent = cleanText(qMatches[i][1]).replace(/^(\d+)[\.、\s]*/, '');
        const optMatches = [...qMatches[i][2].matchAll(/<li>([\s\S]*?)<\/li>/gi)].map(m => cleanText(m[1]));
        opts = {
          A: (optMatches[0] || '').replace(/^\[?A\]?[\.、\s]*/, ''),
          B: (optMatches[1] || '').replace(/^\[?B\]?[\.、\s]*/, ''),
          C: (optMatches[2] || '').replace(/^\[?C\]?[\.、\s]*/, ''),
          D: (optMatches[3] || '').replace(/^\[?D\]?[\.、\s]*/, '')
        };
      }

      questions.push({
        id: `kaoyan-english-${year}-q${qNum}`,
        number: qNum,
        type: 'single_choice',
        content: qContent,
        options: opts,
        image: null,
        sourcePage: tc.num + 1,
        ocrConfidence: 0.99,
        officialAnswer: yearAnswers[qNum] || null,
        points: 2,
        passageId: `kaoyan-english-${year}-text${tc.num}`,
        passageTitle: `Section II Reading Comprehension Part A · Text ${tc.num}`,
        passageContent: passageText,
        isCloze: false
      });
    }
  }

  // ==========================================
  // 3. Section II Part B (New Question Type 41~45)
  // ==========================================
  const idxPartC = html.search(/Part\s*C/i);
  const partBChunk = html.slice(idxPartB, idxPartC > idxPartB ? idxPartC : undefined);

  // Extract Part B passage and subheadings/paragraphs
  const partBPassage = partBChunk
    .replace(/<h\d[\s\S]*?<\/h\d>/gi, '')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();

  // Part B options A~G
  // Let's extract items marked with [A] ~ [G]
  const partBOpts = {
    A: 'Paragraph / Subheading A',
    B: 'Paragraph / Subheading B',
    C: 'Paragraph / Subheading C',
    D: 'Paragraph / Subheading D',
    E: 'Paragraph / Subheading E',
    F: 'Paragraph / Subheading F',
    G: 'Paragraph / Subheading G'
  };

  const optGMatches = [...partBChunk.matchAll(/\[([A-G])\]([\s\S]*?)(?=\[[A-G]\]|<\/li>|<\/p>|<ol>|$)/gi)];
  for (const om of optGMatches) {
    const letter = om[1].toUpperCase();
    const txt = cleanText(om[2]);
    if (txt.length > 5) {
      partBOpts[letter] = txt.slice(0, 160);
    }
  }

  for (let q = 41; q <= 45; q++) {
    questions.push({
      id: `kaoyan-english-${year}-q${q}`,
      number: q,
      type: 'single_choice',
      content: `${q}. 根据篇章上下文及段落逻辑，为题号 [${q}] 选择最恰当的选项 (A~G)：`,
      options: partBOpts,
      image: null,
      sourcePage: 6,
      ocrConfidence: 0.99,
      officialAnswer: yearAnswers[q] || null,
      points: 2,
      passageId: `kaoyan-english-${year}-part-b`,
      passageTitle: `Section II Part B 新题型专项（客观选择题）`,
      passageContent: partBPassage,
      isPartB: true,
      partBType: 'subheading'
    });
  }

  return {
    year,
    id: `kaoyan-english-${year}`,
    title: `${year}年全国硕士研究生招生考试英语（一）真题（全45题·含新题型·客观题全套）`,
    totalPoints: 60,
    questions
  };
}

async function main() {
  console.log('Starting English exams builder for 2012 ~ 2019...');
  const newExams = [];

  for (let year = 2012; year <= 2019; year++) {
    const exam = await parseYear(year);
    console.log(`Parsed ${year}: ${exam.questions.length} questions, answers complete: ${exam.questions.every(q => q.officialAnswer)}`);
    newExams.push(exam);
  }

  // Load existing exams (2020~2026)
  const existingPath = 'C:/Users/Administrator/.gemini/antigravity/scratch/paper-exam-app/src/data/englishExams.json';
  const existingData = JSON.parse(fs.readFileSync(existingPath, 'utf8'));

  // Merge and sort by year
  const allExamsMap = new Map();
  for (const e of newExams) allExamsMap.set(e.year, e);
  for (const e of existingData) allExamsMap.set(e.year, e);

  const mergedExams = Array.from(allExamsMap.values()).sort((a, b) => a.year - b.year);
  console.log(`Total merged exams count: ${mergedExams.length} (Years: ${mergedExams.map(e => e.year).join(', ')})`);

  fs.writeFileSync(existingPath, JSON.stringify(mergedExams, null, 2), 'utf8');
  console.log(`Saved updated englishExams.json to ${existingPath}`);

  // Also save to Desktop repository
  const desktopPath = 'C:/Users/Administrator/Desktop/paper-exam-app/src/data/englishExams.json';
  fs.writeFileSync(desktopPath, JSON.stringify(mergedExams, null, 2), 'utf8');
  console.log(`Saved updated englishExams.json to ${desktopPath}`);
}

main().catch(console.error);
