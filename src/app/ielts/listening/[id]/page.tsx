import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/common/Header";
import { loadJsonCached } from "@/lib/server/dataLoader";
import ListeningExamClient, { ListeningExam } from "./ListeningExamClient";

interface PageProps {
  params: { id: string };
}

function findListeningExam(id: string): ListeningExam | null {
  const allSets = loadJsonCached<ListeningExam[]>("ieltsListeningExams.json");
  if (!Array.isArray(allSets)) return null;
  return allSets.find((s) => s.id === id) || null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const exam = findListeningExam(params.id);
  if (!exam) {
    return {
      title: "剑桥雅思听力真题 | 剑桥雅思真题中心",
      description: "剑桥雅思原版音频播放、自动判分与精听原文对照。",
    };
  }
  return {
    title: `${exam.title} | 剑桥雅思真题中心`,
    description: `${exam.title}：${exam.subtitle || "原版四部分听力音频、原位填空与自动判分。"}`,
  };
}

export default function IeltsListeningPage({ params }: PageProps) {
  const exam = findListeningExam(params.id);

  if (!exam) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Header
          title="剑桥雅思听力真题"
          subtitle="原版音频播放 · 自动判分 · 听力原文对照"
        />
        <div className="max-w-3xl mx-auto p-8 text-center space-y-4">
          <p className="text-rose-600 font-bold">未找到该套听力试卷（{params.id}）</p>
          <Link
            href="/ielts"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            <ArrowLeft className="w-4 h-4" /> 返回雅思真题中心
          </Link>
        </div>
      </div>
    );
  }

  return <ListeningExamClient initialExam={exam} />;
}
