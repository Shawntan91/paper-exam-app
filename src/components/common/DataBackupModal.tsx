"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Download,
  Upload,
  Database,
  CheckCircle2,
  AlertCircle,
  FileJson,
  Layers,
  BookOpen,
  Sparkles,
  RefreshCw,
  HardDrive,
} from "lucide-react";
import {
  getLocalDataStats,
  exportBackupToFile,
  restoreFromBackup,
  RestoreStats,
  BackupDataPayload,
} from "@/utils/backupRestore";

interface DataBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRestored?: () => void;
}

export const DataBackupModal: React.FC<DataBackupModalProps> = ({
  isOpen,
  onClose,
  onRestored,
}) => {
  const [stats, setStats] = useState({
    examCount: 0,
    resultCount: 0,
    mistakeCount: 0,
    vocabCount: 0,
    sizeKb: 0,
  });

  const [activeTab, setActiveTab] = useState<"export" | "import">("export");
  const [exportLoading, setExportLoading] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<BackupDataPayload["meta"] | null>(null);
  const [rawJsonText, setRawJsonText] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [restoreResult, setRestoreResult] = useState<RestoreStats | null>(null);
  const [showReplaceConfirm, setShowReplaceConfirm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setStats(getLocalDataStats());
      setErrorMsg(null);
      setRestoreResult(null);
      setSelectedFile(null);
      setFilePreview(null);
      setRawJsonText("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExport = async () => {
    setExportLoading(true);
    try {
      await exportBackupToFile();
    } catch (e: any) {
      setErrorMsg(e.message || "导出失败，请重试");
    } finally {
      setExportLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".json")) {
      setErrorMsg("请上传 .json 格式的备份文件");
      return;
    }

    setErrorMsg(null);
    setRestoreResult(null);
    setSelectedFile(file);

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      setRawJsonText(text);
      try {
        const parsed = JSON.parse(text);
        if (parsed?.meta?.app === "paper-exam-app") {
          const lsData = parsed.localStorageData || {};
          let realExamCount = parsed.meta.summary?.examCount || 0;
          let realMistakeCount = parsed.meta.summary?.mistakeCount || 0;
          let realVocabCount = parsed.meta.summary?.vocabCount || 0;
          try {
            if (lsData["paper_exam_recents"]) {
              const r = JSON.parse(lsData["paper_exam_recents"]);
              if (Array.isArray(r)) realExamCount = r.length;
            }
            if (lsData["paper_mistake_bank"]) {
              const m = JSON.parse(lsData["paper_mistake_bank"]);
              if (Array.isArray(m)) realMistakeCount = m.length;
            }
            if (lsData["paper_vocab_records_v1"]) {
              const v = JSON.parse(lsData["paper_vocab_records_v1"]);
              if (v && typeof v === "object") realVocabCount = Object.keys(v).length;
            }
          } catch {}
          setFilePreview({
            ...parsed.meta,
            summary: {
              ...parsed.meta.summary,
              examCount: realExamCount,
              mistakeCount: realMistakeCount,
              vocabCount: realVocabCount,
            },
          });
        } else {
          setErrorMsg("该文件不属于本站备份数据，缺少 paper-exam-app 标识");
          setFilePreview(null);
        }
      } catch {
        setErrorMsg("JSON 语法解析失败，文件可能已损坏");
        setFilePreview(null);
      }
    };
    reader.readAsText(file);
  };

  const handleExecuteRestore = async () => {
    if (!rawJsonText) {
      setErrorMsg("请先选择备份文件");
      return;
    }

    if (restoreMode === "replace") {
      setShowReplaceConfirm(true);
      return;
    }

    await performRestore();
  };

  const performRestore = async () => {
    setShowReplaceConfirm(false);
    setImportLoading(true);
    setErrorMsg(null);

    try {
      const res = await restoreFromBackup(rawJsonText, restoreMode);
      setRestoreResult(res);
      setStats(getLocalDataStats());
      if (onRestored) onRestored();
    } catch (err: any) {
      const msg = err?.message || "";
      if (
        msg.toLowerCase().includes("quota") ||
        err?.name === "QuotaExceededError"
      ) {
        setErrorMsg(
          "浏览器存储空间超限（Safari 本地配额约为 5MB）。已自动为您精简旧缓存，建议勾选【全量清空覆盖】模式后再次点击确认恢复。"
        );
      } else {
        setErrorMsg(msg || "恢复数据失败");
      }
    } finally {
      setImportLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div
        className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/70 via-white to-indigo-50/40">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                全站学习数据备份与恢复
              </h2>
              <p className="text-xs text-slate-500">
                跨设备同步、换电脑备考、清理浏览器缓存无忧
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="p-3 bg-slate-50/80 border-b border-slate-100 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("export")}
            className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "export"
                ? "bg-white text-blue-700 shadow-xs border border-blue-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Download className="w-4 h-4" />
            <span>导出数据备份 (.json)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("import")}
            className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "import"
                ? "bg-white text-indigo-700 shadow-xs border border-indigo-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>恢复数据到本设备</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB 1: 导出 */}
          {activeTab === "export" && (
            <div className="space-y-4">
              <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4">
                <span className="text-xs font-bold text-slate-700 block mb-2">
                  当前设备本地学习数据资产：
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                    <span className="text-[11px] text-slate-400 block">试卷与成绩</span>
                    <span className="text-base font-extrabold text-blue-600 font-mono">
                      {stats.examCount}
                    </span>
                    <span className="text-[10px] text-slate-500 block">套记录</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                    <span className="text-[11px] text-slate-400 block">我的错题本</span>
                    <span className="text-base font-extrabold text-rose-600 font-mono">
                      {stats.mistakeCount}
                    </span>
                    <span className="text-[10px] text-slate-500 block">道题目</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                    <span className="text-[11px] text-slate-400 block">高频词背诵</span>
                    <span className="text-base font-extrabold text-emerald-600 font-mono">
                      {stats.vocabCount}
                    </span>
                    <span className="text-[10px] text-slate-500 block">个单词</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                    <span className="text-[11px] text-slate-400 block">本地存储体积</span>
                    <span className="text-base font-extrabold text-slate-700 font-mono">
                      {stats.sizeKb}
                    </span>
                    <span className="text-[10px] text-slate-500 block">KB</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-100 text-xs text-slate-600 leading-relaxed space-y-1">
                <div className="font-bold text-blue-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>导出包涵盖全部内容：</span>
                </div>
                <p>• 历史真题/模拟卷作答记录与所有已交卷详细成绩单</p>
                <p>• 个人错题本与掌握状态标记、连续答对次数</p>
                <p>• 考研英语 1000 词背诵进度、模糊/已掌握词条</p>
                <p>• 个人考场作答偏好、VIP 激活凭证、自定义背景配置</p>
              </div>

              <button
                type="button"
                onClick={handleExport}
                disabled={exportLoading}
                className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-2xl font-bold text-sm shadow-md shadow-blue-500/20 transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>{exportLoading ? "正在打包导出..." : "一键下载全站备份文件 (.json)"}</span>
              </button>
            </div>
          )}

          {/* TAB 2: 恢复 */}
          {activeTab === "import" && (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleFileChange}
                className="hidden"
              />

              {filePreview ? (
                <div className="p-4 rounded-2xl bg-indigo-50/70 border-2 border-indigo-200 space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <FileJson className="w-5 h-5 text-indigo-600" />
                      <div>
                        <span className="text-xs font-bold text-indigo-950 block">
                          识别到有效备份文件
                        </span>
                        <span className="text-[11px] text-slate-500">
                          备份时间：{filePreview.exportedAtFormatted}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-bold cursor-pointer"
                    >
                      重新选择
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center pt-1 border-t border-indigo-100">
                    <div className="bg-white/80 p-2 rounded-xl">
                      <span className="text-[10px] text-slate-400 block">试卷记录</span>
                      <span className="text-xs font-bold text-indigo-900 font-mono">
                        {filePreview.summary.examCount} 套
                      </span>
                    </div>
                    <div className="bg-white/80 p-2 rounded-xl">
                      <span className="text-[10px] text-slate-400 block">错题数量</span>
                      <span className="text-xs font-bold text-indigo-900 font-mono">
                        {filePreview.summary.mistakeCount} 道
                      </span>
                    </div>
                    <div className="bg-white/80 p-2 rounded-xl">
                      <span className="text-[10px] text-slate-400 block">词汇进度</span>
                      <span className="text-xs font-bold text-indigo-900 font-mono">
                        {filePreview.summary.vocabCount} 词
                      </span>
                    </div>
                  </div>

                  {/* 恢复策略选择 */}
                  <div className="pt-2 border-t border-indigo-100">
                    <span className="text-xs font-bold text-slate-700 block mb-1.5">
                      选择恢复模式：
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRestoreMode("merge")}
                        className={`p-2.5 rounded-xl text-left border transition cursor-pointer ${
                          restoreMode === "merge"
                            ? "bg-white border-indigo-600 text-indigo-950 shadow-xs"
                            : "bg-white/60 border-slate-200 text-slate-600"
                        }`}
                      >
                        <div className="font-bold text-xs">✨ 增量合并（推荐）</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          保留本机现有做题记录，取两者最新掌握状态
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRestoreMode("replace")}
                        className={`p-2.5 rounded-xl text-left border transition cursor-pointer ${
                          restoreMode === "replace"
                            ? "bg-white border-rose-500 text-rose-950 shadow-xs"
                            : "bg-white/60 border-slate-200 text-slate-600"
                        }`}
                      >
                        <div className="font-bold text-xs">⚠️ 全量清空覆盖</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          将本机数据完全替换为备份文件时的状态
                        </div>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleExecuteRestore}
                    disabled={importLoading}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-md shadow-indigo-500/20 transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${importLoading ? "animate-spin" : ""}`} />
                    <span>{importLoading ? "正在导入恢复中..." : "确认恢复以上数据"}</span>
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-2xl p-8 text-center cursor-pointer transition bg-slate-50/50 hover:bg-indigo-50/20"
                >
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-inner">
                    <Upload className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-700">
                    点击选择备份的 .json 文件
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    支持此前通过本站导出的 paper_exam_backup_*.json
                  </p>
                </div>
              )}

              {/* 恢复成功反馈 */}
              {restoreResult && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2 animate-fade-in">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>数据恢复成功！全站已同步生效</span>
                  </div>
                  <div className="text-[11px] text-emerald-700 leading-snug">
                    {restoreResult.mode === "replace" ? (
                      `已恢复为备份状态：${restoreResult.examCount} 套试卷、${restoreResult.mistakeCount} 道错题`
                    ) : restoreResult.newExamsAdded === 0 &&
                      restoreResult.newMistakesAdded === 0 &&
                      restoreResult.newVocabAdded === 0 ? (
                      "没有新增记录，本地数据保持不变"
                    ) : (
                      `已成功导入恢复：新增 ${restoreResult.newExamsAdded} 套试卷、${restoreResult.newMistakesAdded} 道错题、${restoreResult.newVocabAdded} 条词汇背诵记录`
                    )}
                    {restoreResult.vipRestored ? "、VIP 权益已同步" : ""}
                    {restoreResult.themeRestored ? "、外观设置已还原" : ""}。
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 二次危险操作确认弹窗 (全量清空覆盖必须显式确认) */}
        {showReplaceConfirm && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-rose-200 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    全量清空覆盖二次确认
                  </h3>
                  <p className="text-[11px] text-slate-500">此操作不可逆，请谨慎确认</p>
                </div>
              </div>

              <div className="text-xs text-rose-800 bg-rose-50 p-3 rounded-xl border border-rose-100 leading-relaxed">
                ⚠️ <strong>警告：</strong>将清空本地未备份的所有学习数据、错题本及进行中的考试会话，覆盖后无法恢复。确定继续执行全量覆盖吗？
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReplaceConfirm(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={performRestore}
                  disabled={importLoading}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {importLoading ? "正在覆盖中..." : "确定清空并全量覆盖"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1 text-[11px]">
            <HardDrive className="w-3.5 h-3.5 text-slate-400" />
            <span>数据完全保留在你的本地设备与文件中，绝不上传第三方</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl transition cursor-pointer"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};

export default DataBackupModal;
