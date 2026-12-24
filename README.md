# Paper Exam App — 多学科 AI 考研刷题与智能组卷平台

面向考研备考场景（考研英语 / 数学 / 政治 / 858 材料学）的 **AI 原生刷题与学习闭环平台**，打通「多格式试卷解析 → Human-in-the-Loop 人工校对 → 沉浸式模拟考场 → 自动判卷与 AI 错因诊断 → 错题本防重复智能组卷」全流程。

- **在线体验**：https://exam.83947162.xyz:8443/
- **体验提示**：无需注册登录，首页可直接打开免费样卷体验；进入 `/upload` 页面可使用内置的 **4 套演示试卷** 直接测试完整解析与作答流程。

---

## 核心功能一览

### 1. AI 试卷解析与人工校对流（`/upload` → `/review`）
- **多格式双通道上传**：支持分别上传试卷与参考答案（`PDF` / `DOCX` / 图片 / `TXT`）。
- **多模型 BYOK 适配 + 规则降级**：支持配置 Gemini、DeepSeek、NVIDIA NIM、OpenAI、Qwen、GLM-4、Kimi 以及本地 Ollama / vLLM / OneAPI（密钥仅保存在浏览器 `localStorage`）；未配置 API Key 或接口异常时，自动降级为**本地规则解析器**，保证零配置可用。
- **Human-in-the-Loop 校对页**：展示解析置信度与来源页码，支持考前在线增删改题与锁定官方答案，解决大模型解析长文档偶发错漏的问题。

### 2. 雅思风格分屏考场与自动判卷（`/settings` → `/exam/[id]` → `/result/[id]`）
- **沉浸式作答体验**：左右分屏对照阅读与做题，支持文本高亮划线、行内笔记、字号与高对比度切换、标记待复查、可隐藏倒计时以及键盘快捷键（`Alt+P` / `Alt+N`）。
- **多维复盘与 AI 错因诊断**：交卷后自动评分并生成五维能力雷达图与题目状态矩阵，支持按「全部 / 错题 / 未答 / 正确」筛选，并提供 **AI 错选原因诊断** 与原文定位解析。

### 3. 错题本与专项学习工具
- **错题本与防重复智能组卷（`/mistakes`）**：错题自动入库，支持按学科筛选、手动勾选或一键智能组卷（自动规避已组卷错题，独立归档）。
- **SM-2 间隔重复词库（`/vocab`）**：内置 1,300+ 考研核心词汇，支持 SM-2 记忆调度、拼写模式与 TTS 发音。
- **交互式铁碳相图实验室（`/fec`）**：面向材料学专业课，基于 SVG + PCHIP 曲线插值实现高精度铁碳相图与实时**杠杆定律**相分数计算。
- **学习报告与专注计时（`/report` · `/timer`）**：周报/全局学习统计看板，内置倒计时、秒表计次与番茄钟。

---

## 系统架构与核心链路

```mermaid
flowchart LR
    A["试卷 / 答案上传<br/>PDF / DOCX / IMG / TXT"] --> B{"解析引擎"}
    B -->|已配置 Key| C["BYOK 多模型 LLM 解析<br/>Gemini / DeepSeek / OpenAI / Ollama 等"]
    B -->|无 Key / 降级| D["本地规则解析器<br/>Regex & 结构化提取"]
    C --> E["/review 人工校对<br/>置信度 · 页码 · 在线编辑"]
    D --> E
    E --> F["/exam 分屏考场<br/>高亮 · 笔记 · 计时 · 快捷键"]
    F --> G["/result 自动判卷<br/>五维雷达图 · AI 错因诊断"]
    G --> H["/mistakes 错题本<br/>防重复智能组卷"]
    G --> I[("SQLite<br/>Server-First 持久化")]
    H --> I
```

---

## 界面预览

> 建议替换为 3 张实际截图（放入 `docs/screenshots/` 目录后取消下方注释即可）：
> - `docs/screenshots/home.png`：多学科首页与题库总览
> - `docs/screenshots/exam.png`：左右分屏沉浸式考场（带高亮/笔记）
> - `docs/screenshots/result-and-fec.png`：AI 错因诊断或铁碳相图交互实验室

<!--
![首页总览](docs/screenshots/home.png)
![分屏考场](docs/screenshots/exam.png)
![交互式铁碳相图](docs/screenshots/fec.png)
-->

---

## 技术栈

- **前端框架**：Next.js 14 (App Router) · React 18 · TypeScript 5
- **样式与渲染**：Tailwind CSS 3 · Lucide React · KaTeX（数学公式渲染） · SVG（交互式铁碳相图）
- **文档与 AI 解析**：`pdf-parse` · `mammoth`（DOCX） · 自研多模型 LLM 适配与本地规则降级解析层
- **数据持久化**：`better-sqlite3`（Server-First 存储架构 + 防覆盖保护）

---

## 项目结构

```text
paper-exam-app/
├── src/
│   ├── app/                # Next.js App Router 页面与 API 路由
│   │   ├── api/            # 试卷解析、记录存储、错题与 AI 诊断接口
│   │   ├── upload/         # 试卷上传与 BYOK 模型配置
│   │   ├── review/         # Human-in-the-Loop 解析校对
│   │   ├── exam/[id]/      # 左右分屏模拟考场
│   │   ├── result/[id]/    # 自动判卷、雷达图与 AI 错因诊断
│   │   ├── mistakes/       # 错题本与智能组卷
│   │   ├── vocab/          # SM-2 考研词库
│   │   ├── fec/            # 交互式铁碳相图实验室
│   │   ├── report/         # 学习数据看板
│   │   └── timer/          # 专注计时器
│   ├── components/         # 模块化 UI 组件
│   ├── lib/server/         # SQLite 数据库、记录存取、鉴权与安全层
│   ├── utils/              # PDF/DOCX/OCR/LLM 解析器与评分引擎
│   └── data/               # 题库与词库数据
├── public/                 # 静态资源
└── scripts/                # 数据处理与辅助脚本
```

---

## 本地运行

### 1. 安装依赖
```bash
npm install
```

### 2. 配置环境变量（可选）
复制 `.env.example` 为 `.env.local`：
```bash
cp .env.example .env.local
```

所有 AI / OCR 变量均为**可选项**——不配置也可通过本地基础规则模式或在前端页面 BYOK 弹窗中临时配置 Key：
```env
AI_API_KEY=
AI_BASE_URL=
AI_MODEL=
OCR_API_KEY=
```

### 3. 启动开发服务器
```bash
npm run dev
```
启动后访问 `http://localhost:3000`。
