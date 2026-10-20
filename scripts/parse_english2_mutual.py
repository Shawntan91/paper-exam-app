import re
import json
import os

RAW_MD_PATH = "src/data/raw-english2-mutual.md"
OUTPUT_JSON_PATH = "src/data/english2MutualExams.json"

CLOZE_PASSAGES = {
    2010: """The outbreak of swine flu that was first detected in Mexico was declared a global epidemic on June 11, 2009. It is the first worldwide epidemic [1] by the World Health Organization in 41 years.

The heightened alert [2] an emergency meeting with flu experts in Geneva that assembled after a sharp rise in cases in Australia, and rising [3] in Britain, Japan, Chile and elsewhere.

But the epidemic is "[4]" in severity, according to Margaret Chan, the organization's director general, [5] the overwhelming majority of patients experiencing only mild symptoms and a full recovery, often in the [6] of any medical treatment.

The outbreak came to global [7] in late April 2009, when Mexican authorities noted an unusually large number of hospitalizations and deaths [8] healthy adults. As much of Mexico City shut down at the height of a panic, cases began to [9] in New York City, the southwestern United States and around the world.

In the United States, new cases seemed to fade [10] warmer weather arrived. But in late September 2009, officials reported there was [11] flu activity in almost every state and that virtually all the [12] tested are the new swine flu, also known as (A) H1N1, not seasonal flu. In the U.S., it has [13] more than one million people, and caused more than 600 deaths and more than 6,000 hospitalizations.

Federal health officials [14] Tamiflu for children from the national stockpile and began [15] orders from the states for the new swine flu vaccine. The new vaccine, which is different from the annual flu vaccine, is [16] ahead of expectations. More than three million doses were to be made available in early October 2009, though most of those [17] doses were of the FluMist nasal spray type, which is not [18] for pregnant women, people over 50 or those with breathing difficulties, heart disease or several other [19]. But it was still possible to vaccinate people in other high-risk groups: health care workers, people [20] infants and healthy young people.""",

    2011: """The Internet affords anonymity to its users, a blessing to privacy and freedom of speech. But that very anonymity is also behind the explosion of cyber-crime that has [1] across the Web.

Can privacy be preserved [2] bringing safety and security to a world that seems increasingly [3]?

Last month, Howard Schmidt, the nation's cyber-czar, offered the federal government a [4] to make the Web a safer place - a "voluntary trusted identity" system that would be the high-tech [5] of a physical key, a fingerprint and a photo ID card, all rolled [6] one. The system might use a smart identity card, or a digital credential [7] to a specific computer, and would authenticate users at a range of online services.

The idea is to [8] a federation of private online identity systems. Users could [9] which system to join, and only registered users whose identities have been authenticated could navigate those systems. The approach contrasts with one that would require an Internet driver's license [10] by the government.

Google and Microsoft are among companies that already have these "single sign-on" systems that make it possible for users to [11] just once but use many different services. [12], the approach would create a "walled garden" in cyberspace, with safe "neighborhoods" and bright "streetlights" to establish a sense of [13] community.

Mr. Schmidt described it as a "voluntary ecosystem" in which "individuals and organizations can complete online transactions with [14], trusting the identities of each other and the identities of the infrastructure [15] which the transaction runs."

Still, the administration's plan has [16] privacy rights activists. Some applaud the approach; others are concerned. It seems clear that such a scheme is an initial push toward what would [17] be a compulsory Internet "driver's license" mentality.

The plan has also been greeted with [18] by some computer security experts, who worry that the "voluntary ecosystem" envisioned by Mr. Schmidt would still leave much of the Internet [19]. They argue that all Internet users should be [20] to register and identify themselves, in the same way that drivers must be licensed to drive on public roads.""",

    2012: """Millions of Americans and foreigners see G.I. Joe as a mindless war toy, the symbol of American military adventurism, but that's not how it used to be. To the men and women who [1] in World War II and the people they liberated, the G.I. was the [2] man grown into hero, the poor farm kid torn away from his home, the guy who [3] all the burdens of battle, who slept in cold foxholes, who went without the [4] of food and shelter, who stuck it out and drove back the Nazi reign of murder. This was not a volunteer soldier, not someone well paid, [5] an average guy, up [6] the best trained, best equipped, fiercest, most brutal enemies seen in centuries.

His name isn't much. G.I. is just a military abbreviation [7] Government Issue, and it was on all of the articles [8] to soldiers. And Joe? A common name for a guy who never [9] it to the top. Joe Blow, Joe Palooka, Joe Magrac... a working class name. The United States has [10] had a president or vice-president or secretary of state Joe.

G.I. Joe had a [11] career fighting German, Japanese, and Korean troops. He appears as a character, or a [12] of American personalities, in the 1945 movie The Story of G.I. Joe, based on the last days of war correspondent Ernie Pyle. Some of the soldiers Pyle [13] portrayed themselves in the film. Pyle was famous for covering the [14] side of the war, writing about the dirt-snow-and-mud soldiers, not how many miles were [15] or what towns were captured or liberated.

His reports [16] the "Willie" cartoons of famed Stars and Stripes artist Bill Mauldin. Both men [17] the dirt and exhaustion of war, the [18] of civilization that the soldiers shared with each other and the civilians: coffee, tobacco, whiskey, shelter, sleep. [19] Egypt, France, and a dozen more countries, G.I. Joe was any American soldier, [20] the most important person in their lives.""",

    2013: """Given the advantages of electronic money, you might think that we would move quickly to the cashless society in which all payments are made electronically. [1], a true cashless society is probably not around the corner. Indeed, predictions have been [2] for two decades but have not yet come to fruition. For example, Business Week predicted in 1975 that electronic means of payment would soon "revolutionize the very [3] of money itself," only to [4] itself several years later. Why has the movement to a cashless society been so [5] in coming?

Although electronic means of payment may be more efficient than a payments system based on paper, several factors work [6] the disappearance of the paper system. First, it is very [7] to set up the computer, card reader, and telecommunications networks necessary to make electronic money the [8] form of payment. Second, paper checks have the advantage that they [9] receipts, something that many consumers are unwilling to [10]. Third, the use of paper checks gives consumers several days of "float" - it takes several days [11] a check is cashed and funds are [12] from the issuer's account, which means that the writer of the check can earn interest on the funds in the meantime. [13] electronic payments are immediate, they eliminate the float for the consumer.

Fourth, electronic means of payment may [14] security and privacy concerns. We often hear media reports that an unauthorized hacker has been able to access a computer database and to alter information [15] there. The fact that this is not an [16] occurrence means that dishonest persons might be able to access bank accounts in electronic payments systems and [17] from someone else's accounts. The [18] of this type of fraud is no easy task, and a new field of computer science is developing to [19] security issues. A further concern is that the use of electronic means of payment leaves an electronic [20] that contains a large amount of personal data. There are concerns that government, employers, and marketers might be able to access these data, thereby violating our privacy.""",

    2014: """Thinner isn't always better. A number of studies have [1] that normal-weight people are in fact at higher risk of some diseases compared to those who are overweight. And there are health conditions for which being overweight is actually [2]. For example, heavier women are less likely to develop calcium deficiency than thin women. [3] among the elderly, being somewhat overweight is often an [4] of good health.

Of even greater [5] is the fact that obesity turns out to be very difficult to define. It is often defined [6] body mass index, or BMI. BMI [7] body mass divided by the square of height. An adult with a BMI of 18 to 25 is often considered to be normal weight. Between 25 and 30 is overweight. And over 30 is considered obese. Obesity, [8], can be divided into moderately obese, severely obese, and very severely obese.

While such numerical standards seem [9], they are not. Obesity is probably less a matter of weight than body fat. Some people with a high BMI are in fact extremely fit, [10] others with a low BMI may be in poor [11]. For example, many collegiate and professional football players [12] as obese, though their percentage body fat is low. Conversely, someone with a small frame may have high body fat but a [13] BMI.

Today we have a(n) [14] to label obesity as a disgrace. The overweight are sometimes [15] in the media with their faces covered. Stereotypes [16] with obesity include laziness, lack of will power, and lower prospects for success. Teachers, employers, and health professionals have been shown to harbor biases against the obese. [17] very young children tend to look down on the overweight, and teasing about body build has long been a problem in schools.

Negative attitudes toward obesity, [18] in health concerns, have stimulated a number of anti-obesity [19]. My own hospital system has banned sugary drinks from its facilities. Many employers have instituted weight loss and fitness initiatives. Michelle Obama has launched a high-visibility campaign [20] childhood obesity, even claiming that it represents our greatest national security threat.""",

    2017: """People have speculated for centuries about a future without work. Today is no different, with academics, writers, and activists once again [1] that technology is replacing human workers. Some imagine that the coming work-free world will be defined by [2]: A few wealthy people will own all the capital, and the masses will struggle in an impoverished wasteland.

A different and not mutually exclusive [3] holds that the future will be a wasteland of a different sort, one [4] by purposelessness: Without jobs to give their lives [5], people will simply become lazy and depressed. [6], today's unemployed don't seem to be having a great time. One Gallup poll found that 20 percent of Americans who have been unemployed for at least a year report having depression, double the rate for [7] Americans. Also, some research suggests that the [8] for rising rates of mortality, mental-health problems, and addiction [9] poorly-educated, middle-aged people is a shortage of well-paid jobs. Perhaps this is why many [10] the agonizing dullness of a jobless future.

But it doesn't [11] follow from findings like these that a world without work would be filled with unease. Such visions are based on the [12] of being unemployed in a society built on the concept of employment. In the [13] of work, a society designed with other ends in mind could [14] strikingly different circumstances for the future of labor and leisure. Today, the [15] of work may be a bit overblown. "Many jobs are boring, degrading, unhealthy, and a waste of human potential," says John Danaher, a lecturer at the National University of Ireland in Galway.

These days, because leisure time is relatively [16] for most workers, people use their free time to counterbalance the intellectual and emotional [17] of their jobs. "When I come home from a hard day's work, I often feel [18]," Danaher says, adding, "In a world in which I don't have to work, I might feel rather different" - perhaps different enough to throw himself [19] a hobby or a passion project with the intensity usually reserved for [20] matters.""",

    2021: """It's not difficult to set targets for staff. It is much harder, [1], to understand their negative consequences. Most work-related behaviors have multiple components. [2] one and the others become distorted.

Travel on a London bus and you'll [3] see how this works with drivers. Watch people get on and show their tickets. Are they carefully inspected? Never. Do people get on without paying? Of course! Are there inspectors to [4] that people have paid? Possibly, but very few. And people who run for the bus? They are [5]. How about jumping lights! Buses do so almost as frequently as cyclists.

Why? Because the target is [6]. People complained that buses were late and infrequent. [7], the number of buses and bus lanes were increased, and drivers were [8] or punished according to the time they took. And drivers hit these targets. But they [9] hit cyclists. If the target was changed to [10] you would have more inspectors and more sensitive pricing. If the criterion changed to safety, you would get more [11] drivers who obeyed traffic laws. But both these criteria would be at the expense of time.

There is another [12]: people became immensely inventive in hitting targets. Have you [13] that you can leave on a flight an hour late but still arrive on time? Tailwinds? Of course not! Airlines have simply changed the time a [14] is meant to take. A one-hour flight is now billed as a two-hour flight.

The [15] of the story is simple. Most jobs are multidimensional, with multiple criteria. Choose one criterion and you may well [16] others. Everything can be done faster and made cheaper, but there is a [17]. Setting targets can and does have unforeseen negative consequences.

This is not an argument against target-setting. But it is an argument for exploring consequences first. All good targets should have multiple criteria [18] critical factors such as time, money, quality and customer feedback. The trick is not only to [19] just one or even two dimensions of the objective, but also to understand how to help people better [20] the objective."""
}

