import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "剑桥雅思真题中心（剑15–21 阅读 + 听力） | 雅思全真机考练习",
  description:
    "剑桥雅思 15–21 全套 28 套学术阅读分屏模考与 28 套原版音频听力精听，自动判分、预估 Band 换算与错题本复盘。",
};

export default function IeltsHubLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
