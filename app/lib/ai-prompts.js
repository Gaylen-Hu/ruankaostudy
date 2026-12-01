// 软考高级「系统架构设计师」四大场景专属 Prompt 与上下文拼装器（纯函数，便于单元测试）。

function clip(text, max = 3600) {
  const str = String(text || "").trim();
  if (str.length <= max) return str;
  return `${str.slice(0, max)}\n…（内容较长，已截断）`;
}

/**
 * 1. 论文草稿箱：模拟阅卷与修改建议
 */
export function buildEssayReviewPrompt({ title, topic, project, system, body }) {
  const cleanBody = String(body || "").trim();
  const charCount = cleanBody.length;
  const hasDraft = charCount >= 40;

  const systemPrompt = [
    "你是全国计算机技术与软件专业技术资格（水平）考试——高级「系统架构设计师」的资深论文阅卷专家与辅导导师。",
    "评分规则：满分 75 分，45 分及格。阅卷核心关注：切题度（紧扣子题目三问）、摘要规范（约300字）、项目真实性与本人架构师职责、技术方案深度（问题—权衡—落地—量化效果）、结构完整与字数（目标2400–2600字）。",
    "风格要求：直击硬伤、不讲空话套话、用中文 Markdown 结构化输出，给出可直接落笔的改写示范。",
  ].join("\n");

  const userLines = [
    `【论文题目】${title || topic?.title || "未指定"}`,
    topic?.brief ? `【论题要求】${topic.brief}` : "",
    topic?.principles?.length ? `【核心理论要点】${topic.principles.join("、")}` : "",
    `【真实项目名称】${project?.trim() || "（尚未填写）"}`,
    `【系统范围与本人职责】${system?.trim() || "（尚未填写）"}`,
    `【当前正文字数】${charCount} 字`,
    hasDraft ? `【考生论文正文】\n${clip(cleanBody, 4500)}` : "【考生论文正文】（尚未动笔或仅有寥寥数语）",
    "",
    hasDraft
      ? [
          "请按以下结构给出模拟阅卷报告：",
          "1. **模拟打分与过线判断**：给出预估分数区间（满分75/45及格）及核心理由（若当前只是片段，请按现有段落质量评估并提示补全方向）。",
          "2. **致命硬伤（最多 3 条）**：指出最容易导致不及格的问题（如脱离项目、只谈理论、缺权衡决策、缺量化数据等）。",
          "3. **分维度诊断**：从「摘要与背景」「理论紧扣度」「架构落地细节」「效果与复盘」四项逐一简评。",
          "4. **可直接抄改的升级示范**：挑出正文中 1~2 处最薄弱的表达，改写成高分架构师口吻的示范段落。",
        ].join("\n")
      : [
          "考生尚未写出正文。请结合他填写的项目背景（如未填则先提醒他补全真实项目），按软考高分 5 段结构帮他：",
          "1. 设计一份**定制化写作提纲**（摘要、背景与职责、理论阐述、3个核心实施举措、量化效果与复盘）。",
          "2. 给出一段约 280 字的**高分摘要开头示范**，并标注需要他替换成自己项目真实数据的位置。",
        ].join("\n"),
  ].filter(Boolean);

  return {
    title: "AI 论文模拟阅卷",
    subtitle: title || topic?.title || "论文辅导",
    quickPrompts: hasDraft
      ? ["帮我把摘要压到 300 字以内且更有亮点", "帮我补充架构方案选型对比（权衡过程）", "给我补充 3 个有说服力的量化效果指标"]
      : ["帮我构思一个高并发架构实践段落", "论文里如何体现本人架构师职责？"],
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userLines.join("\n") },
    ],
  };
}

/**
 * 2. 案例分析：对照评分要点批改（未作答时自动切换为分步解题引导）
 */