CLOZE_THEMES = {
    2010: "甲型 H1N1 流感疫情全球扩散与世界卫生组织的应对措施",
    2011: "互联网匿名性的双刃剑：言论自由保障与网络犯罪温床",
    2012: "特种部队玩具 G.I. Joe 的历史演变与美国军人形象象征",
    2013: "无现金社会与电子货币支付的发展阻碍与隐私忧虑",
    2014: "体型健康认知悖论：正常体重人群与特定疾病潜在风险",
    2017: "未来社会工作形态重构：技术进步与后工作时代的争论",
    2021: "员工考核指标（KPI）设定的复杂性与意想不到的负面扭曲",
}

CLOZE_ANSWERS = {
    2010: ["D","C","B","A","A","B","D","C","B","A","C","D","D","A","C","B","D","C","A","B"],
    2011: ["A","C","B","D","D","B","A","C","C","A","D","B","A","C","A","A","D","A","C","D"],
    2012: ["A","B","D","A","C","D","B","A","C","B","D","C","C","A","D","A","B","C","B","D"],
    2013: ["B","D","B","A","C","B","A","D","C","A","A","C","B","D","C","D","A","B","D","C"],
    2014: ["B","A","C","A","D","A","C","C","D","B","A","B","C","D","B","D","A","D","C","B"],
    2017: ["C","A","D","A","B","B","C","A","D","C","C","B","A","D","C","D","A","B","D","B"],
    2021: ["B","A","D","C","B","A","B","C","D","B","C","B","D","B","A","C","D","C","A","D"]
}

