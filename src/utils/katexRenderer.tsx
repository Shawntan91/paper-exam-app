"use client";

import React, { useMemo } from "react";
import katex from "katex";

interface MathTextProps {
  content?: string | null;
  text?: string | null;
  className?: string;
  block?: boolean;
}

export const MathText: React.FC<MathTextProps> = ({
  content,
  text: textProp,
  className = "",
  block = false,
}) => {
  const raw = content !== undefined ? content : textProp;

  const renderedHtml = useMemo(() => {
    if (!raw) return "";

    let text = raw
      // Auto-heal ASCII control chars accidentally produced from unescaped JSON LaTeX commands
      .replace(/\r(angle|ightarrow)/g, "\\r$1")
      .replace(/(\\langle[^$\n]*?)(?:\r|[ \t]*)angle\b/g, "$1\\rangle")
      .replace(/\t(ext|heta|imes|o\b)/g, "\\t$1")
      .replace(/\x08(ar|eta)/g, "\\b$1")
      .replace(/\f(rac)/g, "\\f$1")
      // Heal common unclosed math fragments ending with \langle...\bar{x}y without closing \rangle$
      .replace(/(\$\([^$\n]*\\langle[^$\n]*?)[ \t\r]*$/gm, (_, expr) => {
        if (expr.split("$").length % 2 === 0) {
          const closed = expr.includes("\\rangle") ? expr : `${expr}\\rangle`;
          return `${closed}$`;
        }
        return expr;
      });

    // 0. Clean isolated colons and bracket colons: "】：", "）：", "**：", line-starting colons
    text = text
      .replace(/【(参考|标准)答案】[：:\s]+([A-G]+)/g, "【$1答案】$2")
      .replace(/【核心考点】[：:\s]+/g, "【核心考点】")
      .replace(/】[：:]\s*/g, "】 ")
      .replace(/）\*\*[：:]\s*/g, "）** ")
      .replace(/\*\*[：:]\s*/g, "** ")
      .replace(/(^|\n)[：:\s]+/g, "$1");

    // 1. Safe storage for KaTeX expressions to protect them from Markdown parsing
    const mathTokens: string[] = [];
    const saveMath = (rendered: string) => {
      const idx = mathTokens.length;
      mathTokens.push(rendered);
      return `@@MATH_TOKEN_${idx}@@`;
    };

    const renderKatex = (tex: string, isBlock: boolean) => {
      try {
        return katex.renderToString(tex.trim(), {
          displayMode: isBlock,
          throwOnError: false,
        });
      } catch (err) {
        return `<code>${tex}</code>`;
      }
    };

    // Extract block math $$...$$ or \[...\]
    text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, math) => {
      return saveMath(`<div class="my-2 overflow-x-auto">${renderKatex(math, true)}</div>`);
    });
    text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_, math) => {
      return saveMath(`<div class="my-2 overflow-x-auto">${renderKatex(math, true)}</div>`);
    });

    // Extract inline math $...$ (supports single-newline wrapped formulas, avoids double-newline paragraph breaks & currency)
    text = text.replace(/\$([^$]+?)\$/g, (full, math) => {
      if (math.includes("\n\n")) return full;
      // Avoid matching currency pairs like "$10 ... $20" in English prose
      if (/^\d/.test(math.trim()) && /[a-zA-Z\u4e00-\u9fa5]{4,}/.test(math) && !/\\/.test(math)) {
        return full;
      }
      return saveMath(renderKatex(math.replace(/\s*\n\s*/g, " "), false));
    });
    text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_, math) => {
      return saveMath(renderKatex(math, false));
    });

    // Extract obvious un-delimited LaTeX commands
    const latexPattern = /(\\(?:lim|frac|sqrt|int|sum|alpha|beta|gamma|theta|lambda|pi|infty|rightarrow|to|partial|matrix|times|le|ge|ne|pm|langle|bar)[\w\s\\_{}^+\-*/=(),.]{2,})/g;
    text = text.replace(latexPattern, (match) => {
      if (match.includes("<span") || match.includes("<div") || match.includes("@@MATH_TOKEN_")) return match;
      return saveMath(renderKatex(match, false));
    });

    // Escape literal crystallographic direction brackets like <110> or <11-20> outside math tokens
    // so dangerouslySetInnerHTML does not swallow them as unknown HTML tags.
    text = text.replace(/<([0-9\-][^>\n]{0,24})>/g, "&lt;$1&gt;");

    // 2. Parse Markdown Formatting
    const lines = text.split("\n");
    const parsedLines: string[] = [];
    let inList = false;
    let listType: "ul" | "ol" = "ul";
    let inQuote = false;
    const quoteLines: string[] = [];

    const flushQuote = () => {
      if (inQuote) {
        parsedLines.push(
          `<blockquote class="my-2 pl-3 py-1.5 border-l-4 border-indigo-400 bg-indigo-50/70 rounded-r-lg text-[0.92em] italic space-y-1">${quoteLines.join("<br />")}</blockquote>`
        );
        quoteLines.length = 0;
        inQuote = false;
      }
    };

    const flushList = () => {
      if (inList) {
        parsedLines.push(listType === "ul" ? "</ul>" : "</ol>");
        inList = false;
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Markdown table block
      if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
        flushQuote();
        flushList();
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith("|") && lines[i].trim().endsWith("|")) {
          tableLines.push(lines[i].trim());
          i++;
        }
        i--;
        const rows = tableLines
          .filter((l) => !/^\|[\s:\-|]+\|$/.test(l))
          .map((l) =>
            l
              .replace(/^\||\|$/g, "")
              .split("|")
              .map((c) => c.trim())
          );
        if (rows.length > 0) {
          const headCells = rows[0]
            .map((cell) => `<th class="border border-slate-200 px-3 py-2 text-left font-bold bg-slate-100/90 text-slate-800">${cell}</th>`)
            .join("");
          const bodyRows = rows
            .slice(1)
            .map(
              (row) =>
                `<tr class="even:bg-slate-50/60">${row
                  .map((cell) => `<td class="border border-slate-200 px-3 py-2 align-top leading-relaxed">${cell}</td>`)
                  .join("")}</tr>`
            )
            .join("");
          parsedLines.push(
            `<div class="my-3 overflow-x-auto"><table class="w-full text-[0.9em] border-collapse border border-slate-200 rounded-xl overflow-hidden"><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>`
          );
        }
        continue;
      }

      // Horizontal rule
      if (/^---{2,}$/.test(trimmed)) {
        flushQuote();
        flushList();
        parsedLines.push('<hr class="my-3 border-slate-200" />');
        continue;
      }

      // Blockquote
      if (trimmed.startsWith(">")) {
        flushList();
        inQuote = true;
        const qContent = trimmed.replace(/^>\s?/, "");
        quoteLines.push(qContent);
        continue;
      } else {
        flushQuote();
      }

      // Headings
      if (trimmed.startsWith("#### ")) {
        flushList();
        const headingText = trimmed.replace(/^####\s+/, "");
        parsedLines.push(
          `<h4 class="font-bold text-[0.95em] mt-3 mb-1 flex items-center gap-1.5">📌 ${headingText}</h4>`
        );
        continue;
      }
      if (trimmed.startsWith("### ")) {
        flushList();
        const headingText = trimmed.replace(/^###\s+/, "");
        parsedLines.push(
          `<h3 class="font-bold text-[1.05em] mt-4 mb-2 pb-1 border-b border-indigo-100 flex items-center gap-2">💡 ${headingText}</h3>`
        );
        continue;
      }
      if (trimmed.startsWith("## ")) {
        flushList();
        const headingText = trimmed.replace(/^##\s+/, "");
        parsedLines.push(
          `<h2 class="font-bold text-[1.1em] mt-4 mb-2 pb-1 border-b border-slate-200">🔍 ${headingText}</h2>`
        );
        continue;
      }

      // Unordered list item (- or *)
      const ulMatch = trimmed.match(/^[-*]\s+(.*)$/);
      if (ulMatch) {
        if (!inList || listType !== "ul") {
          flushList();
          parsedLines.push('<ul class="my-2 space-y-1.5">');
          inList = true;
          listType = "ul";
        }
        parsedLines.push(
          `<li class="flex items-start gap-2 text-[0.95em] leading-relaxed"><span class="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-2 flex-shrink-0"></span><span class="flex-1">${ulMatch[1]}</span></li>`
        );
        continue;
      }

      // Ordered list item (1. 2. )
      const olMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
      if (olMatch) {
        if (!inList || listType !== "ol") {
          flushList();
          parsedLines.push('<ol class="my-2 space-y-1.5 list-none">');
          inList = true;
          listType = "ol";
        }
        parsedLines.push(
          `<li class="flex items-start gap-2 text-[0.95em] leading-relaxed"><span class="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded bg-indigo-100 text-indigo-800 font-bold font-mono text-[0.78em] mt-0.5 flex-shrink-0">${olMatch[1]}</span><span class="flex-1">${olMatch[2]}</span></li>`
        );
        continue;
      }

      // Normal line
      flushList();
      if (trimmed === "") {
        parsedLines.push('<div class="h-2"></div>');
      } else {
        parsedLines.push(`<div>${trimmed}</div>`);
      }
    }

    flushQuote();
    flushList();

    let processed = parsedLines.join("");

    // Inline elements: Bold **text** (protect long fill-in-the-blank underscores from being treated as __bold__)
    processed = processed.replace(/\*\*([^*]+?)\*\*/g, '<strong class="font-bold">$1</strong>');
    processed = processed.replace(/(?<!_)__([^_\s][^_]*?[^_\s]|[^_\s])__(?!_)/g, '<strong class="font-bold">$1</strong>');

    // Inline elements: Code `code`
    processed = processed.replace(
      /`([^`]+)`/g,
      '<code class="px-1.5 py-0.5 bg-slate-100 text-indigo-700 font-mono text-[11px] rounded border border-slate-200/80 mx-0.5">$1</code>'
    );

    // 3. Restore KaTeX Math Tokens
    processed = processed.replace(/@@MATH_TOKEN_(\d+)@@/g, (_, idx) => {
      return mathTokens[parseInt(idx, 10)] || "";
    });

    return processed;
  }, [raw]);

  const hasBlockTags =
    block ||
    renderedHtml.includes("<div") ||
    renderedHtml.includes("<h2") ||
    renderedHtml.includes("<h3") ||
    renderedHtml.includes("<h4") ||
    renderedHtml.includes("<ul") ||
    renderedHtml.includes("<ol") ||
    renderedHtml.includes("<blockquote");

  if (hasBlockTags) {
    return (
      <div
        className={`math-rendered break-words leading-relaxed ${className}`}
        dangerouslySetInnerHTML={{ __html: renderedHtml }}
      />
    );
  }

  return (
    <span
      className={`math-rendered break-words leading-relaxed ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};

export default MathText;
