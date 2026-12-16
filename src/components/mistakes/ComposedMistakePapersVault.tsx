"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  FolderArchive,
  Play,
  FileCheck2,
  RotateCcw,
  Trash2,
  ChevronDown,
  ChevronUp,
  PlusCircle,
  Clock,
  CheckCircle2,
  FileText,
} from "lucide-react";
import { ComposedPaperSummary } from "@/utils/mistakePaperBuilder";

interface ComposedMistakePapersVaultProps {
  papers: ComposedPaperSummary[];
  expanded: boolean;
  onToggleExpand: () => void;
  onOpenBuilder: () => void;
  onDeletePaper: (paper: ComposedPaperSummary) => void;
}

const INITIAL_VISIBLE_COUNT = 6;

function formatTime(ts?: number): string {
  if (!ts) return "刚刚";
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${min}`;
}

/**
 * Dedicated storage vault on /mistakes for all composed mistake exams.
 */
export default function ComposedMistakePapersVault({
  papers,
  expanded,
  onToggleExpand,
  onOpenBuilder,
  onDeletePaper,
}: ComposedMistakePapersVaultProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [showAllCards, setShowAllCards] = useState<boolean>(false);

  const subjectTabs = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of papers) {
      map.set(p.subjectLabel, (map.get(p.subjectLabel) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [papers]);

  const activeSubjectFilter =
    subjectFilter === "all" || subjectTabs.some(([label]) => label === subjectFilter)
      ? subjectFilter
      : "all";

  const visibleList = useMemo(() => {
    const filtered =
      activeSubjectFilter === "all"
        ? papers
        : papers.filter((p) => p.subjectLabel === activeSubjectFilter);
    if (showAllCards || filtered.length <= INITIAL_VISIBLE_COUNT) {
      return { items: filtered, totalFiltered: filtered.length };
    }
    return {
      items: filtered.slice(0, INITIAL_VISIBLE_COUNT),
      totalFiltered: filtered.length,
    };
  }, [papers, activeSubjectFilter, showAllCards]);

  const counts = useMemo(() => {
    let ready = 0;
    let inProgress = 0;
    let submitted = 0;
    for (const p of papers) {
      if (p.status === "submitted") submitted++;
      else if (p.status === "in_progress") inProgress++;
      else ready++;
    }
    return { ready, inProgress, submitted };
  }, [papers]);

  return (
    <section
      id="composed-mistake-papers-vault"
      className="bg-white rounded-3xl border border-emerald-200/90 shadow-sm mb-6 overflow-hidden"
    >
      {/* Header Bar */}
      <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-emerald-50/80 via-white to-indigo-50/60 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0 border border-emerald-200">
            <FolderArchive className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                我的错题组卷库
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                共 {papers.length} 套
              </span>
              {papers.length > 0 && (
                <span className="text-[11px] text-slate-500 font-medium">
                  待开考 {counts.ready} · 作答中 {counts.inProgress} · 已交卷 {counts.submitted}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              生成的错题卷统一存放在此处并自动云同步；已包含的错题在连续组新卷时会自动跳过（删除组卷即可释放题目）。
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onOpenBuilder}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>组新试卷</span>
          </button>
          <button
            type="button"
            onClick={onToggleExpand}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
          >
            <span>{expanded ? "收起" : "展开"}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Body */}
      {expanded && (
        <div className="p-4 sm:p-5 space-y-4">
          {papers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
                <FileText className="w-5 h-5" />
              </div>
              <div className="text-xs font-bold text-slate-700">
                暂无已生成的错题组卷
              </div>
              <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                点击「错题组卷」并选择「存库并继续下一套」或「存入我的试卷库」，生成的试卷都会集中保存在这里。
              </p>
            </div>
          ) : (
            <>
              {/* Optional subject pills */}
              {subjectTabs.length > 1 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSubjectFilter("all")}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                      activeSubjectFilter === "all"
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    全部 ({papers.length})
                  </button>
                  {subjectTabs.map(([label, cnt]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setSubjectFilter(label)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                        activeSubjectFilter === label
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {label} ({cnt})
                    </button>
                  ))}
                </div>
              )}

              {/* Grid of stored mistake papers */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleList.items.map((paper) => {
                  const isSubmitted = paper.status === "submitted";
                  const isInProgress = paper.status === "in_progress";

                  return (
                    <div
                      key={paper.examId}
                      className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition ${
                        isSubmitted
                          ? "bg-gradient-to-br from-emerald-50/50 via-white to-white border-emerald-200"
                          : isInProgress
                          ? "bg-gradient-to-br from-blue-50/60 via-white to-white border-blue-200"
                          : "bg-slate-50/50 border-slate-200 hover:border-indigo-300"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[10px] font-bold">
                              {paper.subjectLabel}
                            </span>
                            {isSubmitted ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>
                                  已交卷
                                  {paper.score !== undefined
                                    ? ` · ${paper.score}/${paper.totalPoints}分`
                                    : ""}
                                </span>
                              </span>
                            ) : isInProgress ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                <span>
                                  作答中 · {paper.answeredCount}/{paper.questionCount}
                                </span>
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-white text-slate-600 border border-slate-200 text-[10px] font-bold">
                                待开考
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeletePaper(paper)}
                            title="删除这份错题组卷（释放其中错题）"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 leading-snug line-clamp-2">
                          {paper.title}
                        </h3>

                        <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
                          <span>
                            {paper.questionCount} 题 · 满分 {paper.totalPoints} 分
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{paper.durationMinutes} 分钟</span>
                          </span>
                          <span>更新于 {formatTime(paper.updatedAt)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        {isSubmitted ? (
                          <>
                            <Link
                              href={`/result/${paper.examId}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-2xs"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              <span>查看解析与报告</span>
                            </Link>
                            <Link
                              href={`/exam/${paper.examId}?retake=true`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>重考</span>
                            </Link>
                          </>
                        ) : (
                          <Link
                            href={`/exam/${paper.examId}`}
                            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-white text-xs font-bold transition shadow-2xs ${
                              isInProgress
                                ? "bg-blue-600 hover:bg-blue-700"
                                : "bg-indigo-600 hover:bg-indigo-700"
                            }`}
                          >
                            <Play className="w-3.5 h-3.5 fill-white" />
                            <span>{isInProgress ? "继续做题" : "开始做题"}</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {visibleList.totalFiltered > INITIAL_VISIBLE_COUNT && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAllCards((v) => !v)}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                  >
                    <span>
                      {showAllCards
                        ? "只显示最近 6 套"
                        : `展开全部 ${visibleList.totalFiltered} 套错题组卷`}
                    </span>
                    {showAllCards ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