# Standard manual overrides for Cloze options with OCR corruption
CLOZE_OPTION_OVERRIDES = {
    (2012, 16): {"A": "paralleled", "B": "counteracted", "C": "avoided", "D": "contradicted"},
    (2012, 17): {"A": "neglected", "B": "emphasized", "C": "avoided", "D": "admired"},
    (2012, 18): {"A": "stages", "B": "illusions", "C": "fragments", "D": "advance"},
    (2012, 19): {"A": "With", "B": "To", "C": "Among", "D": "Beyond"},
    (2012, 20): {"A": "on the contrary", "B": "by this means", "C": "from the outset", "D": "at that point"},

    (2013, 4): {"A": "reverse", "B": "resist", "C": "resume", "D": "reward"},
    (2013, 5): {"A": "silent", "B": "sudden", "C": "slow", "D": "steady"},
    (2013, 6): {"A": "for", "B": "against", "C": "with", "D": "on"},

    (2014, 1): {"A": "denied", "B": "concluded", "C": "doubted", "D": "ensured"},
    (2014, 13): {"A": "strange", "B": "changeable", "C": "normal", "D": "constant"},
    (2014, 17): {"A": "Even", "B": "Still", "C": "Yet", "D": "Only"},

    (2017, 4): {"A": "characterized", "B": "divided", "C": "balanced", "D": "measured"},
    (2017, 8): {"A": "explanation", "B": "requirement", "C": "compensation", "D": "substitute"},
    (2017, 10): {"A": "leave behind", "B": "make up", "C": "worry about", "D": "set aside"},
    (2017, 11): {"A": "statistically", "B": "occasionally", "C": "necessarily", "D": "economically"},
    (2017, 20): {"A": "technological", "B": "professional", "C": "educational", "D": "interpersonal"},

    (2021, 20): {"A": "modify", "B": "review", "C": "present", "D": "achieve"},
}

