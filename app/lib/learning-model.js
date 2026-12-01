// 学习模型：根据作答、阅读、回忆等本地记录，计算掌握度、薄弱点、预估分、连续学习和成就。
// 只包含纯函数，便于在 node:test 中验证。
import { knowledgeFramework } from "../knowledge-framework.js";
import { EXTRA_TOPICS } from "./course-catalog.js";

export const EXAM_TOTAL = 75;
export const PASS_LINE = 45;
export const EXAM_MINUTES = 150;

export const STATUS_META = {
  new: { label: "未开始", tone: "idle" },
  learning: { label: "学习中", tone: "info" },
  weak: { label: "薄弱", tone: "bad" },
  ok: { label: "巩固中", tone: "warn" },
  mastered: { label: "已掌握", tone: "good" },
};

export function localDay(value = new Date()) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function daysBetween(fromDay, toDay) {
  const toUtc = (day) => { const [y, m, d] = String(day).split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((toUtc(toDay) - toUtc(fromDay)) / 86400000);
}

export function latestByQuestion(attempts = []) {
  const map = new Map();
  for (const attempt of attempts) {
    const previous = map.get(attempt.questionId);
    if (!previous || String(attempt.answeredAt) > String(previous.answeredAt)) map.set(attempt.questionId, attempt);
  }
  return map;
}

/** 所有可学习主题（含每章“章节综合题”）。 */
export function allTopics() {
  return knowledgeFramework.flatMap((chapter) => [
    ...chapter.topics.map((topic) => ({ ...topic, chapterId: chapter.id, chapterName: chapter.name, review: false })),
    { id: `chapter-${chapter.id}-review`, name: "章节综合题", objective: `${chapter.name}的跨主题综合练习`, chapterId: chapter.id, chapterName: chapter.name, review: true, keywords: [] },
  ]);
}

export function findTopic(topicId) {
  return allTopics().find((topic) => topic.id === topicId) || EXTRA_TOPICS.find((topic) => topic.id === topicId) || null;
}

/** 新手学习路线：先打基础，再学架构核心，然后是新技术专题，最后是记忆与计算类。 */
export const LEARNING_PATH = [
  { id: "foundation", name: "阶段一 · 计算机与软件基础", desc: "架构师的地基：硬件、操作系统、网络、数据库、安全和软件工程", topics: ["computer-organization", "storage-io", "operating-system", "system-performance", "network-protocols", "address-routing", "database-design", "relational-database", "cryptography", "access-control", "software-process", "requirements", "modeling-design", "testing-maintenance", "scope-schedule", "cost-quality", "risk-communication", "configuration-change"] },
  { id: "core", name: "阶段二 · 架构核心", desc: "考试主干：架构概念、风格、评估、分布式与可靠性，案例和论文都靠它", topics: ["architecture-concepts", "styles-patterns", "architecture-evaluation", "service-distributed", "reliability-metrics", "fault-tolerance", "recovery-availability", "reliability-analysis", "nosql-distributed-data", "warehouse-analytics", "network-design", "cloud-network", "security-defense", "security-governance"] },
  { id: "special", name: "阶段三 · 新技术与专题", desc: "云原生、AI、物联网、嵌入式和信息化，每年必出新技术题", topics: ["cloud-native", "ai-bigdata", "iot-edge", "blockchain-twin", "embedded-basics", "real-time-system", "embedded-interface", "embedded-development", "system-methods", "information-systems", "enterprise-information", "digital-transformation"] },
  { id: "memory", name: "阶段四 · 记忆与计算", desc: "知识产权、标准和数学题，考前集中突击性价比最高", topics: ["copyright", "patent-trademark", "standards", "laws-compliance", "probability-statistics", "operations-research", "economic-analysis", "quantitative-decision"] },
];
export const PATH_ORDER = LEARNING_PATH.flatMap((stage) => stage.topics);

/** 路线进度：已学数、下一课、当前阶段。 */
export function pathProgress(topicStats) {
  const studied = (id) => topicStats?.get(id)?.studied;
  const nextId = PATH_ORDER.find((id) => !studied(id)) || null;
  const stages = LEARNING_PATH.map((stage) => ({ ...stage, done: stage.topics.filter(studied).length, total: stage.topics.length }));
  return {
    done: PATH_ORDER.filter(studied).length, total: PATH_ORDER.length,
    next: nextId ? findTopic(nextId) : null, nextIndex: nextId ? PATH_ORDER.indexOf(nextId) + 1 : PATH_ORDER.length,
    stage: stages.find((stage) => stage.topics.includes(nextId)) || stages.at(-1), stages,
  };
}

/** 按历年真题分布估算每章在 75 道综合知识题中的分值。 */
export function examWeights(choices = []) {
  const real = choices.filter((item) => item.sourceType === "real" || !item.sourceType);
  const pool = real.length >= 100 ? real : choices;
  const counts = new Map(knowledgeFramework.map((chapter) => [chapter.id, 0]));
  for (const item of pool) if (counts.has(Number(item.chapterId))) counts.set(Number(item.chapterId), counts.get(Number(item.chapterId)) + 1);
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
  const weights = new Map();
  for (const [chapterId, count] of counts) weights.set(chapterId, total ? (count / total) * EXAM_TOTAL : EXAM_TOTAL / counts.size);
  return weights;
}

function topicStatus({ answered, accuracy, studied }) {
  if (!answered && !studied) return "new";
  if (answered < 3) return "learning";
  if (accuracy < 0.6) return "weak";
  if (accuracy >= 0.8 && answered >= 5) return "mastered";
  return "ok";
}

/** 每个主题的题量、作答、正确率和状态。 */
export function computeTopicStats({ choices = [], attempts = [], contentState = [] }) {
  const latest = latestByQuestion(attempts);
  const studied = new Set(contentState.filter((item) => item.kind === "topic-complete").map((item) => item.topicId));
  const stats = new Map([...allTopics(), ...EXTRA_TOPICS].map((topic) => [topic.id, {
    topicId: topic.id, chapterId: topic.chapterId, name: topic.name, chapterName: topic.chapterName, review: Boolean(topic.review), extra: Boolean(topic.extra), kind: topic.kind || "core",
    total: 0, real: 0, answered: 0, correct: 0, wrong: 0, lastAt: "",
  }]));
  for (const question of choices) {
    const row = stats.get(question.topicId);
    if (!row) continue;
    row.total += 1;
    if (question.sourceType === "real") row.real += 1;
    const attempt = latest.get(question.id);
    if (attempt) {
      row.answered += 1;
      if (attempt.correct) row.correct += 1; else row.wrong += 1;
      if (String(attempt.answeredAt) > row.lastAt) row.lastAt = String(attempt.answeredAt);
    }
  }
  for (const row of stats.values()) {
    row.studied = studied.has(row.topicId);
    row.accuracy = row.answered ? row.correct / row.answered : null;
    row.smoothed = (row.correct + 1) / (row.answered + 2);
    row.coverage = row.total ? row.answered / row.total : 0;
    row.status = topicStatus({ answered: row.answered, accuracy: row.accuracy ?? 0, studied: row.studied });
  }
  return stats;
}

/** 汇总到章节，并附带预估分值。 */
export function computeChapterStats(topicStats, weights = new Map()) {
  return knowledgeFramework.map((chapter) => {
    const topics = [...topicStats.values()].filter((row) => !row.extra && row.chapterId === chapter.id);
    const total = topics.reduce((sum, row) => sum + row.total, 0);
    const answered = topics.reduce((sum, row) => sum + row.answered, 0);
    const correct = topics.reduce((sum, row) => sum + row.correct, 0);
    const learnable = topics.filter((row) => !row.review);
    const accuracy = answered ? correct / answered : null;
    return {
      chapterId: chapter.id, name: chapter.name, priority: chapter.priority, focus: chapter.focus,
      total, answered, correct, wrong: answered - correct, accuracy,
      coverage: total ? answered / total : 0,
      studiedTopics: learnable.filter((row) => row.studied).length,
      topicCount: learnable.length,
      mastered: learnable.filter((row) => row.status === "mastered").length,
      weak: learnable.filter((row) => row.status === "weak").length,
      expected: weights.get(chapter.id) || 0,
      status: topicStatus({ answered, accuracy: accuracy ?? 0, studied: learnable.some((row) => row.studied) }),
      topics,
    };
  });
}

/** 薄弱主题：做过足够题目且正确率偏低，再按考频加权排序。 */
export function rankWeakTopics(topicStats, { limit = 5, minAnswered = 3 } = {}) {
  return [...topicStats.values()]
    .filter((row) => row.answered >= minAnswered && row.accuracy < 0.75)
    .map((row) => ({ ...row, priority: (1 - row.smoothed) * (1 + Math.log1p(row.real) / 3) * (1 + Math.min(row.wrong, 10) / 20) }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, limit);
}

/** 盲区：历年常考但还没碰过的主题。 */
export function findBlindSpots(topicStats, { limit = 5 } = {}) {
  return [...topicStats.values()]
    .filter((row) => !row.review && row.answered === 0 && !row.studied && row.total > 0)
    .sort((a, b) => b.real - a.real || b.total - a.total)
    .slice(0, limit);
}

/** 用章节正确率 × 历年考频估算综合知识得分。 */
export function predictScore(chapterStats) {
  const answered = chapterStats.reduce((sum, row) => sum + row.answered, 0);
  const correct = chapterStats.reduce((sum, row) => sum + row.correct, 0);
  const prior = (correct + 1) / (answered + 2);
  const k = 4;
  const score = chapterStats.reduce((sum, row) => sum + row.expected * ((row.correct + k * prior) / (row.answered + k)), 0);
  const margin = Math.max(2, Math.round((EXAM_TOTAL * 0.5) / Math.sqrt(answered + 4)));
  return {
    score: Math.round(score), low: Math.max(0, Math.round(score) - margin), high: Math.min(EXAM_TOTAL, Math.round(score) + margin),
    answered, reliable: answered >= 30, passLine: PASS_LINE, gap: Math.round(score) - PASS_LINE,
  };
}

/** 每日学习活动量（作答、主题学完、回忆、模考）。 */
export function activityByDay(attempts = [], contentState = []) {
  const days = new Map();
  const bump = (value, amount = 1) => { if (!value) return; const key = localDay(value); days.set(key, (days.get(key) || 0) + amount); };
  for (const attempt of attempts) bump(attempt.answeredAt);
  for (const item of contentState) {
    if (item.kind === "topic-complete") bump(item.updatedAt, 3);
    if (item.kind === "recall") bump(item.reviewedAt || item.updatedAt);
  }
  return days;
}

export function streakInfo(days, today = localDay()) {
  const has = (offset) => {
    const date = new Date(`${today}T12:00:00`);
    date.setDate(date.getDate() - offset);
    return days.has(localDay(date));
  };
  const activeToday = has(0);
  let current = 0;
  for (let offset = activeToday ? 0 : 1; has(offset); offset += 1) current += 1;
  const sorted = [...days.keys()].sort();
  let best = 0, run = 0, previous = null;
  for (const day of sorted) {
    run = previous && daysBetween(previous, day) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return { current, best, activeToday, totalDays: days.size };
}

export const LEVELS = [
  { xp: 0, name: "编码新人" },
  { xp: 300, name: "软件工程师" },
  { xp: 1000, name: "高级工程师" },
  { xp: 2500, name: "技术骨干" },
  { xp: 5000, name: "系统设计师" },
  { xp: 9000, name: "系统架构师" },
  { xp: 15000, name: "首席架构师" },
];

export function xpInfo({ attempts = [], contentState = [] }) {
  const correct = attempts.filter((item) => item.correct).length;
  const xp = correct * 10 + attempts.filter((item) => !item.correct && item.answer !== "").length * 4
    + contentState.filter((item) => item.kind === "topic-complete").length * 30
    + contentState.filter((item) => item.kind === "recall").length * 5
    + contentState.filter((item) => item.kind === "exam-result").length * 60;
  let index = 0;
  for (let i = 0; i < LEVELS.length; i += 1) if (xp >= LEVELS[i].xp) index = i;
  const next = LEVELS[index + 1] || null;
  const progress = next ? (xp - LEVELS[index].xp) / (next.xp - LEVELS[index].xp) : 1;
  return { xp, level: index + 1, name: LEVELS[index].name, next, progress };
}

export function xpForAnswer(correct) { return correct ? 10 : 4; }

/** 错题“翻盘”数：曾经错过，最近一次答对。 */
export function recoveredCount(attempts = []) {
  const history = new Map();
  for (const attempt of [...attempts].sort((a, b) => String(a.answeredAt).localeCompare(String(b.answeredAt)))) {
    const row = history.get(attempt.questionId) || { wrong: false, last: null };
    if (!attempt.correct) row.wrong = true;
    row.last = attempt.correct;
    history.set(attempt.questionId, row);
  }
  return [...history.values()].filter((row) => row.wrong && row.last).length;
}

export function computeAchievements({ attempts = [], contentState = [], streak, chapterStats = [] }) {
  const distinct = latestByQuestion(attempts).size;
  const exams = contentState.filter((item) => item.kind === "exam-result");
  const studied = contentState.filter((item) => item.kind === "topic-complete").length;
  const recovered = recoveredCount(attempts);
  const conquered = chapterStats.filter((row) => row.answered >= 20 && row.accuracy >= 0.8).length;
  const list = [
    { id: "first", icon: "🌱", name: "迈出第一步", desc: "完成第 1 道题", unlocked: attempts.length > 0 },
    { id: "streak3", icon: "🔥", name: "三日不断", desc: "连续学习 3 天", unlocked: streak.best >= 3 },
    { id: "streak7", icon: "⚡", name: "一周坚持", desc: "连续学习 7 天", unlocked: streak.best >= 7 },
    { id: "streak21", icon: "🏅", name: "习惯养成", desc: "连续学习 21 天", unlocked: streak.best >= 21 },
    { id: "q100", icon: "💯", name: "百题斩", desc: "累计做过 100 道不同的题", unlocked: distinct >= 100 },
    { id: "q500", icon: "🗡️", name: "五百题刃", desc: "累计做过 500 道不同的题", unlocked: distinct >= 500 },
    { id: "topics10", icon: "🧭", name: "知识探索者", desc: "学完 10 个知识主题", unlocked: studied >= 10 },
    { id: "topicsAll", icon: "🗺️", name: "全图点亮", desc: "学完全部 52 个主题", unlocked: studied >= 52 },
    { id: "recover20", icon: "🔁", name: "错题克星", desc: "把 20 道错题重新做对", unlocked: recovered >= 20 },
    { id: "exam1", icon: "📝", name: "初上考场", desc: "完成 1 次模拟考试", unlocked: exams.length >= 1 },
    { id: "examPass", icon: "🎯", name: "模考及格", desc: `模考得分达到 ${PASS_LINE} 分`, unlocked: exams.some((item) => Number(item.score) >= PASS_LINE) },
    { id: "chapter", icon: "🏰", name: "攻克一章", desc: "某章做满 20 题且正确率 ≥ 80%", unlocked: conquered >= 1 },
  ];
  return list;
}

export const ERROR_REASONS = [
  { id: "concept", label: "概念不清", advice: "回到知识主题，先用自己的话复述概念，再做 3 道同主题题。" },
  { id: "confuse", label: "记混了", advice: "把相近概念做成对比表，重点看“易错”一栏。" },
  { id: "careless", label: "审题失误", advice: "做题时圈出“不正确/不属于/最”等限定词，先排除再选择。" },
  { id: "calc", label: "计算失误", advice: "整理公式卡片，计算题写出中间步骤再核对单位。" },
  { id: "unknown", label: "完全没学过", advice: "这是盲区，优先学习对应主题，比刷题更省时间。" },
];

export function errorReasonStats(contentState = []) {
  const counts = new Map(ERROR_REASONS.map((reason) => [reason.id, 0]));
  for (const item of contentState) if (item.kind === "error-reason" && counts.has(item.reason)) counts.set(item.reason, counts.get(item.reason) + 1);
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
  return { total, rows: ERROR_REASONS.map((reason) => ({ ...reason, count: counts.get(reason.id) })).sort((a, b) => b.count - a.count) };
}

/** 选择题的间隔复习：答错当天到期，连续答对 1/2/3/4+ 次后分别间隔 1/3/7/15 天。 */
export function dueQuestionIds(attempts = [], contentState = [], now = new Date(), availableIds = null) {
  const histories = new Map();
  for (const item of attempts) {
    if (!histories.has(item.questionId)) histories.set(item.questionId, []);
    histories.get(item.questionId).push(item);
  }
  const ids = new Set(contentState.filter((item) => item.kind === "uncertain-question").map((item) => item.targetId));
  for (const [questionId, rows] of histories) {
    rows.sort((a, b) => String(a.answeredAt).localeCompare(String(b.answeredAt)));
    const latest = rows.at(-1);
    let streak = 0;
    for (let index = rows.length - 1; index >= 0 && rows[index].correct; index -= 1) streak += 1;
    const days = !latest.correct ? 0 : streak <= 1 ? 1 : streak === 2 ? 3 : streak === 3 ? 7 : 15;
    const due = new Date(latest.answeredAt);
    due.setDate(due.getDate() + days);
    if (due <= now) ids.add(questionId);
  }
  return availableIds ? new Set([...ids].filter((id) => availableIds.has(id))) : ids;
}

// ---------- 组题 ----------

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) { hash ^= value.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}

export function shuffle(items, seed = String(Date.now())) {
  return [...items].map((item) => ({ item, key: hashString(`${seed}:${item.id ?? item}`) })).sort((a, b) => a.key - b.key).map((row) => row.item);
}

const hasAnalysis = (question) => {
  const text = String(question.analysis || "");
  return text.length > 8 && !text.includes("待补充") && !/PDF\s*自动抽取/.test(text);
};

/** 偏好：先未做/错题，再有解析的，再真题。 */
function rankForLearning(questions, latest, seed) {
  return shuffle(questions, seed).sort((a, b) => {
    const score = (q) => {
      const attempt = latest.get(q.id);
      return (attempt ? (attempt.correct ? 3 : 0) : 1) * 10 + (hasAnalysis(q) ? 0 : 4) + (q.sourceType === "real" ? 0 : 1);
    };
    return score(a) - score(b);
  });
}

export function pickTopicQuestions(choices, attempts, topicId, count = 5, seed = localDay()) {
  const latest = latestByQuestion(attempts);
  const topic = findTopic(topicId);
  const pool = choices.filter((q) => (topic?.review ? q.chapterId === topic.chapterId : q.topicId === topicId));
  return rankForLearning(pool, latest, `${seed}:${topicId}`).slice(0, count);
}

export function pickChapterQuestions(choices, attempts, chapterId, count = 10, seed = localDay()) {
  const latest = latestByQuestion(attempts);
  return rankForLearning(choices.filter((q) => Number(q.chapterId) === Number(chapterId)), latest, `${seed}:c${chapterId}`).slice(0, count);
}

/** 智能练习：到期复习 + 薄弱主题 + 高频新题。 */
export function pickSmartMix({ choices, attempts, contentState, topicStats, count = 10, seed = String(Date.now()) }) {
  const latest = latestByQuestion(attempts);
  const byId = new Map(choices.map((q) => [q.id, q]));
  const chosen = new Map();
  const add = (question, reason) => { if (question && !chosen.has(question.id) && chosen.size < count) chosen.set(question.id, { question, reason }); };
  const due = shuffle([...dueQuestionIds(attempts, contentState, new Date(), new Set(byId.keys()))], seed).map((id) => byId.get(id));
  due.slice(0, Math.ceil(count * 0.3)).forEach((q) => add(q, "到期复习"));
  const weak = rankWeakTopics(topicStats, { limit: 3 });
  for (const topic of weak) {
    const pool = rankForLearning(choices.filter((q) => q.topicId === topic.topicId && !(latest.get(q.id)?.correct)), latest, seed);
    pool.slice(0, Math.ceil((count * 0.4) / Math.max(1, weak.length))).forEach((q) => add(q, `补强：${topic.name}`));
  }
  const realCounts = new Map([...topicStats.values()].map((row) => [row.topicId, row.real]));
  // 先学后练：优先出已经学过的主题的新题，没学过的主题排在后面
  const studied = (q) => (topicStats.get(q.topicId)?.studied ? 1 : 0);
  const fresh = shuffle(choices.filter((q) => !latest.has(q.id)), seed)
    .sort((a, b) => (studied(b) - studied(a)) || (hasAnalysis(b) - hasAnalysis(a)) || ((realCounts.get(b.topicId) || 0) - (realCounts.get(a.topicId) || 0)));
  // 避免集中在同一主题
  const perTopic = new Map();
  for (const q of fresh) {
    if (chosen.size >= count) break;
    const used = perTopic.get(q.topicId) || 0;
    if (used >= 2) continue;
    perTopic.set(q.topicId, used + 1);
    add(q, studied(q) ? "已学新题" : "高频新题");
  }
  due.forEach((q) => add(q, "到期复习"));
  return [...chosen.values()];
}

/** 快速诊断：每章 1~2 道有解析的真题。 */
export function pickDiagnostic(choices, seed = localDay()) {
  const result = [];
  for (const chapter of knowledgeFramework) {
    const pool = shuffle(choices.filter((q) => Number(q.chapterId) === chapter.id && hasAnalysis(q)), `${seed}:diag:${chapter.id}`)
      .sort((a, b) => (a.sourceType === "real" ? 0 : 1) - (b.sourceType === "real" ? 0 : 1));
    const take = ["核心", "重点"].includes(chapter.priority) ? 2 : 1;
    result.push(...pool.slice(0, take));
  }
  return result;
}

/** 按历年考频随机组一套 75 题。 */
export function pickMockPaper(choices, weights, seed = String(Date.now())) {
  const picked = [];
  const used = new Set();
  const targets = knowledgeFramework.map((chapter) => ({ chapterId: chapter.id, n: Math.round(weights.get(chapter.id) || 0) }));
  let diff = EXAM_TOTAL - targets.reduce((sum, row) => sum + row.n, 0);
  targets.sort((a, b) => b.n - a.n);
  for (let i = 0; diff !== 0 && targets.length; i = (i + 1) % targets.length) { targets[i].n += Math.sign(diff); diff -= Math.sign(diff); }
  for (const target of targets) {
    const pool = shuffle(choices.filter((q) => Number(q.chapterId) === target.chapterId), `${seed}:${target.chapterId}`)
      .sort((a, b) => (hasAnalysis(b) - hasAnalysis(a)));
    for (const q of pool.slice(0, target.n)) { picked.push(q); used.add(q.id); }
  }
  if (picked.length < EXAM_TOTAL) for (const q of shuffle(choices, seed)) { if (picked.length >= EXAM_TOTAL) break; if (!used.has(q.id)) picked.push(q); }
  return shuffle(picked, `${seed}:order`);
}

export function realPapers(choices) {
  const map = new Map();
  for (const q of choices) if (q.sourceType === "real") map.set(q.term, (map.get(q.term) || 0) + 1);
  return [...map.entries()].map(([term, count]) => ({ term, count })).sort((a, b) => b.term.localeCompare(a.term, "zh-Hans-CN", { numeric: true }));
}

export function paperQuestions(choices, term) {
  return choices.filter((q) => q.sourceType === "real" && q.term === term).sort((a, b) => Number(a.questionNo || 0) - Number(b.questionNo || 0)).slice(0, EXAM_TOTAL);
}

// ---------- 今日任务 ----------

export function dailyBudget(minutes = 30) {
  const m = Number(minutes) || 30;
  if (m <= 15) return { review: 4, learnMin: 8, practice: 3, weak: 0 };
  if (m <= 30) return { review: 6, learnMin: 15, practice: 5, weak: 0 };
  if (m <= 45) return { review: 8, learnMin: 20, practice: 8, weak: 5 };
  return { review: 12, learnMin: 25, practice: 10, weak: 8 };
}

/**
 * 今日任务：到期复习 → 学一个新主题 → 主题练习 → 补强薄弱点（严格控制在用户每日时间预算内）。
 */
export function buildDailyMission({ profile, planTopicIds = [], attempts = [], contentState = [], topicStats, availableIds, now = new Date() }) {
  const today = localDay(now);
  const dailyMin = Number(profile?.dailyMinutes) || 30;
  const budget = dailyBudget(dailyMin);
  const todayAttempts = attempts.filter((item) => localDay(item.answeredAt) === today);
  const tasks = [];

  const reviewDoneToday = new Set(todayAttempts.filter((item) => item.mode === "review").map((item) => item.questionId)).size;
  const dueNow = dueQuestionIds(attempts, contentState, now, availableIds).size;
  const reviewTotal = Math.min(budget.review, dueNow + reviewDoneToday);
  if (reviewTotal > 0) tasks.push({
    id: "review", kind: "review", icon: "🔁", title: "复习到期题", minutes: Math.max(2, Math.round(reviewTotal * 0.8)),
    detail: "按遗忘曲线安排，先巩固快要忘掉的内容", current: Math.min(reviewDoneToday, reviewTotal), total: reviewTotal,
    done: reviewDoneToday >= reviewTotal, count: Math.min(dueNow, budget.review),
  });

  const studiedBeforeToday = new Set(contentState.filter((item) => item.kind === "topic-complete" && localDay(item.updatedAt) < today).map((item) => item.topicId));
  const studiedToday = new Set(contentState.filter((item) => item.kind === "topic-complete" && localDay(item.updatedAt) === today).map((item) => item.topicId));
  const learnable = planTopicIds.filter((id) => !String(id).endsWith("-review"));
  const fallback = allTopics().filter((topic) => !topic.review).map((topic) => topic.id);
  const learnTopicId = [...learnable, ...fallback].find((id) => !studiedBeforeToday.has(id)) || learnable[0] || fallback[0];
  const learnTopic = findTopic(learnTopicId);
  if (learnTopic) {
    const done = studiedToday.has(learnTopic.id);
    tasks.push({
      id: "learn", kind: "learn", icon: "📖", title: `学习：${learnTopic.name}`, minutes: budget.learnMin,
      detail: `${learnTopic.chapterName} · 先读懂讲义，每节有小测验`, current: Number(done), total: 1, done, topicId: learnTopic.id, chapterId: learnTopic.chapterId,
    });
    const stats = topicStats?.get(learnTopic.id);
    const answeredToday = new Set(todayAttempts.filter((item) => item.topicId === learnTopic.id).map((item) => item.questionId)).size;
    const total = Math.min(budget.practice, stats?.total || 0);
    if (total > 0) tasks.push({
      id: "practice", kind: "practice", icon: "✍️", title: `练习：${learnTopic.name}`, minutes: Math.max(3, Math.round(total * 1.1)),
      detail: done ? "趁热做真题，检验是否真的会用" : "建议先完成上一步的讲义，再来做题", current: Math.min(answeredToday, total), total, done: answeredToday >= total,
      topicId: learnTopic.id, chapterId: learnTopic.chapterId, locked: !done,
    });
  }

  if (budget.weak > 0 && topicStats) {
    const weak = rankWeakTopics(topicStats, { limit: 3 }).find((row) => row.topicId !== learnTopicId);
    if (weak) {
      const answeredToday = new Set(todayAttempts.filter((item) => item.topicId === weak.topicId).map((item) => item.questionId)).size;
      const total = Math.min(budget.weak, weak.total);
      tasks.push({
        id: "weak", kind: "weak", icon: "🎯", title: `补强：${weak.name}`, minutes: Math.max(3, Math.round(total * 1.1)),
        detail: `正确率 ${Math.round(weak.accuracy * 100)}%，是你当前最该补的一块`, current: Math.min(answeredToday, total), total,
        done: answeredToday >= total, topicId: weak.topicId, chapterId: weak.chapterId,
      });
    }
  }

  const goalQuestions = tasks.filter((task) => task.kind !== "learn").reduce((sum, task) => sum + task.total, 0);
  const rawMinutes = tasks.reduce((sum, task) => sum + task.minutes, 0);
  return {
    tasks, today,
    answeredToday: new Set(todayAttempts.map((item) => item.questionId)).size,
    correctToday: todayAttempts.filter((item) => item.correct).length,
    attemptsToday: todayAttempts.length,
    goalQuestions,
    minutes: Math.min(dailyMin, rawMinutes),
    completed: tasks.length > 0 && tasks.every((task) => task.done),
  };
}

export function examPhase(daysLeft) {
  if (daysLeft === null || daysLeft === undefined) return { name: "自定节奏", tip: "设置考试日期后，会按阶段调整建议。" };
  if (daysLeft < 0) return { name: "考试已结束", tip: "可以在“我的”里更新下一次考试日期。" };
  if (daysLeft <= 30) return { name: "冲刺阶段", tip: "以模考和错题为主，每周至少 1 套完整模考，补齐高频盲区。" };
  if (daysLeft <= 75) return { name: "强化阶段", tip: "按章节专项刷题，盯住薄弱主题，开始练案例和论文。" };
  return { name: "基础阶段", tip: "按计划逐个学习主题，学完立刻做题，先求覆盖再求速度。" };
}

export function encouragement({ streak, mission, weakCount }) {
  if (mission?.completed) return "今天的任务全部完成，记忆正在被巩固。适当休息，或者再挑战一组智能练习。";
  if (streak?.current >= 7) return `已经连续学习 ${streak.current} 天，坚持的人最后都会通过。`;
  if (streak?.current >= 2 && !streak.activeToday) return `已连续 ${streak.current} 天，今天学一点就能保持连胜。`;
  if (weakCount) return "薄弱点已经找到了，集中补强比平均用力更有效。";
  return "每天进步一点点，架构师之路从今天这一题开始。";
}
