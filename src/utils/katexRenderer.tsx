"use client";

import React, { useMemo } from "react";
import katex from "katex";

interface MathTextProps {
  content?: string | null;
  text?: string | null;
  className?: string;
  block?: boolean;
}

export const MathText: React.FC<MathTextProps> = ({ content, text: textProp, className = "", block = false }) => {
  const renderedHtml = useMemo(() => {
    const raw = content !== undefined ? content : textProp;
    if (!raw) return "";

    let text = raw;

    // Helper to safely render KaTeX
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

    // 1. Process block math $$...$$ or \[...\]
    text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, math) => {
      return `<div class="my-2 overflow-x-auto">${renderKatex(math, true)}</div>`;
    });
    text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_, math) => {
      return `<div class="my-2 overflow-x-auto">${renderKatex(math, true)}</div>`;
    });

    // 2. Process inline math $...$ or \(...\)
    text = text.replace(/\$([^\$\n]+?)\$/g, (_, math) => {
      return renderKatex(math, false);
    });
    text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_, math) => {
      return renderKatex(math, false);
    });

    // 3. Fallback: Detect obvious LaTeX patterns if not wrapped in $ (e.g. \lim_{x\to0}\frac{...}{...})
    const latexPattern = /(\\(?:lim|frac|sqrt|int|sum|alpha|beta|gamma|theta|lambda|pi|infty|rightarrow|to|partial|matrix|times|le|ge|ne|pm)[\w\s\\_{}^+\-*/=(),.]{2,})/g;
    text = text.replace(latexPattern, (match) => {
      // Don't replace if it's already inside HTML tag
      if (match.includes("<span") || match.includes("<div")) return match;
      return renderKatex(match, false);
    });

    // Replace linebreaks with <br/>
    text = text.replace(/\n/g, "<br />");

    return text;
  }, [content]);

  return (
    <span
      className={`math-rendered break-words leading-relaxed ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};

export default MathText;