# Standard manual overrides for Reading options
READING_OPTION_OVERRIDES = {
    (2019, 25): {
        "content": "The word \"transgressions\" (Line 4, Para. 5) is closest in meaning to ________.",
        "options": {"A": "teachings", "B": "discussions", "C": "restrictions", "D": "wrongdoing"}
    },
    (2020, 23): {
        "content": "According to Quinn, the rats released the social robot because they ________.",
        "options": {
            "A": "tried to practice a means of escape.",
            "B": "expected it to do the same in return.",
            "C": "wanted to display their intelligence.",
            "D": "considered that an interesting game."
        }
    },
    (2020, 24): {
        "content": "Janet Wiles notes that rats ________.",
        "options": {
            "A": "can remember other rats' facial features.",
            "B": "differentiate smells better than sizes.",
            "C": "respond more to actions than to looks.",
            "D": "can be scared by a plastic box on wheels."
        }
    },
    (2020, 27): {
        "content": "Compared with their predecessors, today's CEOs are required to ________.",
        "options": {
            "A": "foster a stronger sense of teamwork.",
            "B": "finance more research and development.",
            "C": "establish closer ties with tech companies.",
            "D": "operate more globalized companies."
        }
    },
    (2020, 28): {
        "content": "CEO pay has been rising since the 1970s despite ________.",
        "options": {
            "A": "continual internal opposition.",
            "B": "strict corporate governance.",
            "C": "conservative business strategies.",
            "D": "repeated government warnings."
        }
    },
    (2020, 38): {
        "content": "The word \"assuage\" (Line 9, Para. 2) is closest in meaning to ________.",
        "options": {
            "A": "deepen",
            "B": "define",
            "C": "maintain",
            "D": "relieve"
        }
    }
}

