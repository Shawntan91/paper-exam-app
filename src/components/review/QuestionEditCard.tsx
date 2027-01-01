"use client";

import React, { useState } from "react";
import { Question, OptionKey, QuestionType } from "@/types/question";
import MathText from "@/utils/katexRenderer";
import {
  Trash2,
  Edit3,
  Check,
  AlertTriangle,
  Image as ImageIcon,
  CheckCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface QuestionEditCardProps {
  question: Question;
  index: number;
  onUpdate: (updated: Question) => void;
  onDelete: (id: string) => void;
}

export const QuestionEditCard: React.FC<QuestionEditCardProps> = ({
  question,
  index,
  onUpdate,
  onDelete,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [showPassage, setShowPassage] = useState(false);

  const [draftNumber, setDraftNumber] = useState(question.number);
  const [draftType, setDraftType] = useState<QuestionType>(question.type);
  const [draftPoints, setDraftPoints] = useState<number>(
    question.points ?? (question.type === "multiple_choice" ? 2 : 1)
  );
  const [draftContent, setDraftContent] = useState(question.content);
  const [draftOptions, setDraftOptions] = useState({ ...question.options });
  const [draftImage, setDraftImage] = useState(question.image || "");
  const [draftOfficialAns, setDraftOfficialAns] = useState<string>(
    question.officialAnswer || ""
  );
  const [draftPassageTitle, setDraftPassageTitle] = useState(question.passageTitle || "");
  const [draftPassageContent, setDraftPassageContent] = useState(question.passageContent || "");

  const handleSave = () => {
    onUpdate({
      ...question,
      number: Number(draftNumber),
      type: draftType,
      points: Number(draftPoints) || (draftType === "multiple_choice" ? 2 : 1),
      content: draftContent,
      options: draftOptions,
      image: draftImage.trim() || null,
      officialAnswer:
        draftOfficialAns.trim()
          ? draftType === "fill_in_blank"
            ? draftOfficialAns.trim()
            : draftOfficialAns.trim().toUpperCase()
          : null,
      statusWarning:
        draftType !== "fill_in_blank" && (!draftOptions.C || !draftOptions.D)
          ? "⚠️ 可能存在选项识别错误"
          : null,
      passageTitle: draftPassageTitle.trim() || null,
      passageContent: draftPassageContent.trim() || null,
    });
    setIsEditing(false);
  };

  const ALL_OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];
  const optionKeys: OptionKey[] = ALL_OPTION_KEYS.filter((key) => {
    if (isEditing) {
      return (
        ["A", "B", "C", "D"].includes(key) ||
        (draftOptions[key] !== undefined && draftOptions[key] !== null)
      );
    }
    const val = question.options[key];
    return val !== undefined && val !== null && val.trim() !== "";
  });
  const isMulti = question.type === "multiple_choice";
  const isFillBlank = question.type === "fill_in_blank";

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:border-slate-300 transition">
      {/* Attached Reading Passage preview if any */}
      {question.passageContent && (
        <div className="mb-4 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <BookOpen className="w-4 h-4 text-blue-600" />
              <span>关联英语阅读文章：{question.passageTitle || "Passage"}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowPassage(!showPassage)}
              className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1 font-medium"
            >
              <span>{showPassage ? "收起文章" : "展开全文阅读"}</span>
              {showPassage ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showPassage && (
            <div className="mt-3 pt-3 border-t border-slate-200 text-xs text-slate-700 font-serif leading-relaxed whitespace-pre-line max-h-60 overflow-y-auto pr-2">
              {question.passageContent}
            </div>
          )}
        </div>
      )}

      {/* Header Bar */}
      <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 font-bold text-sm flex items-center justify-center">
            {question.number}
          </span>

          <span
            className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
              isFillBlank
                ? "bg-teal-100 text-teal-800 border border-teal-200"
                : isMulti
                ? "bg-purple-100 text-purple-800 border border-purple-200"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {isFillBlank
              ? `${question.questionType || "填空题"} (${question.points ?? 1}分)`
              : isMulti
              ? `${question.questionType || "多项选择题"} (${question.points ?? 2}分)`
              : `${question.questionType || "单项选择题"} (${question.points ?? 1}分)`}
          </span>

          {question.sourcePage && (
            <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
              来源：试卷第 {question.sourcePage} 页
            </span>
          )}

          {question.ocrConfidence !== undefined && (
            <span
              className={`text-xs px-2 py-0.5 rounded font-medium ${
                question.ocrConfidence >= 0.9
                  ? "bg-emerald-50 text-emerald-700"
                  : question.ocrConfidence >= 0.7
                  ? "bg-amber-50 text-amber-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              置信度: {Math.round(question.ocrConfidence * 100)}%
            </span>
          )}

          {question.statusWarning && (
            <span className="flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
              <AlertTriangle className="w-3.5 h-3.5" />
              {question.statusWarning}
            </span>
          )}

          {question.officialAnswer && (
            <span className="text-xs px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" />
              官方答案: {question.officialAnswer}
            </span>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          {!isEditing ? (
            <>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="flex items-center gap-1 text-xs text-slate-600 hover:text-blue-600 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-blue-300 transition"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>编辑题目与分值</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(question.id)}
                className="flex items-center gap-1 text-xs text-slate-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition"
                title="删除本题"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center gap-1 text-xs bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg font-semibold shadow-sm transition"
            >
              <Check className="w-3.5 h-3.5" />
              <span>保存修改</span>
            </button>
          )}
        </div>
      </div>

      {/* Content View / Edit */}
      {isEditing ? (
        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">题号</label>
              <input
                type="number"
                value={draftNumber}
                onChange={(e) => setDraftNumber(Number(e.target.value))}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">题型</label>
              <select
                value={draftType}
                onChange={(e) => {
                  const newType = e.target.value as QuestionType;
                  setDraftType(newType);
                  setDraftPoints(newType === "multiple_choice" ? 2 : 1);
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm font-medium"
              >
                <option value="single_choice">单选题</option>
                <option value="multiple_choice">多选题</option>
                <option value="fill_in_blank">填空题</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">分值 (分)</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="20"
                value={draftPoints}
                onChange={(e) => setDraftPoints(Number(e.target.value))}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                官方答案
              </label>
              <input
                type="text"
                placeholder={draftType === "fill_in_blank" ? "输入填空标准答案" : draftType === "multiple_choice" ? "如: ACD" : "如: A"}
                value={draftOfficialAns}
                onChange={(e) =>
                  setDraftOfficialAns(
                    draftType === "fill_in_blank" ? e.target.value : e.target.value.toUpperCase()
                  )
                }
                className={`w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm font-bold text-blue-600 ${draftType === "fill_in_blank" ? "" : "uppercase"}`}
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">图片 URL</label>
              <input
                type="text"
                placeholder="可选图片链接"
                value={draftImage}
                onChange={(e) => setDraftImage(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">题干内容 (支持 LaTeX 公式)</label>
            <textarea
              rows={3}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
            />
          </div>

          {/* Reading Passage Editor */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2 mb-2">
              <label className="text-xs font-bold text-slate-700">英语阅读文章 (选填，供阅读理解题使用)</label>
              <input
                type="text"
                placeholder="篇章名称 (如 Passage 1)"
                value={draftPassageTitle}
                onChange={(e) => setDraftPassageTitle(e.target.value)}
                className="px-2 py-1 border border-slate-300 rounded text-xs w-36"
              />
            </div>
            <textarea
              rows={4}
              placeholder="可粘贴本题所属的英语阅读文章正文..."
              value={draftPassageContent}
              onChange={(e) => setDraftPassageContent(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-serif leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {optionKeys.map((key) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  选项 {key} {(!draftOptions[key] && (key === "C" || key === "D")) && <span className="text-amber-500 font-normal">(待补充)</span>}
                </label>
                <input
                  type="text"
                  value={draftOptions[key] || ""}
                  placeholder={`输入选项 ${key} 内容`}
                  onChange={(e) =>
                    setDraftOptions({ ...draftOptions, [key]: e.target.value })
                  }
                  className={`w-full px-3 py-1.5 border rounded-lg text-sm ${
                    !draftOptions[key] ? "border-amber-300 bg-amber-50/30" : "border-slate-300"
                  }`}
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              保存修改
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="text-base text-slate-900 leading-relaxed font-normal">
            <MathText content={question.content} />
          </div>

          {question.image && (
            <div className="my-3 p-2 bg-slate-50 rounded-xl border border-slate-200 inline-block max-w-full">
              <img
                src={question.image}
                alt={`第 ${question.number} 题插图`}
                className="max-h-56 max-w-full rounded object-contain"
              />
            </div>
          )}

          {isFillBlank ? (
            <div className="px-3.5 py-2.5 rounded-xl bg-teal-50/60 border border-teal-200 text-xs text-teal-900 flex items-center justify-between gap-2">
              <span className="font-semibold">填空题作答区域（机考时直接输入文本作答）</span>
              {question.officialAnswer && (
                <span className="font-mono font-bold text-teal-700">参考答案：{question.officialAnswer}</span>
              )}
            </div>
          ) : (() => {
            const editMaxLen = optionKeys.reduce(
              (mx, k) => Math.max(mx, (question.options[k] || "").trim().length),
              0
            );
            const editCompactTriple = optionKeys.length === 3 && editMaxLen <= 16;
            const editCompactGrid = !editCompactTriple && optionKeys.length >= 6 && editMaxLen <= 22;
            const editGridCls = editCompactTriple
              ? "grid grid-cols-1 sm:grid-cols-3 auto-rows-fr gap-2.5 pt-1"
              : editCompactGrid
              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr gap-2.5 pt-1"
              : "grid grid-cols-1 auto-rows-fr gap-2.5 pt-1";
            const editHeightCls = editCompactTriple || editCompactGrid
              ? "min-h-[48px] h-full items-center"
              : editMaxLen > 52
              ? "min-h-[56px] h-full items-center"
              : "min-h-[48px] h-full items-center";

            return (
          <div className={editGridCls}>
            {optionKeys.map((key) => {
              const val = question.options[key];
              const isMissing = !val;

              return (
                <div
                  key={key}
                  className={`flex gap-3 p-3 rounded-xl border text-sm transition ${editHeightCls} ${
                    isMissing
                      ? "border-amber-200 bg-amber-50/50 text-amber-800"
                      : "border-slate-200 bg-slate-50/50 text-slate-800"
                  }`}
                >
                  <span
                    className={`w-6 h-6 flex items-center justify-center font-semibold text-xs flex-shrink-0 ${
                      isMulti
                        ? "rounded-md border-2 border-purple-400 bg-purple-50 text-purple-800"
                        : "rounded-full bg-white border border-slate-300 text-slate-700"
                    }`}
                  >
                    {key}
                  </span>
                  <div className="flex-1 min-w-0 leading-relaxed">
                    {isMissing ? (
                      <span className="text-amber-600 text-xs italic flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        选项疑似缺失，点击右上角“编辑”补充
                      </span>
                    ) : (
                      <MathText content={val} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};

export default QuestionEditCard;
