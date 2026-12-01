import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { classifyKnowledge, knowledgeFramework } from "../app/knowledge-framework.js";
import { knowledgeCards } from "../app/study-data.js";
import { teachingSupplements } from "../app/teaching-supplements.js";

const sourceRules = [
  { match: /核心宝典/, key: "core", title: "核心宝典", description: "系统架构设计师完整知识体系", category: "knowledge" },
  { match: /默写本/, key: "recall", title: "主动默写本", description: "挖空式回忆与重点概念复习", category: "recall" },
  { match: /论文提炼/, key: "essay_notes", title: "论文提炼", description: "论文论点、技术措施与架构素材", category: "essay" },
  { match: /论文范文/, key: "essay_examples", title: "论文范文", description: "架构风格、云原生、安全与 ABSD 范文", category: "essay" },
  { match: /案例提炼/, key: "case_notes", title: "案例提炼", description: "案例题常见问法与标准答题要点", category: "case" },
  { match: /架构知识点集锦/, key: "architecture_essentials", title: "架构精华集锦", description: "按章节梳理的考情与架构知识精讲", category: "knowledge" },
  { match: /经典100题/, key: "classic_questions", title: "经典 100 题", description: "带答案解析的高频选择题训练", category: "question" },
  { match: /考前二十问/, key: "preexam_qa", title: "考前二十问", description: "考前高频问答与概念串联", category: "review" },
  { match: /考前几页纸/, key: "cheat_sheet", title: "考前几页纸", description: "临考快速扫描的核心速记", category: "review" },
  { match: /双色笔记/, key: "color_notes", title: "双色笔记", description: "完整答案版章节笔记", category: "knowledge" },
  { match: /思维导图/, key: "mind_map", title: "思维导图", description: "知识结构与概念关联导图文本", category: "map" },
  { match: /易混淆知识点/, key: "confusions", title: "易混淆知识点", description: "相似概念边界与对照记忆", category: "comparison" },
  { match: /重要知识点100条/, key: "key_points_100", title: "重要知识点 100 条", description: "按高频程度整理的百条考前重点", category: "review" },
];

const chapterNames = knowledgeFramework.map((chapter) => chapter.name);

const noisePatterns = [
  /^#\s/,
  /^e[)）]?希赛$/,
  /^内部资料[，,]?禁止传播$/,
  /^本资料为非学员版本$/,
  /^希赛网[:：]/,
  /^学员版本请联系希赛网客服/,
  /^希赛网.*在线职业教育平台$/,
  /^客服热线[:：]/,
  /^\d+\s*\/\s*\d+$/,
  /^[.…]+\d{1,3}$/,
];

function chapterIdFromName(line) {
  if (line.includes("系统工程") || line.includes("信息系统基础")) return 1;
  if (line.includes("软件工程")) return 2;
  if (line.includes("软件架构")) return 3;
  if (line.includes("信息安全")) return 4;
  if (line.includes("可靠性")) return 5;
  if (line.includes("项目管理")) return 6;
  if (line.includes("计算机系统") || line.includes("操作系统") || line.includes("计算机组成")) return 7;
  if (line.includes("嵌入式")) return 8;
  if (line.includes("数据库")) return 9;
  if (line.includes("计算机网络")) return 10;
  if (line.includes("数学") || line.includes("经济管理")) return 11;
  if (line.includes("知识产权") || line.includes("标准化")) return 12;
  if (line.includes("未来信息") || line.includes("综合技术")) return 13;
  return null;
}

function chapterIdFromLine(line) {
  if (!/^第(?:[一二三四五六七八九十百]+|\d+)章/.test(line)) return null;
  return chapterIdFromName(line);
}

function sectionChapterIdFromLine(line) {
  if (!/^(?:[一二三四五六七八九十百]+、|.{2,20}章节[：:]?$)/.test(line)) return null;
  return chapterIdFromName(line);
}