READING_ANSWERS = {
    2011: {
        1: ["B","D","C","A","B"],
        2: ["D","B","C","A","A"],
        3: ["C","D","C","D","B"],
        4: ["B","C","B","A","D"]
    },
    2012: {
        1: ["A","C","D","B","A"],
        2: ["C","B","B","A","C"],
        3: ["A","B","A","C","D"],
        4: ["D","D","B","D","C"]
    },
    2016: {
        1: ["B","B","A","C","A"],
        2: ["A","C","A","D","C"],
        3: ["D","B","D","A","B"],
        4: ["B","C","D","D","C"]
    },
    2018: {
        1: ["A","C","B","D","A"],
        2: ["C","A","A","C","C"],
        3: ["B","C","D","A","D"],
        4: ["A","D","D","B","B"]
    },
    2019: {
        1: ["C","B","D","B","D"],
        2: ["D","D","B","A","C"],
        3: ["C","D","B","A","B"],
        4: ["B","B","D","D","C"]
    },
    2020: {
        1: ["A","D","B","C","D"],
        2: ["C","D","B","D","A"],
        3: ["D","D","A","D","B"],
        4: ["D","C","D","B","B"]
    }
}

def clean_text(s: str) -> str:
    s = s.replace("\r\n", "\n").replace("\r", "\n")
    s = re.sub(r' +', ' ', s)
    return s.strip()

def parse_options_from_block(block: str):
    # Match (A) text (B) text (C) text (D) text
    opts = {}
    lines = block.strip().split("\n")
    current_key = None
    for line in lines:
        line_clean = line.strip()
        m = re.match(r'^\(([A-D])\)\s*(.*)', line_clean)
        if m:
            current_key = m.group(1)
            opts[current_key] = m.group(2).strip()
        elif current_key and line_clean:
            opts[current_key] = (opts[current_key] + " " + line_clean).strip()
    return opts

def parse_cloze_questions(year: int, raw_text: str):
    pattern = rf'## {year}年 考研英语二完型填空真题.*?### 【试题部分】(.*?)### 【本套参考答案速查】'
    m = re.search(pattern, raw_text, re.DOTALL)
    if not m:
        raise ValueError(f"Could not find cloze questions for {year}")
    
    body = m.group(1).strip()
    # Split by **1.**, **2.** etc.
    q_chunks = re.split(r'\*\*(\d{1,2})\.\*\*', body)
    # q_chunks[0] is header/empty, q_chunks[1] is '1', q_chunks[2] is text for q1...
    questions = []
    passage_text = CLOZE_PASSAGES[year]
    answers = CLOZE_ANSWERS[year]
    theme = CLOZE_THEMES[year]

    for i in range(1, len(q_chunks), 2):
        q_num = int(q_chunks[i])
        chunk_content = q_chunks[i+1].strip()
        
        # Check override
        if (year, q_num) in CLOZE_OPTION_OVERRIDES:
            options = CLOZE_OPTION_OVERRIDES[(year, q_num)]
        else:
            options = parse_options_from_block(chunk_content)
            # clean options
            for k in ["A", "B", "C", "D"]:
                if k in options:
                    options[k] = options[k].replace("]", "").replace("[", "").strip()

        ans = answers[q_num - 1]
        
        q_item = {
            "id": f"english2-cloze-{year}-q{q_num}",
            "number": q_num,
            "type": "single_choice",
            "points": 0.5,
            "subject": "考研英语",
            "questionType": "完型填空",
            "content": f"第 {q_num} 题：根据篇章上下文选择最恰当的词填入空格 [{q_num}]",
            "options": options,
            "officialAnswer": ans,
            "passageId": f"english2-cloze-{year}-passage",
            "passageTitle": f"{year}年 考研英语二完型填空 · {theme}",
            "passageContent": passage_text,
            "isCloze": True,
            "clozeBlankNumber": q_num,
            "source": f"{year}年全国硕士研究生招生考试英语（二）完型填空真题"
        }
        questions.append(q_item)

    return questions

