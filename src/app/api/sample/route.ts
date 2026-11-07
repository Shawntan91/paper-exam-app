import { NextRequest, NextResponse } from "next/server";
import { Question } from "@/types/question";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "math";

  if (type === "cloze") {
    const clozePassageText = `Section I Use of English
Directions:
Read the following text. Choose the best word(s) for each numbered blank and mark A, B, C or D.

Ancient philosophers and modern psychologists agree that human happiness rarely depends entirely on external circumstances. Even when people achieve what they believe is the [1] goal of life—whether wealth, status, or fame—the feeling of satisfaction is often surprisingly [2]. Within months, individuals adjust to their new circumstances and return to their baseline emotional state, a psychological phenomenon [3] as the hedonic treadmill.

Researchers have long sought to understand why this adaptation occurs so [4]. One theory suggests that evolutionary survival favored individuals who were never completely [5] with what they had, since constant striving drove our ancestors to seek more resources and [6] potential dangers. However, in modern societies where basic needs are largely [7], this perpetual desire can lead to chronic dissatisfaction [8] than sustained fulfillment.

Fortunately, recent studies demonstrate that certain deliberate practices can help individuals [9] the hedonic treadmill. First, cultivating gratitude allows people to [10] what they already possess rather than lamenting what they lack. Regularly expressing appreciation has been shown to enhance interpersonal relationships and [11] overall psychological resilience. Second, investing in meaningful experiences rather than material possessions creates memories that tend to [12] in emotional value over time. While the novelty of a new gadget inevitably [13], the joy of a shared journey or learned skill often deepens with recollection.

Finally, contributing to the welfare of others provides a powerful sense of [14]. When individuals engage in altruistic acts, neurological reward centers are [15], releasing hormones that promote enduring contentment. This suggests that true well-being is not a prize to be [16] captured and hoarded, but an ongoing process [17] through social connection and purposeful action.

In conclusion, although human beings are biologically [18] to seek more, we possess the cognitive flexibility to redirect our focus. By choosing gratitude, experiential growth, and generosity [19] endless acquisition, we can construct lives of profound and [20] happiness.`;

    const rawClozeData = [
      {
        num: 1,
        options: { A: "temporary", B: "ultimate", C: "accidental", D: "superficial" },
        answer: "B",
        exp: "【考研完形考点·形容词辨析】此处修饰 goal of life（人生目标）。ultimate goal 意为“终极目标”，符合语境“即使用户达成了他们认为的人生终极目标”，故选 B [ultimate]；temporary（暂时的）、accidental（意外的）、superficial（肤浅的）均不合文意。",
      },
      {
        num: 2,
        options: { A: "complex", B: "intense", C: "painful", D: "brief" },
        answer: "D",
        exp: "【考研完形考点·语境线索与反义对应】前句提到达成终极目标，破折号后用 surprisingly 转折，后文紧接着解释“Within months, individuals adjust... and return to baseline”（数月之内就适应并回到了初始状态），说明满意感是“短暂的”，故选 D [brief]；intense（强烈的）、painful（痛苦的）、complex（复杂的）均不符合。",
      },
      {
        num: 3,
        options: { A: "known", B: "regarded", C: "described", D: "defined" },
        answer: "A",
        exp: "【考研完形考点·固定搭配】known as... 意为“被称为……”，过去分词短语作后置定语。regard 需与 as 搭配时通常为 be regarded as，而在作单纯定语修饰 phenomenon 时，known as 最为地道自然，故选 A [known]。",
      },
      {
        num: 4,
        options: { A: "roughly", B: "rarely", C: "reliably", D: "reluctantly" },
        answer: "C",
        exp: "【考研完形考点·副词辨析与逻辑连贯】前文指出人总是会数月内适应并回到基准线，因此研究者探讨为何这种适应发生得如此“必然/稳定”，故选 C [reliably]；rarely（罕见地）、reluctantly（勉强地）与上文客观事实相反。",
      },
      {
        num: 5,
        options: { A: "familiar", B: "satisfied", C: "associated", D: "compatible" },
        answer: "B",
        exp: "【考研完形考点·固定搭配与语义对比】be satisfied with 表示“对……感到满足”。后半句紧接着说明“constant striving drove our ancestors to seek more resources”（不断进取促使祖先寻求更多资源），因此祖先从不对已有的一切感到完全“满足”，故选 B [satisfied]。",
      },
      {
        num: 6,
        options: { A: "exaggerate", B: "ignore", C: "generate", D: "anticipate" },
        answer: "D",
        exp: "【考研完形考点·动宾搭配】祖先通过不断进取来寻找资源并“防范/预见”潜在危险。anticipate potential dangers 意为“预见潜在威胁”，逻辑严密，故选 D [anticipate]；ignore（忽视）、generate（产生）、exaggerate（夸大）均违背进化生存逻辑。",
      },
      {
        num: 7,
        options: { A: "met", B: "exposed", C: "replaced", D: "challenged" },
        answer: "A",
        exp: "【考研完形考点·习惯搭配】meet basic needs 为英语固定搭配，意为“满足基本需求”，在被动语态中为 basic needs are largely met，故选 A [met]；exposed（暴露）、replaced（替代）、challenged（挑战）不合搭配。",
      },
      {
        num: 8,
        options: { A: "better", B: "other", C: "rather", D: "less" },
        answer: "C",
        exp: "【考研完形考点·逻辑连词】rather than 意为“而不是”，在此连接并列宾语 chronic dissatisfaction 与 sustained fulfillment，表达“带来长期的不满而非持续的充实感”，故选 C [rather]。",
      },
      {
        num: 9,
        options: { A: "mimic", B: "overcome", C: "accelerate", D: "extend" },
        answer: "B",
        exp: "【考研完形考点·动词辨析】Fortunately 转折引入积极对策，研究表明刻意练习有助于人们“克服/摆脱”享乐适应轮的宿命，故选 B [overcome]；mimic（模仿）、accelerate（加速）、extend（延长）不符合句意。",
      },
      {
        num: 10,
        options: { A: "overlook", B: "calculate", C: "tolerate", D: "appreciate" },
        answer: "D",
        exp: "【考研完形考点·语义对应】后文 lamenting what they lack（哀叹自己所匮乏的），与前半句形成鲜明对比，后文紧接着出现 Regularly expressing appreciation。故此处应选 D [appreciate]（珍惜、感恩），意为“珍惜已有，而非抱怨未得”。",
      },
      {
        num: 11,
        options: { A: "boost", B: "disrupt", C: "test", D: "exhaust" },
        answer: "A",
        exp: "【考研完形考点·正向语境与动宾搭配】and 连接并列结构 enhance interpersonal relationships 与 boost overall psychological resilience（提升心理韧性），故选 A [boost]；disrupt（破坏）、test（考验）、exhaust（耗尽）均为负面词汇。",
      },
      {
        num: 12,
        options: { A: "fluctuate", B: "decline", C: "appreciate", D: "stabilize" },
        answer: "C",
        exp: "【考研完形考点·熟词生义与反义对应】appreciate 此处为熟词生义，表示“升值、增值”，对应后文 deepens with recollection；下文对立面为 novelty of a gadget inevitably fades（新奇感逐渐消退）。经历的记忆会在情感价值上“升值”，故选 C [appreciate]。",
      },
      {
        num: 13,
        options: { A: "survives", B: "fades", C: "expands", D: "dominates" },
        answer: "B",
        exp: "【考研完形考点·动词辨析】While 引导让步状语从句，表达“尽管新数码产品的新奇感不可避免地会【消退/褪色】，但共同旅行的喜悦会日益加深”，故选 B [fades]。",
      },
      {
        num: 14,
        options: { A: "isolation", B: "urgency", C: "hesitation", D: "purpose" },
        answer: "D",
        exp: "【考研完形考点·名词搭配】contributing to the welfare of others（为他人福祉做贡献）能带来强烈的“使命感/意义感（sense of purpose）”，故选 D [purpose]；urgency（紧迫感）、hesitation（犹豫）、isolation（孤立）均与语境背道而驰。",
      },
      {
        num: 15,
        options: { A: "activated", B: "eliminated", C: "prohibited", D: "infected" },
        answer: "A",
        exp: "【考研完形考点·神经科学与被动搭配】利他行为会促使大脑的奖赏中枢被“激活（activated）”，进而分泌促进持久满足感的激素，故选 A [activated]；eliminated（被消除）、prohibited（被禁止）、infected（被感染）不合文意。",
      },
      {
        num: 16,
        options: { A: "secretly", B: "rarely", C: "passively", D: "blindly" },
        answer: "C",
        exp: "【考研完形考点·副词辨析】“真正的幸福并非被动地获取并囤积的战利品（not a prize to be passively captured and hoarded）”，而是主动的过程；passively 与 ongoing process 形成主被动对照，故选 C [passively]。",
      },
      {
        num: 17,
        options: { A: "postponed", B: "cultivated", C: "abandoned", D: "measured" },
        answer: "B",
        exp: "【考研完形考点·动宾搭配】an ongoing process cultivated through social connection（通过社交联结与目标行动不断培养塑造的动态过程），cultivate 意为“培养、建立”，故选 B [cultivated]；postponed（推迟）、abandoned（放弃）、measured（衡量）不合适。",
      },
      {
        num: 18,
        options: { A: "warned", B: "forbidden", C: "forced", D: "wired" },
        answer: "D",
        exp: "【考研完形考点·习惯搭配】biologically wired to do... 意为“生理/基因本能上天生倾向于”，对应上文进化生物学机制，故选 D [wired]；forbidden（被禁止）、warned（被警告）不合文意。",
      },
      {
        num: 19,
        options: { A: "beyond", B: "into", C: "over", D: "upon" },
        answer: "C",
        exp: "【考研完形考点·介词辨析】choose A over B 意为“选择 A 而非 B（舍 B 选 A）”，在此为选择感恩与成长，而非无止境的物质索取，over 表示偏好和优选，故选 C [over]。",
      },
      {
        num: 20,
        options: { A: "lasting", B: "fragile", C: "artificial", D: "unpredictable" },
        answer: "A",
        exp: "【考研完形考点·形容词搭配】profound and lasting happiness 意为“深刻且持久的幸福”，与前文 transient/brief 形成全文总结呼应，故选 A [lasting]；fragile（脆弱的）、artificial（虚假的）、unpredictable（不可预测的）均不合主旨。",
      },
    ];

    const clozeQuestions: Question[] = rawClozeData.map((item) => ({
      id: `kaoyan-cloze-${item.num}`,
      number: item.num,
      type: "single_choice",
      points: 0.5,
      content: `选出填入文中第 [${item.num}] 处的最佳词汇`,
      options: item.options,
      image: null,
      sourcePage: 1,
      ocrConfidence: 0.99,
      officialAnswer: item.answer,
      passageId: "kaoyan-cloze-section1",
      passageTitle: "Section I Use of English (考研英语完形填空 · 满分10分/每题0.5分)",
      passageContent: clozePassageText,
      isCloze: true,
      clozeBlankNumber: item.num,
      explanation: item.exp,
    }));

    return NextResponse.json({
      title: "考研英语 Section I Use of English（完形填空20题真题模考 · 满分10分）",
      hasOfficialAnswers: true,
      questions: clozeQuestions,
    });
  }

  if (type === "english") {
    const passageText = `Text 1
In the ongoing debate about the future of remote employment, a persistent presumption persists: that physical co-presence is fundamentally irreplaceable for nurturing creative collaboration. Corporate executives frequently argue that serendipitous hallway encounters, informal coffee-room exchanges, and impromptu whiteboard sessions generate the spark of inventive genius that structured digital meetings inevitably extinguish. Consequently, several leading technology and financial institutions have begun enforcing strict return-to-office mandates.

However, recent empirical investigations across global knowledge enterprises paint a far more nuanced picture. Sociological and organizational researchers have found that while spontaneous physical contact does foster social bonding and camaraderie, it does not reliably yield superior creative breakthroughs. On the contrary, in-person open-plan offices frequently generate pervasive acoustic distractions and cognitive fragmentation, preventing deep concentration. When workers are constantly interrupted by peripheral chatter, the prolonged, uninterrupted deliberation essential for solving complex analytical problems is systematically undermined.

Furthermore, digital communication frameworks—when thoughtfully architected—can actually democratize the ideation process. In traditional face-to-face brainstorming conferences, discourse is disproportionately dominated by extroverted personalities, senior managers, or forceful voices, often marginalizing junior or contemplative colleagues whose novel insights remain unspoken. Asynchronous digital channels, by contrast, decouple idea generation from immediate rhetorical agility, providing all participants with equal psychological safety and time to articulate well-reasoned proposals.

Ultimately, the optimal future of intellectual labor will not be forged through rigid bureaucratic mandates compelling workers back into legacy cubicles. Organizations that thrive in the twenty-first century will recognize that creative synthesis requires a dynamic equilibrium: synchronous interactions for relationship building and milestone alignment, coupled with autonomous temporal sovereignty that empowers professionals to perform demanding cognitive work in solitude.`;

    const englishQuestions: Question[] = [
      {
        id: "kaoyan-text1-21",
        number: 21,
        type: "single_choice",
        content: "What traditional assumption about physical office presence is mentioned in Paragraph 1?",
        options: {
          A: "It suppresses workers' intrinsic motivation.",
          B: "It is indispensable for fostering creative collaboration.",
          C: "It causes unmanageable financial overhead for employers.",
          D: "It accelerates technological obsolescence across firms.",
        },
        image: null,
        sourcePage: 1,
        ocrConfidence: 0.99,
        officialAnswer: "B",
        passageId: "kaoyan-text-1",
        passageTitle: "Text 1 (Reading Comprehension Part A)",
        passageContent: passageText,
        explanation: "【考研真题考点·细节题】定位至第 1 段首句 'a persistent presumption persists: that physical co-presence is fundamentally irreplaceable for nurturing creative collaboration.'（即实体共同办公对于培养创造性协作根本不可替代）。选项 B 是不可替代（indispensable 对应 irreplaceable）的精准同义置换，故选 B。",
      },
      {
        id: "kaoyan-text1-22",
        number: 22,
        type: "single_choice",
        content: "The author indicates in Paragraph 2 that open-plan office environments can:",
        options: {
          A: "compromise workers' capacity for deep concentration.",
          B: "eliminate informal social bonding among colleagues.",
          C: "enhance analytical problem-solving efficiency.",
          D: "resolve methodological disagreements permanently.",
        },
        image: null,
        sourcePage: 1,
        ocrConfidence: 0.98,
        officialAnswer: "A",
        passageId: "kaoyan-text-1",
        passageTitle: "Text 1 (Reading Comprehension Part A)",
        passageContent: passageText,
        explanation: "【考研真题考点·细节推理题】定位至第 2 段 'open-plan offices frequently generate pervasive acoustic distractions and cognitive fragmentation, preventing deep concentration'（开放式办公环境带来噪音干扰与认知碎片化，阻碍深度专注）。选项 A 中 compromise workers' capacity for deep concentration 与原文 preventing deep concentration 完美吻合，故选 A。",
      },
      {
        id: "kaoyan-text1-23",
        number: 23,
        type: "single_choice",
        content: "According to Paragraph 3, traditional in-person brainstorming sessions tend to:",
        options: {
          A: "prevent extroverted employees from speaking.",
          B: "provide equal psychological safety for all participants.",
          C: "be disproportionately dominated by vocal personalities.",
          D: "discourage asynchronous proposal evaluation.",
        },
        image: null,
        sourcePage: 2,
        ocrConfidence: 0.98,
        officialAnswer: "C",
        passageId: "kaoyan-text-1",
        passageTitle: "Text 1 (Reading Comprehension Part A)",
        passageContent: passageText,
        explanation: "【考研真题考点·细节事实题】定位至第 3 段 'discourse is disproportionately dominated by extroverted personalities, senior managers, or forceful voices'（话语权被外向型人格、管理层或强势的声音过度主导）。选项 C 的 vocal personalities 是 extroverted / forceful voices 的合题替换，故选 C。",
      },
      {
        id: "kaoyan-text1-24",
        number: 24,
        type: "single_choice",
        content: 'The phrase "autonomous temporal sovereignty" in the final paragraph most likely refers to:',
        options: {
          A: "strict compliance with corporate attendance regulations.",
          B: "independent control over one's own working hours and pace.",
          C: "obligatory participation in weekly milestone meetings.",
          D: "the total elimination of all collaborative projects.",
        },
        image: null,
        sourcePage: 2,
        ocrConfidence: 0.97,
        officialAnswer: "B",
        passageId: "kaoyan-text-1",
        passageTitle: "Text 1 (Reading Comprehension Part A)",
        passageContent: passageText,
        explanation: "【考研真题考点·词义句意猜测题】定位至末段 'autonomous temporal sovereignty that empowers professionals to perform demanding cognitive work in solitude'（赋能专业人士在独处中完成高要求认知任务的时间主权）。temporal（时间的）+ sovereignty（自主主权），对应选项 B（对自身工作时间与节奏的独立把控），故选 B。",
      },
      {
        id: "kaoyan-text1-25",
        number: 25,
        type: "single_choice",
        content: "Which of the following would be the most suitable title for the text?",
        options: {
          A: "The Irresistible Charm of Traditional Corporate Cubicles",
          B: "Why Remote Communication Has Failed Modern Enterprises",
          C: "Reimagining Collaboration: Beyond the Return-to-Office Mandate",
          D: "The Psychological Origins of Acoustic Distractions at Work",
        },
        image: null,
        sourcePage: 2,
        ocrConfidence: 0.98,
        officialAnswer: "C",
        passageId: "kaoyan-text-1",
        passageTitle: "Text 1 (Reading Comprehension Part A)",
        passageContent: passageText,
        explanation: "【考研真题考点·主旨大意与最佳标题题】全文开篇引出各大企业推行'重返办公室'（return-to-office mandates）的传统假设，第 2、3 段从实证研究指出线下办公的局限与异步数字协作在民主化思考上的优势，末段呼吁超越简单的返岗命令、重构未来协作的动态平衡。选项 C 高度提炼全文论点，故选 C。",
      },
    ];

    return NextResponse.json({
      title: "全国硕士研究生招生考试 考研英语阅读理解真题（Text 1）",
      hasOfficialAnswers: true,
      questions: englishQuestions,
    });
  }

  if (type === "multi") {
    // Multiple Choice Paper
    const multiQuestions: Question[] = [
      {
        id: "sample-multi-1",
        number: 1,
        type: "multiple_choice",
        content: "在唯物辩证法中，关于量变与质变的辩证统一关系，下列说法正确的有（多选）（ ）",
        options: {
          A: "量变是质变的必要准备",
          B: "质变是量变的必然结果",
          C: "量变和质变相互渗透",
          D: "量变必然直接引起根本质变，无需度作为界限",
        },
        image: null,
        sourcePage: 1,
        ocrConfidence: 0.98,
        officialAnswer: "ABC",
        explanation: "量变是质变的准备，质变是量变的结果，两者相互渗透；度是保持事物质的数量界限，超出度才会发生根本质变，D 错误。故选 ABC。",
      },
      {
        id: "sample-multi-2",
        number: 2,
        type: "multiple_choice",
        content: "根据现代软件工程理论，下列关于敏捷开发核心价值观的陈述中正确的有（多选）（ ）",
        options: {
          A: "个体与互动 高于 流程和工具",
          B: "可工作的软件 高于 详尽的文档",
          C: "客户协作 高于 合同谈判",
          D: "响应变化 高于 遵循计划",
        },
        image: null,
        sourcePage: 1,
        ocrConfidence: 0.96,
        officialAnswer: "ABCD",
        explanation: "敏捷宣言四大核心价值观全部正确：1.个体与互动高于流程和工具；2.可工作的软件高于详尽的文档；3.客户协作高于合同谈判；4.响应变化高于遵循计划。故选 ABCD。",
      },
      {
        id: "sample-multi-3",
        number: 3,
        type: "multiple_choice",
        content: "关于计算机网络中 TCP 协议的特征，下列说法正确的有（多选）（ ）",
        options: {
          A: "面向连接的传输层协议",
          B: "提供可靠交付的服务",
          C: "支持广播和多播通信",
          D: "具有流量控制与拥塞控制机制",
        },
        image: null,
        sourcePage: 2,
        ocrConfidence: 0.97,
        officialAnswer: "ABD",
        explanation: "TCP 是面向连接、提供可靠传输、具有滑动窗口流量控制和拥塞控制机制的点对点协议；UDP 才支持广播和多播，C 选项错误。故选 ABD。",
      },
      {
        id: "sample-multi-4",
        number: 4,
        type: "multiple_choice",
        content: "下列关于自然界生态系统生物多样性保护措施中，属于就地保护的有（多选）（ ）",
        options: {
          A: "建立国家级自然保护区",
          B: "建立国家公园体系",
          C: "建立人工植物园与濒危物种繁育中心",
          D: "设立生态廊道保护野生动物栖息地",
        },
        image: null,
        sourcePage: 2,
        ocrConfidence: 0.95,
        officialAnswer: "ABD",
        explanation: "就地保护指在原生境进行保护，如建立自然保护区、国家公园和生态廊道；植物园和繁育中心属于迁地（异地）保护。故选 ABD。",
      },
    ];

    return NextResponse.json({
      title: "综合知识与多选题专项精练卷",
      hasOfficialAnswers: true,
      questions: multiQuestions,
    });
  }

  if (type === "separate_answer") {
    const separateQuestions: Question[] = [
      {
        id: "sample-sep-1",
        number: 1,
        type: "single_choice",
        content: "关于面心立方晶体结构（FCC）的晶体学特征，下列说法正确的是（ ）",
        options: {
          A: "配位数为 8，致密度为 0.68",
          B: "配位数为 12，致密度为 0.74",
          C: "配位数为 6，致密度为 0.52",
          D: "配位数为 12，致密度为 0.68",
        },
        image: null,
        sourcePage: 1,
        ocrConfidence: 0.98,
        officialAnswer: "B",
        explanation: "【来自独立答案文件《材料科学答案与解析.docx》】：面心立方结构(FCC)配位数为 12，空间利用率（致密度）为 74%，故选 B。",
      },
      {
        id: "sample-sep-2",
        number: 2,
        type: "single_choice",
        content: "纯金属在均匀形核过程中，临界形核功 $\\Delta G^*$ 与临界形核自由能变化的关系为（ ）",
        options: {
          A: "$\\Delta G^* = \\frac{1}{3} \\Delta G_V$",
          B: "$\\Delta G^* = \\frac{1}{2} \\sigma$",
          C: "$\\Delta G^* = \\frac{1}{3} \\sigma A^*$",
          D: "$\\Delta G^* = \\frac{2}{3} V^* \\Delta G_V$",
        },
        image: null,
        sourcePage: 1,
        ocrConfidence: 0.96,
        officialAnswer: "C",
        explanation: "【来自独立答案文件《材料科学答案与解析.docx》】：根据热力学推导，临界形核功 $\\Delta G^* = \\frac{1}{3} \\sigma A^*$，故选 C。",
      },
      {
        id: "sample-sep-3",
        number: 3,
        type: "single_choice",
        content: "在晶体位错理论中，刃型位错的伯格斯矢量（Burgers vector）与位错线方向的几何关系为（ ）",
        options: {
          A: "互相平行",
          B: "互相垂直",
          C: "夹角为 45°",
          D: "夹角随机无规律",
        },
        image: null,
        sourcePage: 2,
        ocrConfidence: 0.95,
        officialAnswer: "B",
        explanation: "【来自独立答案文件《材料科学答案与解析.docx》】：刃型位错伯格斯矢量与位错线垂直；螺型位错与位错线平行，故选 B。",
      },
      {
        id: "sample-sep-4",
        number: 4,
        type: "single_choice",
        content: "冷变形金属在随后的退火过程中，发生回复阶段的主要微观机制是（ ）",
        options: {
          A: "点缺陷的淬灭和位错的重排滑移",
          B: "大角度晶界的快速迁移与无畸变新晶粒形核",
          C: "晶粒显著长大并粗化",
          D: "马氏体相变",
        },
        image: null,
        sourcePage: 2,
        ocrConfidence: 0.97,
        officialAnswer: "A",
        explanation: "【来自独立答案文件《材料科学答案与解析.docx》】：回复阶段的主要驱动力是畸变能，微观上以点缺陷复合与位错胞状化重排为主，故选 A。",
      },
    ];

    return NextResponse.json({
      title: "材料科学基础（试卷 + 独立答案文件组合）",
      hasOfficialAnswers: true,
      answerFileName: "材料科学答案与解析.docx",
      questions: separateQuestions,
    });
  }

  if (type === "math") {
    const mathQuestions: Question[] = [
      {
        id: "sample-math-1",
        number: 1,
        type: "single_choice",
        content: "当 $x \\to 0$ 时，若 $f(x) = \\sin x - x$ 与 $g(x) = ax^k$ 是等价无穷小量，则常数 $a$ 与正整数 $k$ 的值分别为（ ）",
        options: {
          A: "$a = -\\frac{1}{6}, k = 3$",
          B: "$a = \\frac{1}{6}, k = 3$",
          C: "$a = -\\frac{1}{2}, k = 2$",
          D: "$a = \\frac{1}{2}, k = 2$",
        },
        image: null,
        sourcePage: 1,
        ocrConfidence: 0.98,
        officialAnswer: "A",
        explanation: "由泰勒公式：$\\sin x = x - \\frac{x^3}{6} + o(x^3)$，故 $\\sin x - x = -\\frac{1}{6}x^3 + o(x^3)$，因此 $a = -\\frac{1}{6}, k = 3$。",
      },
      {
        id: "sample-math-2",
        number: 2,
        type: "single_choice",
        content: "设函数 $y = f(x)$ 在点 $x = 0$ 处可导，且 $f(0) = 0$，极限 $\\lim_{x \\to 0} \\frac{f(x)}{x} = 2$，则 $\\lim_{x \\to 0} \\frac{f(2x) - f(x)}{x} = $（ ）",
        options: {
          A: "0",
          B: "1",
          C: "2",
          D: "4",
        },
        image: null,
        sourcePage: 1,
        ocrConfidence: 0.96,
        officialAnswer: "C",
        explanation: "根据导数定义，$f'(0) = \\lim_{x\\to 0} \\frac{f(x)}{x} = 2$。所求极限 $\\lim_{x\\to 0} \\frac{f(2x)-f(0)-(f(x)-f(0))}{x} = 2f'(0) - f'(0) = f'(0) = 2$。",
      },
      {
        id: "sample-math-3",
        number: 3,
        type: "single_choice",
        content: "如图所示为二次函数 $y = ax^2 + bx + c$ 的几何曲线图像，下列关于系数判别式 $\\Delta = b^2 - 4ac$ 以及对称轴位置判断正确的是（ ）",
        options: {
          A: "$\\Delta > 0$ 且对称轴 $x = -\\frac{b}{2a} > 0$",
          B: "$\\Delta = 0$ 且对称轴 $x = -\\frac{b}{2a} < 0$",
          C: "$\\Delta < 0$ 且对称轴 $x = -\\frac{b}{2a} > 0$",
          D: "$\\Delta > 0$ 且对称轴 $x = -\\frac{b}{2a} < 0$",
        },
        image: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='320' height='160' viewBox='0 0 320 160'><rect width='320' height='160' fill='%23f8fafc'/><line x1='30' y1='120' x2='290' y2='120' stroke='%23334155' stroke-width='2'/><polygon points='290,116 300,120 290,124' fill='%23334155'/><text x='305' y='124' font-size='12' fill='%23334155'>x</text><line x1='100' y1='150' x2='100' y2='20' stroke='%23334155' stroke-width='2'/><polygon points='96,20 100,10 104,20' fill='%23334155'/><text x='95' y='12' font-size='12' fill='%23334155'>y</text><path d='M 70,30 Q 180,180 270,30' stroke='%232563eb' stroke-width='3' fill='none'/><circle cx='110' cy='120' r='3' fill='%23ef4444'/><circle cx='235' cy='120' r='3' fill='%23ef4444'/><line x1='172.5' y1='20' x2='172.5' y2='150' stroke='%2394a3b8' stroke-dasharray='4'/><text x='180' y='60' font-size='11' fill='%2364748b'>x = -b/(2a) &gt; 0</text></svg>",
        sourcePage: 2,
        ocrConfidence: 0.95,
        officialAnswer: "A",
        explanation: "图像与 x 轴有两个不同交点，故判别式 $\\Delta > 0$；顶点及对称轴位于 y 轴右侧，故 $x = -\\frac{b}{2a} > 0$。",
      },
      {
        id: "sample-math-4",
        number: 4,
        type: "single_choice",
        content: "定积分 $\\int_{-1}^{1} (x^3 + 1 - x^2) \\, dx$ 的计算结果为（ ）",
        options: {
          A: "$\\frac{4}{3}$",
          B: "$1$",
          C: "$\\frac{2}{3}$",
          D: "$2$",
        },
        image: null,
        sourcePage: 2,
        ocrConfidence: 0.98,
        officialAnswer: "A",
        explanation: "由奇偶性：$x^3$ 为奇函数，在对称区间 $[-1, 1]$ 上积分为 0；$1 - x^2$ 为偶函数，$\\int_{-1}^{1} (1 - x^2) \\, dx = 2 \\int_{0}^{1} (1 - x^2) \\, dx = 2 \\left[ x - \\frac{x^3}{3} \\right]_0^1 = 2 \\left(1 - \\frac{1}{3}\\right) = \\frac{4}{3}$。故正确答案为 A。",
      },
      {
        id: "sample-math-5",
        number: 5,
        type: "single_choice",
        content: "设方阵 $A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$，其伴随矩阵 $A^*$ 的行列式 $|A^*|$ 的值为（ ）",
        options: {
          A: "$-2$",
          B: "$2$",
          C: "$-1$",
          D: "$1$",
        },
        image: null,
        sourcePage: 3,
        ocrConfidence: 0.94,
        officialAnswer: "A",
        explanation: "对于 2 阶方阵，$|A| = 1 \\times 4 - 2 \\times 3 = -2$。$|A^*| = |A|^{n-1} = |A|^{2-1} = |A| = -2$。",
      }
    ];

    return NextResponse.json({
      title: "考研数学二精选选择题",
      hasOfficialAnswers: true,
      questions: mathQuestions,
    });
  }

  // Material Science paper without official answers (tests AI answer mode)
  const materialQuestions: Question[] = [
    {
      id: "sample-mat-1",
      number: 1,
      type: "single_choice",
      content: "关于面心立方晶体结构（FCC）的晶体学特征，下列说法正确的是（ ）",
      options: {
        A: "配位数为 8，致密度为 0.68",
        B: "配位数为 12，致密度为 0.74",
        C: "配位数为 6，致密度为 0.52",
        D: "配位数为 12，致密度为 0.68",
      },
      image: null,
      sourcePage: 1,
      ocrConfidence: 0.95,
      officialAnswer: null,
      statusWarning: null,
    },
    {
      id: "sample-mat-2",
      number: 2,
      type: "single_choice",
      content: "纯金属在均匀形核过程中，临界形核功 $\\Delta G^*$ 与临界形核自由能变化的关系为（ ）",
      options: {
        A: "$\\Delta G^* = \\frac{1}{3} \\Delta G_V$",
        B: "$\\Delta G^* = \\frac{1}{2} \\sigma$",
        C: "$\\Delta G^* = \\frac{1}{3} \\sigma A^*$",
        D: "$\\Delta G^* = \\frac{2}{3} V^* \\Delta G_V$",
      },
      image: null,
      sourcePage: 1,
      ocrConfidence: 0.92,
      officialAnswer: null,
      statusWarning: null,
    },
    {
      id: "sample-mat-3",
      number: 3,
      type: "single_choice",
      content: "在晶体位错理论中，刃型位错的伯格斯矢量（Burgers vector）与位错线方向的几何关系为（ ）",
      options: {
        A: "互相平行",
        B: "互相垂直",
        C: "夹角为 45°",
        D: "夹角随机无规律",
      },
      image: null,
      sourcePage: 2,
      ocrConfidence: 0.78,
      officialAnswer: null,
      statusWarning: "⚠️ 该题置信度较低（0.78），请人工核对选项",
    },
    {
      id: "sample-mat-4",
      number: 4,
      type: "single_choice",
      content: "冷变形金属在随后的退火过程中，发生回复阶段的主要微观机制是（ ）",
      options: {
        A: "点缺陷的淬灭和位错的重排滑移",
        B: "大角度晶界的快速迁移与无畸变新晶粒形核",
        C: "晶粒显著长大并粗化",
        D: "马氏体相变",
      },
      image: null,
      sourcePage: 2,
      ocrConfidence: 0.94,
      officialAnswer: null,
      statusWarning: null,
    }
  ];

  return NextResponse.json({
    title: "材料科学基础选择题（无答案试卷）",
    hasOfficialAnswers: false,
    questions: materialQuestions,
  });
}