export function buildCaseReviewPrompt({ caseItem, subQuestion, subIndex = 0, userAnswer = "" }) {
  const answerText = String(userAnswer || "").trim();
  const hasAnswer = answerText.length > 0;
  const label = subQuestion?.question_label || `问题 ${subIndex + 1}`;

  const systemPrompt = [
    "你是软考高级「系统架构设计师」案例分析科目阅卷导师。",
    "软考案例分析按关键词与踩分点给分，回答讲究：先给结论、分点作答、术语准确、贴合题干场景。",
    "请用简洁清晰的中文 Markdown 输出。",
  ].join("\n");

  const userLines = [
    `【案例来源】${caseItem?.term || ""} ${caseItem?.title || ""}`.trim(),
    `【案例背景】\n${clip(caseItem?.description || "无", 2200)}`,
    `【当前小问】${label}\n${clip(subQuestion?.prompt || "", 1000)}`,
    subQuestion?.reference_answer ? `【参考答案与评分要点】\n${clip(subQuestion.reference_answer, 1600)}` : "【参考答案与评分要点】（本题暂无内置参考答案，请依据软考标准作答）",
    hasAnswer ? `【考生作答】\n${clip(answerText, 1600)}` : "【考生作答】（尚未填写）",
    "",
    hasAnswer
      ? [
          "请严格对照评分要点批改考生作答：",
          "1. **得分点核对**：用列表标注 ✅ 已踩中要点、⚠️ 表述不够规范的要点、❌ 遗漏的关键得分点。",
          "2. **失分根因**：一句话点出主要差距（如术语不准、漏看题干约束、答非所问）。",
          "3. **考场高分改写版**：保留考生正确思路，润色成可直接拿满分的分点答法。",
        ].join("\n")
      : [
          "考生尚未作答。请采用**分步引导（Solve 模式）**，不要只甩答案：",
          "1. **题干抓关键词**：列出本题干中决定答案的 2~4 个核心线索。",
          "2. **审题与答题框架**：拆解这一小问应该从哪几个维度分点作答。",
          "3. **要点提示与速记**：给出核心专业术语提示，帮助考生自己组织出答案。",
        ].join("\n"),
  ].filter(Boolean);

  return {
    title: hasAnswer ? `AI 批改 · ${label}` : `AI 分步引导 · ${label}`,
    subtitle: `${caseItem?.term || ""} ${caseItem?.title || ""}`.trim(),
    quickPrompts: hasAnswer
      ? ["这题还有哪些常考变形问法？", "帮我提炼本题必背的 3 个专业术语"]
      : ["直接给我一份考场满分示范答案", "这道题对应的核心考点是什么？"],
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userLines.join("\n") },
    ],
  };
}

/**
 * 3. 选择题 / 错题追问（Solve 模式）
 */
export function buildQuestionTutorPrompt({ question, chosenAnswer = "", topic = null, errorReason = "" }) {
  const rightAnswer = String(question?.answer || "").toUpperCase();
  const mine = String(chosenAnswer || "").toUpperCase();
  const isCorrect = Boolean(mine && mine === rightAnswer);
  const optionsText = ["A", "B", "C", "D"]
    .map((k) => `${k}. ${question?.options?.[k] || "（缺失）"}`)
    .join("\n");

  const systemPrompt = [
    "你是软考高级「系统架构设计师」综合知识金牌讲师，擅长把晦涩的计算机/架构考点讲得通俗透彻。",
    "要求：直击考点本质、善用贴近工程实践的简短类比、不堆砌冗长废话，用中文 Markdown 输出。",
  ].join("\n");

  const userLines = [
    topic ? `【所属知识点】${topic.chapterName} · ${topic.name}` : "",
    `【题干】\n${clip(question?.stem || "", 1200)}`,
    `【选项】\n${optionsText}`,
    `【正确答案】${rightAnswer || "未知"}`,
    `【考生选择】${mine || "未作答"}（${isCorrect ? "回答正确" : "回答错误"}）`,
    errorReason ? `【考生自选错因】${errorReason}` : "",
    question?.analysisKind === "available" && question?.analysis
      ? `【题库原解析】\n${clip(question.analysis, 1000)}`
      : "【题库原解析】（暂无详细解析）",
    "",
    isCorrect
      ? [
          "考生做对了这题，但希望进一步吃透。请给出：",
          "1. **核心考点一句话定性**：这道题真正在考什么概念。",
          "2. **干扰项排雷**：简述其余选项分别错在哪或容易和什么混淆。",
          "3. **高频考法延伸**：软考中这个知识点还有哪些常见出题角度。",
        ].join("\n")
      : [
          "考生做错了这题，请按 Solve 模式讲透：",
          `1. **为什么选 ${mine || "错项"} 是坑**：直接点破干扰项的迷惑点。`,
          `2. **为什么选 ${rightAnswer}**：用通俗的工程类比或分步推导把底层原理讲明白。`,
          "3. **考场 10 秒速记**：总结 1 句对比口诀或判题特征，避免下次再错。",
        ].join("\n"),
  ].filter(Boolean);

  return {
    title: isCorrect ? "AI 考点深挖" : "AI 错题精讲",
    subtitle: topic ? `${topic.chapterName} · ${topic.name}` : "综合知识",
    quickPrompts: [
      "能举一个更通俗的实际开发例子吗？",
      "帮我出 1 道同考点的变式选择题自测",
      "把这题涉及的几个易混概念做成对比表",
    ],
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userLines.join("\n") },
    ],
  };
}