def parse_reading_text(year: int, text_num: int, raw_text: str):
    pattern = rf'## {year}年 考研英语二阅读理解真题.*?### Text {text_num}[:：]\s*(.*?)\n(.*?)#### 【Text {text_num} 试题部分】(.*?)#### 【Text {text_num} 参考答案】'
    m = re.search(pattern, raw_text, re.DOTALL)
    if not m:
        raise ValueError(f"Could not find reading text {text_num} for {year}")

    theme = m.group(1).strip()
    passage_body = m.group(2).strip()
    questions_body = m.group(3).strip()

    # Clean passage paragraphs
    passage_paragraphs = [p.strip() for p in passage_body.split("\n\n") if p.strip()]
    cleaned_passage = "\n\n".join(passage_paragraphs)

    # Split questions by **21.**, **22.** etc.
    q_chunks = re.split(r'\*\*(\d{2})\.\*\*', questions_body)
    questions = []
    answers = READING_ANSWERS[year][text_num]

    ans_idx = 0
    for i in range(1, len(q_chunks), 2):
        q_num = int(q_chunks[i])
        chunk_content = q_chunks[i+1].strip()

        if (year, q_num) in READING_OPTION_OVERRIDES:
            q_info = READING_OPTION_OVERRIDES[(year, q_num)]
            prompt = q_info["content"]
            options = q_info["options"]
        else:
            # First line is prompt, subsequent are options
            lines = chunk_content.split("\n")
            prompt_lines = []
            option_lines = []
            parsing_options = False
            for l in lines:
                l_str = l.strip()
                if re.match(r'^\([A-D]\)', l_str):
                    parsing_options = True
                if parsing_options:
                    option_lines.append(l)
                else:
                    prompt_lines.append(l)
            
            prompt = " ".join([l.strip() for l in prompt_lines if l.strip()])
            prompt = re.sub(r' +', ' ', prompt)
            options = parse_options_from_block("\n".join(option_lines))

            # Cleanup options
            for k in ["A", "B", "C", "D"]:
                if k in options:
                    options[k] = options[k].replace("]", "").replace("[", "").strip()

        ans = answers[ans_idx]
        ans_idx += 1

        q_item = {
            "id": f"english2-reading-{year}-q{q_num}",
            "number": q_num,
            "type": "single_choice",
            "points": 2,
            "subject": "考研英语",
            "questionType": "阅读理解",
            "content": prompt,
            "options": options,
            "officialAnswer": ans,
            "passageId": f"english2-reading-{year}-text{text_num}",
            "passageTitle": f"Section II Reading Comprehension Part A · Text {text_num}：{theme}",
            "passageContent": cleaned_passage,
            "isCloze": False,
            "source": f"{year}年全国硕士研究生招生考试英语（二）阅读理解 Text {text_num} 真题"
        }
        questions.append(q_item)

    return theme, cleaned_passage, questions