function cleanLines(raw) {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim().replaceAll("**", "").replace(/\s+/g, " "))
    .filter(Boolean)
    .filter((line) => !noisePatterns.some((pattern) => pattern.test(line)));
}

function isStructural(line) {
  return /^第(?:[一二三四五六七八九十百]+|\d+)章/.test(line)
    || /^\d+(\.\d+)*[^\d]/.test(line)
    || /^知识点\d+/.test(line)
    || /^论.{2,50}$/.test(line)
    || /^(目录|范例|摘要部分|正文部分)[：:]?$/.test(line)
    || /^[一二三四五六七八九十]+、/.test(line)
    || (line.length <= 32 && /[：:]$/.test(line));
}

function toParagraphs(lines) {
  const paragraphs = [];
  let current = "";
  const flush = () => {
    if (current.trim()) paragraphs.push(current.trim());
    current = "";
  };

  for (const line of lines) {
    if (isStructural(line)) {
      flush();
      paragraphs.push(line);
      continue;
    }
    current += line;
    if (/[。！？；：.!?;:]$/.test(line) || current.length >= 180) flush();
  }
  flush();
  return paragraphs;
}

function findEssaySection(lines, previous) {
  const exampleTitle = lines.find((line) => /^论.{2,50}$/.test(line));
  if (exampleTitle) return exampleTitle;
  const topic = lines.find((line) => line.length <= 30
    && /[：:]$/.test(line)
    && /(系统|架构|设计|安全|数据库|数据|云|软件|分布式|可靠|测试|维护|建模)/.test(line)
    && !/^(原理|优点|缺点|作用|例如)[：:]$/.test(line));
  return topic?.replace(/[：:]$/, "") || previous;
}

function findGeneralSection(lines, previous) {
  const section = lines.slice(0, 40).find((line) => line.length <= 42
    && (/^[一二三四五六七八九十百]+、/.test(line) || /章节[：:]$/.test(line)));
  return section?.replace(/[：:]$/, "") || previous;
}

function makePageTitle(lines, source, page, chapterId, section) {
  if (lines.includes("目录")) return "目录";
  const candidate = lines.find((line) => line.length <= 54
    && !/^第(?:[一二三四五六七八九十百]+|\d+)章/.test(line)
    && (/^知识点\d+/.test(line)
      || /^\d+(\.\d+)+/.test(line)
      || /^论.{2,50}$/.test(line)
      || (line.length <= 28 && /[：:]$/.test(line))));
  if (candidate) return candidate.replace(/[，。]$/, "");
  if (section) return section;
  if (chapterId) return chapterNames[chapterId - 1];
  return `${source.title} · 第 ${page} 页`;
}

