import pdfParse from "pdf-parse";

export interface PdfParseResult {
  text: string;
  totalPages: number;
  isScanned: boolean;
  isGarbled: boolean;
  pageTexts: string[];
}

export function detectGarbledText(text: string): boolean {
  const clean = text.replace(/\s+/g, "");
  if (clean.length < 50) return false;

  const cjkMatches = clean.match(/[\u4e00-\u9fa5]/g) || [];
  const asciiLetterMatches = clean.match(/[a-zA-Z]/g) || [];
  const cjkRatio = cjkMatches.length / clean.length;
  const asciiRatio = asciiLetterMatches.length / clean.length;

  const bizarreMatches =
    clean.match(
      /[\u0080-\u00bf\u00c0-\u024f\u0250-\u036f\u0370-\u03ff\u0400-\u04ff\u0500-\u05ff\u0600-\u06ff\ue000-\uf8ff]/g
    ) || [];
  const bizarreRatio = bizarreMatches.length / clean.length;

  const weirdPunctuation =
    clean.match(/[!"#$%&'()*+,\-/:;<=>?@[\\\]^_`{|}~]/g) || [];
  const punctRatio = weirdPunctuation.length / clean.length;

  // Garbled font PDF signature:
  // Embedded font has no ToUnicode CMap; text extracted is mostly random symbols & extended Latin/Greek/Cyrillic
  return cjkRatio < 0.12 && (bizarreRatio > 0.15 || (bizarreRatio > 0.08 && punctRatio > 0.25));
}

export async function parsePdfBuffer(buffer: Buffer): Promise<PdfParseResult> {
  const pageTexts: string[] = [];

  const data = await pdfParse(buffer, {
    pagerender: function (pageData: any) {
      return pageData.getTextContent().then(function (textContent: any) {
        let lastY, text = "";
        for (let item of textContent.items) {
          if (lastY == item.transform[5] || !lastY) {
            text += item.str;
          } else {
            text += "\n" + item.str;
          }
          lastY = item.transform[5];
        }
        pageTexts.push(text);
        return text;
      });
    },
  });

  const totalPages = data.numpages || 1;
  const fullText = data.text || "";

  // Check if PDF is a scanned image (very few characters extracted compared to pages)
  const avgCharsPerPage = fullText.trim().length / Math.max(1, totalPages);
  const isScanned = avgCharsPerPage < 35;
  const isGarbled = detectGarbledText(fullText);

  return {
    text: fullText,
    totalPages,
    isScanned,
    isGarbled,
    pageTexts,
  };
}