def main():
    with open(RAW_MD_PATH, "r", encoding="utf-8") as f:
        raw_text = f.read()

    exams = []

    # 1. Cloze Exams (7 sets)
    cloze_years = [2010, 2011, 2012, 2013, 2014, 2017, 2021]
    cloze_exam_map = {}
    for y in cloze_years:
        qs = parse_cloze_questions(y, raw_text)
        theme = CLOZE_THEMES[y]
        exam_item = {
            "id": f"english2-cloze-{y}",
            "year": y,
            "title": f"{y}年 考研英语二完型填空真题（全20题·10分）",
            "subtitle": f"{theme} · 英语一专属互刷强化",
            "moduleType": "cloze",
            "questionCount": len(qs),
            "totalPoints": 10,
            "duration": 20 * 60,
            "subject": "考研英语",
            "questions": qs
        }
        exams.append(exam_item)
        cloze_exam_map[y] = exam_item

    # 2. Reading Exams (6 sets, each 4 texts = 20 questions)
    reading_years = [2011, 2012, 2016, 2018, 2019, 2020]
    reading_exam_map = {}
    for y in reading_years:
        year_qs = []
        themes = []
        for t in [1, 2, 3, 4]:
            theme, passage, qs = parse_reading_text(y, t, raw_text)
            year_qs.extend(qs)
            themes.append(f"Text {t}：{theme[:12]}...")

        exam_item = {
            "id": f"english2-reading-{y}",
            "year": y,
            "title": f"{y}年 考研英语二阅读理解真题（Part A · 全4篇20题 · 40分）",
            "subtitle": f" · ".join([f"T{i+1}" for i in range(4)]) + f" ({themes[0][:14]}等) · 英语一专属互刷强化",
            "moduleType": "reading",
            "questionCount": len(year_qs),
            "totalPoints": 40,
            "duration": 70 * 60,
            "subject": "考研英语",
            "questions": year_qs
        }
        exams.append(exam_item)
        reading_exam_map[y] = exam_item

    # 3. Comprehensive Annual Sets (for 2011 & 2012 which have both Cloze and Reading)
    for y in [2011, 2012]:
        cloze_qs = cloze_exam_map[y]["questions"]
        reading_qs = reading_exam_map[y]["questions"]
        combined_qs = []
        for q in cloze_qs:
            combined_qs.append({**q, "id": f"english2-full-{y}-q{q['number']}"})
        for q in reading_qs:
            combined_qs.append({**q, "id": f"english2-full-{y}-q{q['number']}"})

        full_exam = {
            "id": f"english2-full-{y}",
            "year": y,
            "title": f"{y}年 考研英语二真题综合特训卷（完型+阅读全套 · 40题 · 50分）",
            "subtitle": f"完型填空20题(10分) + 传统四篇阅读20题(40分) · 考研英语一专属互刷模考",
            "moduleType": "full",
            "questionCount": len(combined_qs),
            "totalPoints": 50,
            "duration": 90 * 60,
            "subject": "考研英语",
            "questions": combined_qs
        }
        exams.append(full_exam)

    # Summary verification
    total_cloze_qs = sum(len(e["questions"]) for e in exams if e["moduleType"] == "cloze")
    total_reading_qs = sum(len(e["questions"]) for e in exams if e["moduleType"] == "reading")
    total_unique_qs = total_cloze_qs + total_reading_qs

    print(f"Total exams generated: {len(exams)}")
    print(f"Total cloze questions across 7 sets: {total_cloze_qs}")
    print(f"Total reading questions across 6 sets: {total_reading_qs}")
    print(f"Total unique questions: {total_unique_qs}")

    # Verify no missing options
    missing_opts = 0
    for e in exams:
        for q in e["questions"]:
            opts = q.get("options", {})
            for k in ["A", "B", "C", "D"]:
                if not opts.get(k):
                    print(f"Missing option {k} in {q['id']}")
                    missing_opts += 1
            if not q.get("officialAnswer"):
                print(f"Missing officialAnswer in {q['id']}")
                missing_opts += 1

    if missing_opts == 0:
        print("ALL options and answers verified complete and pristine! 0 missing fields.")

    with open(OUTPUT_JSON_PATH, "w", encoding="utf-8") as out_f:
        json.dump(exams, out_f, ensure_ascii=False, indent=2)

    print(f"Saved successfully to {OUTPUT_JSON_PATH} ({os.path.getsize(OUTPUT_JSON_PATH)} bytes)")

if __name__ == "__main__":
    main()