/**
 * 4. 学习诊断：生成个性化 7 天提分计划
 */
export function buildStudyDiagnosisPrompt({ prediction, chapterStats = [], weakTopics = [], blindSpots = [], reasons, streak, profile, currentPlanDay }) {
  const systemPrompt = [
    "你是软考高级「系统架构设计师」备考规划教练。",
    "综合知识、案例分析、论文三科均为满分 75 分、45 分及格，必须同次全部及格。",
    "请根据考生的真实量化学习数据，给出务实、可执行、高性价比的提分策略，禁止空泛鸡汤，用中文 Markdown 输出。",
  ].join("\n");

  const topGainChapters = [...chapterStats]
    .map((row) => ({ ...row, gain: row.expected * (1 - (row.correct + 1) / (row.answered + 2)) }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 5)
    .map((r) => `- ${r.name}：约占 ${Math.max(1, Math.round(r.expected))} 分，已做 ${r.answered}/${r.total} 题，正确率 ${r.accuracy === null ? "未测" : `${Math.round(r.accuracy * 100)}%`}，提分空间 +${r.gain.toFixed(1)} 分`)
    .join("\n");

  const weakText = weakTopics.slice(0, 6)
    .map((w) => `- ${w.name}（${w.chapterName}）：${w.correct}/${w.answered} 正确（${Math.round((w.accuracy || 0) * 100)}%）`)
    .join("\n");

  const blindText = blindSpots.slice(0, 5)
    .map((b) => `- ${b.name}（${b.chapterName}，历年真题 ${b.real} 次）`)
    .join("\n");

  const reasonText = (reasons?.rows || [])
    .filter((r) => r.count > 0)
    .map((r) => `${r.label} ${r.count} 次`)
    .join("、");

  const userLines = [
    "以下是考生的当前备考画像：",
    `- 考试目标日期：${profile?.targetDate || "未设置"}，每日计划时长：${profile?.dailyMinutes || 30} 分钟，当前在 60 天计划第 ${currentPlanDay || 1} 天`,
    `- 连续学习：${streak?.current || 0} 天（累计 ${streak?.totalDays || 0} 天）`,
    prediction?.reliable
      ? `- 综合知识预估分：${prediction.score} / 75 分（区间 ${prediction.low}–${prediction.high}，样本 ${prediction.answered} 题，距 45 分及格线 ${prediction.gap >= 0 ? `高出 ${prediction.gap}` : `还差 ${-prediction.gap}`} 分）`
      : `- 综合知识预估分：样本不足（已做 ${prediction?.answered || 0} 题，满 30 题可估算）`,
    topGainChapters ? `\n【提分空间 Top 5 章节】\n${topGainChapters}` : "",
    weakText ? `\n【薄弱知识点 Top 6】\n${weakText}` : "",
    blindText ? `\n【尚未接触的高频盲区】\n${blindText}` : "",
    reasonText ? `\n【错因统计】${reasonText}` : "",
    "",
    "请为考生输出一份清晰的诊断与冲刺方案：",
    "1. **现状定性与风险预警**：直说当前离三科稳过还有哪些核心短板。",
    "2. **高性价比 3 大提分抓手**：结合考频和提分空间，明确接下来最该先补哪 3 块、哪些低频章节可以先放一放。",
    "3. **未来 7 天可执行计划表**：按每天可用时长，给出 Day 1–Day 7 的具体安排（兼顾综合刷题、案例专题与论文素材积累）。",
    "4. **针对错因的刷题纠偏建议**：结合错因统计给出 2 条立即可用的改错习惯。",
  ].filter(Boolean);

  return {
    title: "AI 备考诊断与 7 天提分计划",
    subtitle: prediction?.reliable ? `当前预估 ${prediction.score}/75 分 · 每日 ${profile?.dailyMinutes || 30} 分钟` : `每日 ${profile?.dailyMinutes || 30} 分钟`,
    quickPrompts: [
      "如果只剩 30 天考前冲刺，帮我压缩成极简保过策略",
      "结合我的薄弱章节，帮我选 2 个最适合提前准备的论文主题",
      "下午案例分析我应该从哪类专题开始刷性价比最高？",
    ],
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userLines.join("\n") },
    ],
  };
}