async function parseSource(source) {
  const raw = await readFile(path.join("temp", source.file), "utf8");
  const split = raw.split(/^## 第 (\d+) 页\s*$/m);
  const pages = [];
  let currentChapterId = null;
  let currentSection = "";

  for (let index = 1; index < split.length; index += 2) {
    const page = Number(split[index]);
    const lines = cleanLines(split[index + 1] || "");
    if (!lines.length) continue;

    const chapterMatches = lines.map(chapterIdFromLine).filter(Boolean);
    const sectionChapter = lines.slice(0, 40).map(sectionChapterIdFromLine).find(Boolean);
    const isContents = lines.includes("目录")
      || chapterMatches.length >= 4
      || (source.key === "core" && page <= 6);
    if (!isContents && chapterMatches.length) currentChapterId = chapterMatches[0];
    else if (!isContents && sectionChapter) currentChapterId = sectionChapter;
    if (source.category === "essay") currentSection = findEssaySection(lines, currentSection);
    else if (["case", "question"].includes(source.category)) currentSection = findGeneralSection(lines, currentSection);

    const paragraphs = toParagraphs(lines);
    const content = paragraphs.join("\n\n");
    pages.push({
      id: `${source.key}-${page}`,
      sourceKey: source.key,
      sourceTitle: source.title,
      category: source.category,
      page,
      chapterId: isContents ? null : currentChapterId,
      chapterName: isContents || !currentChapterId ? "" : chapterNames[currentChapterId - 1],
      section: currentSection,
      title: makePageTitle(lines, source, page, isContents ? null : currentChapterId, currentSection),
      content,
      preview: content.replace(/\n+/g, " ").slice(0, 180),
    });
  }

  return { ...source, pageCount: pages.length, pages };
}

const discoveredFiles = (await readdir("temp", { withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name.toLocaleLowerCase().endsWith(".md"))
  .map((entry) => entry.name)
  .sort((a, b) => a.localeCompare(b, "zh-CN"));

let importedSources = [];
try {
  const importManifest = JSON.parse(await readFile(path.join("temp", "0919-imported", "manifest.json"), "utf8"));
  importedSources = importManifest.sources.map(({ key, title, description, category, file, originalPath, sha256, status }) => ({
    key, title, description, category, file, originalPath, sha256, status,
  }));
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}

const sources = [...discoveredFiles.map((file, index) => {
  const rule = sourceRules.find((item) => item.match.test(file));
  if (rule) return { ...rule, file };
  const title = file
    .replace(/^2025年上半年系统架构设计师/, "")
    .replace(/【.*?】/g, "")
    .replace(/\.md$/i, "") || `补充资料 ${index + 1}`;
  return {
    key: `extra_${index + 1}`,
    title,
    description: "自动发现的补充学习资料",
    category: "extra",
    file,
  };
}), ...importedSources].sort((a, b) => {
  const aIndex = sourceRules.findIndex((rule) => rule.key === a.key);
  const bIndex = sourceRules.findIndex((rule) => rule.key === b.key);
  return (aIndex < 0 ? 999 : aIndex) - (bIndex < 0 ? 999 : bIndex);
});

const parsedSources = await Promise.all(sources.map(parseSource));
const rawPages = parsedSources.flatMap((source) => source.pages);
const learningLayerByCategory = {
  knowledge: "理解",
  map: "理解",
  recall: "记忆",
  review: "记忆",
  comparison: "记忆",
  question: "应用",
  case: "应用",
  essay: "输出",
  extra: "补充",
};
const pages = rawPages.map((page) => {
  const learningLayer = learningLayerByCategory[page.category] || "补充";
  if (page.title === "目录") return { ...page, topicId: null, topicName: "资料索引", learningLayer, frameworkStatus: "reference" };
  const text = `${page.title} ${page.section} ${page.content.slice(0, 2400)}`;
  const match = page.chapterId ? classifyKnowledge(text, page.chapterId) : classifyKnowledge(text);
  if (!match && page.chapterId) return {
    ...page,
    topicId: `chapter-${page.chapterId}-review`,
    topicName: "章节导读与综合题",
    learningLayer,
    frameworkStatus: "organized",
  };
  if (!match) return { ...page, topicId: null, topicName: "资料索引", learningLayer, frameworkStatus: "reference" };
  return {
    ...page,
    chapterId: page.chapterId || match.chapterId,
    chapterName: chapterNames[(page.chapterId || match.chapterId) - 1],
    topicId: match.topicId,
    topicName: match.topicName,
    learningLayer,
    frameworkStatus: "organized",
  };
});
const meaninglessTitle = /^(解析|例如|例|答案|参考答案|说明|知识点|问题)[：:]?$/;
const sourceRank = { core: 1, architecture_essentials: 2, color_notes: 3, key_points_100: 4, cheat_sheet: 5, recall: 6, preexam_qa: 7, confusions: 8, classic_questions: 9, case_notes: 10, essay_notes: 11, essay_examples: 12 };
const cleanItemTitle = (value, page) => {
  const cleaned = String(value || "").replace(/^(?:解析|例如|例|答案|参考答案|说明)[：:]\s*/u, "").replace(/[：:]$/, "").trim();
  if (cleaned && !meaninglessTitle.test(cleaned)) return cleaned.slice(0, 72);
  return page.topicName || page.chapterName || `${page.sourceTitle}第 ${page.page} 页`;
};
const inferItemType = (text, category) => {
  if (category === "essay") return "essay";
  if (category === "case") return "case";
  if (category === "question" || /^(?:问题|问|例题|【例)/.test(text)) return "question";
  if (/区别|对比|比较|异同/.test(text)) return "comparison";
  if (/[?？]$/.test(text.slice(0, 90))) return "qa";
  return "knowledge";
};
const phaseForDay = (day) => {
  if (day <= 14) return "基础知识";
  if (day <= 21) return "架构基础";
  if (day <= 25) return "一轮收束";
  if (day <= 45) return "案例训练";
  if (day <= 55) return "论文训练";
  return "冲刺复盘";
};
const primaryTopicByDay = {
  1: "computer-organization", 2: "storage-io", 3: "operating-system", 4: "operating-system",
  5: "address-routing", 6: "database-design", 7: "relational-database", 8: "cryptography",
  9: "software-process", 10: "modeling-design", 11: "testing-maintenance", 12: "testing-maintenance",
  13: "modeling-design", 14: "risk-communication", 15: "architecture-concepts", 16: "styles-patterns",
  17: "architecture-evaluation", 18: "reliability-analysis", 19: "architecture-concepts", 20: "ai-bigdata",
  21: "iot-edge", 22: "economic-analysis", 23: "copyright", 24: "chapter-3-review", 25: "chapter-3-review",
  26: "styles-patterns", 27: "styles-patterns", 28: "architecture-evaluation", 29: "architecture-evaluation",
  30: "architecture-evaluation", 31: "nosql-distributed-data", 32: "nosql-distributed-data", 33: "database-design",
  34: "nosql-distributed-data", 35: "nosql-distributed-data", 36: "service-distributed", 37: "network-design",
  38: "cloud-native", 39: "service-distributed", 40: "service-distributed", 41: "iot-edge", 42: "ai-bigdata",
  43: "ai-bigdata", 44: "ai-bigdata", 45: "ai-bigdata", 46: "architecture-evaluation", 47: "architecture-evaluation",
  48: "architecture-evaluation", 49: "service-distributed", 50: "service-distributed", 51: "cloud-native",
  52: "nosql-distributed-data", 53: "architecture-evaluation", 54: "architecture-evaluation", 55: "architecture-evaluation",
  56: "chapter-3-review", 57: "chapter-3-review", 58: "chapter-3-review", 59: "chapter-3-review", 60: "chapter-3-review",
};
const topicLookup = new Map(knowledgeFramework.flatMap((chapter) => [
  ...chapter.topics.map((topic) => [topic.id, { ...topic, chapterId: chapter.id }]),
  [`chapter-${chapter.id}-review`, { id: `chapter-${chapter.id}-review`, name: "章节导读与综合题", chapterId: chapter.id }],
]));
const learningFiles = (await readdir(path.join("temp", "学习日志"), { withFileTypes: true }))
  .filter((entry) => entry.isFile() && /^\d+-day\.md$/i.test(entry.name))
  .sort((a, b) => Number(a.name.match(/^\d+/)[0]) - Number(b.name.match(/^\d+/)[0]));
const learningDays = [];
const learningItems = [];
for (const entry of learningFiles) {
  const day = Number(entry.name.match(/^\d+/)[0]);
  const raw = await readFile(path.join("temp", "学习日志", entry.name), "utf8");
  const title = raw.match(/^#\s+(.+)$/m)?.[1]?.trim() || `第 ${day} 天学习计划`;
  const primaryTopic = topicLookup.get(primaryTopicByDay[day]) || topicLookup.get("architecture-concepts");
  const sectionParts = raw.split(/^##\s+/m).slice(1);
  const sections = sectionParts.map((part, index) => {
    const [headingLine, ...bodyLines] = part.split(/\r?\n/);
    const content = bodyLines.join("\n").trim();
    const match = classifyKnowledge(`${headingLine} ${content.slice(0, 2600)}`, primaryTopic.chapterId);
    const topic = topicLookup.get(match?.topicId) || primaryTopic;
    const type = /自测|练习|模拟/.test(headingLine) ? "question" : /产出|论文|写作/.test(headingLine) ? "output" : /速记|清单/.test(headingLine) ? "recall" : "knowledge";
    if (content.length >= 18) learningItems.push({
      id: `learning-day-${day}-section-${index + 1}`,
      pageId: `learning-day-${day}`,
      chapterId: topic.chapterId,
      topicId: topic.id,
      learningLayer: day <= 25 ? "理解" : day <= 45 ? "应用" : "输出",
      type,
      title: headingLine.replace(/^第?[一二三四五六七八九十百\d]+[、.．]\s*/, "").trim().slice(0, 72),
      content,
      quality: "curated",
      sourceRank: 0,
      sources: [{ sourceKey: "learning_plan", sourceTitle: `60 天学习计划 · 第 ${day} 天`, page: day, pageId: `learning-day-${day}` }],
    });
    return { title: headingLine.trim(), type, topicId: topic.id, chapterId: topic.chapterId };
  });
  const selfTest = sections.filter((section) => section.type === "question").map((section) => section.title).slice(0, 3);
  const outputs = sections.filter((section) => section.type === "output").map((section) => section.title).slice(0, 3);
  learningDays.push({ day, title, phase: phaseForDay(day), chapterId: primaryTopic.chapterId, topicId: primaryTopic.id, selfTest, outputs, sectionCount: sections.length });
}
const items = pages.filter((page) => page.frameworkStatus === "organized").flatMap((page) => {
  const blocks = page.content.split(/\n{2,}/).map((text) => text.trim()).filter((text) => text.length >= 18);
  return blocks.map((content, index) => ({
    id: `${page.id}-item-${index + 1}`,
    pageId: page.id,
    chapterId: page.chapterId,
    topicId: page.topicId,
    learningLayer: page.learningLayer,
    type: inferItemType(content, page.category),
    title: cleanItemTitle(index === 0 ? page.title : content.split(/[。；\n]/)[0], page),
    content,
    quality: /(?:识别|乱码|[?？]{3,}|□{2,}|\b[A-Za-z]\s+[A-Za-z]\s+[A-Za-z]\b)/.test(content) ? "low-ocr" : "normal",
    sourceRank: sourceRank[page.sourceKey] || 99,
    sources: [{ sourceKey: page.sourceKey, sourceTitle: page.sourceTitle, page: page.page, pageId: page.id }],
  }));
});
items.push(...learningItems);
for (const [topicId, supplement] of Object.entries(teachingSupplements)) {
  const topic = topicLookup.get(topicId);
  if (!topic) continue;
  items.push({
    id: `teaching-supplement-${topicId}`,
    pageId: `teaching-supplement-${topicId}`,
    chapterId: topic.chapterId,
    topicId,
    learningLayer: "理解",
    type: "teaching",
    title: `${topic.name} · 标准教学卡`,
    content: `${supplement.definition}\n\n${supplement.mustRemember.map((item) => `- ${item}`).join("\n")}\n\n易错点：\n${supplement.traps.map((item) => `- ${item}`).join("\n")}\n\n示例：${supplement.example}`,
    quality: "curated",
    sourceRank: 0,
    sources: [{ sourceKey: "teaching_supplement", sourceTitle: "补充教学卡", page: 1, pageId: `teaching-supplement-${topicId}` }],
  });
}
const dedupedItems = [];
const itemIndex = new Map();
for (const item of items.sort((a, b) => a.sourceRank - b.sourceRank)) {
  const signature = `${item.topicId}:${item.content.replace(/\s+/g, "").slice(0, 90)}`;
  const existing = itemIndex.get(signature);
  if (existing) existing.sources.push(...item.sources);
  else { itemIndex.set(signature, item); dedupedItems.push(item); }
}
const chapterStats = knowledgeFramework.map((chapter) => {
  const chapterId = chapter.id;
  const chapterPages = pages.filter((page) => page.chapterId === chapterId);
  return {
    chapterId,
    name: chapter.name,
    pageCount: chapterPages.length,
    corePages: chapterPages.filter((page) => page.sourceKey === "core").length,
    recallPages: chapterPages.filter((page) => page.sourceKey === "recall").length,
    topics: [...chapter.topics, { id: `chapter-${chapterId}-review`, name: "章节导读与综合题", objective: "收纳跨主题概览和综合练习" }].map((topic, index) => ({
      id: topic.id,
      name: topic.name,
      objective: topic.objective,
      order: index + 1,
      pageCount: chapterPages.filter((page) => page.topicId === topic.id).length,
      sourceCount: new Set(chapterPages.filter((page) => page.topicId === topic.id).map((page) => page.sourceKey)).size,
    })),
  };
});

const memoryModeFor = (text) => {
  if (/(?:=|公式|四条件|三维结构|分类：|流程：|ACID|PV|EV|AC|RTO|RPO|MTBF|MTTR|SISD|SIMD|MISD|MIMD|\b\d{2,3}\b)/i.test(text)) return "remember";
  if (/(?:适合|用于|选择|判断|计算|设计|规划|验证|应当|必须|优先|通过)/.test(text)) return "apply";
  return "understand";
};
const modeMeta = {
  remember: { label: "需记忆", why: "名称、组成或公式需要在题目中直接调用；先理解含义，再准确复述。", practice: "遮住答案，完整写出关键词、组成或公式。" },
  understand: { label: "需理解", why: "这是机制、因果或概念边界；能用自己的话讲清即可，不要求逐字背诵。", practice: "用“因为……所以……”解释，并给出一个反例。" },
  apply: { label: "需会用", why: "这是场景判断或解题规则；重点是识别触发条件并正确选用。", practice: "自己构造一个题干，说明何时使用、何时不使用。" },
};
const examUseFor = (chapter) => chapter.priority === "核心"
  ? "选择题用于概念定位；案例题要能解释设计理由、质量影响与改进措施。"
  : chapter.priority === "记忆"
    ? "主要用于选择题的术语、边界与规则辨析，精确记忆范围以卡片标注为准。"
    : "先完成选择题的概念辨析，再把规则用于计算、判断或简单场景分析。";

const topicSummaries = Object.fromEntries(knowledgeFramework.flatMap((chapter) => chapter.topics.map((topic) => {
  const topicItems = dedupedItems.filter((item) => item.topicId === topic.id);
  const topicCards = knowledgeCards.filter((card) => classifyKnowledge(`${card.title} ${card.tag} ${card.definition} ${card.points.join(" ")}`, card.chapterId)?.topicId === topic.id);
  const supplement = teachingSupplements[topic.id];
  const teachingLead = topicItems.find((item) => item.sources.some((source) => source.sourceKey === "learning_plan") && item.type === "knowledge");
  return [topic.id, {
    chapterId: chapter.id,
    topicId: topic.id,
    definition: supplement?.definition || topicCards[0]?.definition || teachingLead?.content.split(/\n{2,}/)[0].replace(/[#*_`]/g, "").slice(0, 320) || topic.objective,
    mustRemember: supplement?.mustRemember || (topicCards.length
      ? [...new Set(topicCards.flatMap((card) => card.points))].slice(0, 6)
      : topicItems.filter((item) => ["记忆", "理解"].includes(item.learningLayer) && ["normal", "curated"].includes(item.quality)).slice(0, 5).map((item) => item.content.replace(/[#*_`]/g, "").slice(0, 180))),
    traps: supplement?.traps || (topicCards.length
      ? topicCards.map((card) => card.trap).filter(Boolean).slice(0, 5)
      : topicItems.filter((item) => item.type === "comparison" || /易错|注意|区别|不能|不是/.test(item.content)).slice(0, 4).map((item) => item.content.replace(/[#*_`]/g, "").slice(0, 180))),
    example: supplement?.example || "",
    itemCount: topicItems.length,
  }];
})));

const teachingUnits = Object.fromEntries(knowledgeFramework.flatMap((chapter) => chapter.topics.map((topic) => {
  const summary = topicSummaries[topic.id];
  const corePoints = summary.mustRemember.map((text, index) => {
    const mode = memoryModeFor(text);
    return { id: `${topic.id}-point-${index + 1}`, mode, label: modeMeta[mode].label, text, why: modeMeta[mode].why, practice: modeMeta[mode].practice };
  });
  return [topic.id, {
    chapterId: chapter.id,
    topicId: topic.id,
    title: topic.name,
    learningGoal: topic.objective,
    examUse: examUseFor(chapter),
    concept: summary.definition,
    corePoints,
    misconceptions: summary.traps,
    workedExample: summary.example,
    retrievalPrompts: [
      `不用原文，用一句话说明“${topic.name}”解决什么问题。`,
      `从“${topic.name}”中选出三条核心结论，并说明它们分别属于记忆、理解还是应用。`,
      `判断并纠正这个说法：${summary.traps[0]}`,
    ],
    studySequence: ["先用自己的话解释概念", "只精确记忆标为“需记忆”的事实或公式", "遮住答案完成自测，再用对应题目验证"],
    evidenceItemIds: dedupedItems.filter((item) => item.topicId === topic.id).map((item) => item.id),
  }];
})));

const payload = {
  schemaVersion: 4,
  generatedAt: new Date().toISOString(),
  manifest: {
    sourceCount: parsedSources.length + 2,
    pageCount: pages.length,
    characterCount: pages.reduce((total, page) => total + page.content.length, 0),
  },
  sources: [
    ...parsedSources.map(({ pages: ignored, ...source }) => source),
    { key: "learning_plan", title: "60 天学习计划", description: "个人学习日志、每日讲义、自测与输出任务", category: "plan", file: "学习日志" },
    { key: "teaching_supplement", title: "补充教学卡", description: "用于补齐原资料缺口的标准教学内容", category: "knowledge", file: "app/teaching-supplements.js" },
  ],
  framework: knowledgeFramework.map((chapter) => ({
    id: chapter.id,
    name: chapter.name,
    focus: chapter.focus,
    priority: chapter.priority,
    topics: [
      ...chapter.topics.map(({ keywords: ignored, ...topic }) => topic),
      { id: `chapter-${chapter.id}-review`, name: "章节导读与综合题", objective: "收纳跨主题概览和综合练习" },
    ],
  })),
  chapters: chapterStats,
  items: dedupedItems,
  learningPlan: { version: 1, startDate: "2026-08-05", examDate: "2026-10-04", totalDays: 60, days: learningDays },
  topicSummaries,
  teachingUnits,
  pages,
};

await mkdir(path.join("public", "data"), { recursive: true });
await writeFile(path.join("public", "data", "study-content.json"), JSON.stringify(payload), "utf8");
const summary = {
  schemaVersion: payload.schemaVersion,
  manifest: { ...payload.manifest, itemCount: payload.items.length },
  chapters: payload.chapters,
  learningPlan: payload.learningPlan,
  topicSummaries: payload.topicSummaries,
  teachingUnits: payload.teachingUnits,
};
await writeFile(path.join("public", "data", "study-summary.json"), JSON.stringify(summary), "utf8");
await mkdir(path.join("public", "data", "topics"), { recursive: true });
for (const topicId of new Set(payload.items.map((item) => item.topicId))) {
  await writeFile(path.join("public", "data", "topics", `${topicId}.json`), JSON.stringify(payload.items.filter((item) => item.topicId === topicId)), "utf8");
}
console.log(`Generated ${payload.manifest.pageCount} indexed pages from ${payload.manifest.sourceCount} sources.`);
