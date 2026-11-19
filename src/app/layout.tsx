import type { Metadata, Viewport } from "next";
import "./globals.css";
import "katex/dist/katex.min.css";
import GlobalBackground from "@/components/common/GlobalBackground";
import CloudSyncBootstrap from "@/components/common/CloudSyncBootstrap";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#ffffff",
};

export const metadata: Metadata = {
  title: "在线选择题考试系统 | 试卷智能识别与在线判分",
  description: "上传 PDF/Word/图片 试卷，自动提取选择题，支持 LaTeX 公式、图表保留、真实倒计时与 AI 双重辅助判分。",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="flex flex-col min-h-screen relative antialiased">
        <GlobalBackground />
        {children}
        <CloudSyncBootstrap />
      </body>
    </html>
  );
}
