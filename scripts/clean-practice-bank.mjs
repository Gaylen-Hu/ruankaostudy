import { readFile, writeFile } from "node:fs/promises";
import { classifyKnowledge, knowledgeFramework } from "../app/knowledge-framework.js";

const bankPath = new URL("../public/practice/data/bank.json", import.meta.url);
const reportPath = new URL("../public/practice/data/quality-report.json", import.meta.url);
const may2026Path = new URL("../public/practice/data/2026-may-real-choices.json", import.meta.url);

const repairedStems = new Map([
  ["mock-2026年5月-模拟卷4-030", "某大型企业 ERP 系统采用表示层、业务逻辑层、数据访问层三层分离的架构。这种架构最主要的优点是（）。"],
  ["real-2009年下半年-001", "计算机系统中，硬件层之上的软件通常自下而上划分为三个层次。①、②、③分别表示（1）。"],
  ["real-2012年下半年-064", "在 PKI 系统中，负责生成和签署数字证书的是（64），负责验证用户身份的是（65）。"],
  ["real-2012年下半年-065", "在 PKI 系统中，负责生成和签署数字证书的是（64），负责验证用户身份的是（65）。"],
  ["real-2015年下半年-028", "需求变更管理需要依次完成问题处理与变更定义、影响与成本评估、实施变更。与这三个阶段对应的规范术语是（28）。"],
  ["real-2015年下半年-029", "自动化工具能够帮助需求变更控制过程更有效地运作，（29）是这类工具应具有的特性之一。"],
  ["real-2015年下半年-037", "在遗留系统评价框架中，处于“高技术水平、低业务价值”区的遗留系统适合采用的演化策略为（37）。"],
  ["real-2016年下半年-005", "某计算机系统的输入/输出采用双缓冲方式。磁盘块与缓冲区大小相同，每个盘块读入缓冲区的时间 T 为 10μs，缓冲区送用户区的时间 M 为 6μs，系统处理每个磁盘块数据的时间 C 为 2μs。将大小为 10 个磁盘块的文件逐块读入并处理，采用双缓冲需要（5）μs，比单缓冲节约（6）μs。"],
  ["real-2016年下半年-006", "某计算机系统的输入/输出采用双缓冲方式。磁盘块与缓冲区大小相同，每个盘块读入缓冲区的时间 T 为 10μs，缓冲区送用户区的时间 M 为 6μs，系统处理每个磁盘块数据的时间 C 为 2μs。将大小为 10 个磁盘块的文件逐块读入并处理，采用双缓冲需要（5）μs，比单缓冲节约（6）μs。"],
  ["real-2017年下半年-025", "一个规范的需求变更管理过程，需要依次完成问题分析与变更描述、变更分析与成本计算、变更实现。这三个阶段对应的内容分别是（25）。"],
  ["real-2022年下半年-001", "云计算服务体系结构的三个层次①、②、③按自上而下排列，并分别对应 SaaS、PaaS、IaaS。①、②、③应为（）。"],
]);

const missingVisualPattern = /(如下图|下图|如图所示|图中[①②③④⑤⑥⑦⑧]|上图|图所示|见下图|含图片|图片[^。]{0,12}(?:省略|缺失|未提供)|图\s*如下|类图如\s*下所示)/i;
const hasEmbeddedTable = (stem = "") => /(?:^|\n)\s*\|[^\n]+\|/.test(stem);
const needsMissingVisual = (question) => missingVisualPattern.test(question.stem || "") && !hasEmbeddedTable(question.stem);

const raw = JSON.parse(await readFile(bankPath, "utf8"));
const may2026 = JSON.parse(await readFile(may2026Path, "utf8"));
if (may2026.extractedRealQuestionCount !== 70 || may2026.questions?.length !== 70) {
  throw new Error("2026 年 5 月真题 JSON 应包含第 1—70 题");
}
const moduleChapter = {
  architecture: 3, software_engineering: 2, computer_foundation: 7, database: 9,
  network: 10, security: 4, project_management: 6, legal_ip: 12,
  new_technology: 13, embedded: 8,
};
const attachFramework = (question) => {
  const preferred = moduleChapter[question.module] || null;
  const text = [question.knowledge, question.title, question.stem, question.prompt, question.description, question.writingPoints]
    .filter(Boolean).join(" ").slice(0, 12000);
  const match = classifyKnowledge(text, preferred) || classifyKnowledge(text);
  const fallbackChapter = preferred || 13;
  return {
    ...question,
    chapterId: match?.chapterId || fallbackChapter,
    topicId: match?.topicId || `chapter-${fallbackChapter}-review`,
    classificationConfidence: match ? "matched" : "fallback",
  };
};
const previousExcluded = (raw.excludedChoices || []).map(({ qualityIssue: _qualityIssue, ...question }) => question);
const allChoices = [...raw.choices, ...previousExcluded, ...may2026.questions];
const uniqueChoices = [...new Map(allChoices.map((question) => [question.id, question])).values()];

for (const question of uniqueChoices) {
  if (repairedStems.has(question.id)) question.stem = repairedStems.get(question.id);
}

const excludedChoices = uniqueChoices
  .filter(needsMissingVisual)
  .map((question) => ({ ...question, qualityIssue: "missing_visual" }));
const excludedIds = new Set(excludedChoices.map((question) => question.id));
raw.choices = uniqueChoices.filter((question) => !excludedIds.has(question.id)).map(attachFramework);
raw.excludedChoices = excludedChoices;
raw.cases = (raw.cases || []).map(attachFramework);
raw.essays = (raw.essays || []).map(attachFramework);

const countBy = (questions, key) => Object.fromEntries(
  [...new Set(questions.map((question) => question[key]))]
    .filter(Boolean)
    .map((value) => [value, questions.filter((question) => question[key] === value).length]),
);
const realChoices = raw.choices.filter((question) => question.sourceType === "real");
const mockChoices = raw.choices.filter((question) => question.sourceType === "mock");
raw.manifest.counts.choice = raw.choices.length;
raw.manifest.counts.choice_real = realChoices.length;
raw.manifest.counts.choice_mock = mockChoices.length;
raw.manifest.choice_real_by_term = countBy(realChoices, "term");
raw.manifest.module_counts = countBy(raw.choices, "module");
raw.manifest.scope.real_terms = [...new Set([...raw.manifest.scope.real_terms, may2026.term])];
raw.manifest.supplemental_sources = [
  ...(raw.manifest.supplemental_sources || []).filter((item) => item.name !== may2026.sourceFile),
  {
    name: may2026.sourceFile,
    scope: "2026 年上半年系统架构设计师综合知识第 1—70 题",
    choices: may2026.questions.length,
    note: may2026.note,
  },
];
raw.manifest.quality = {
  cleanedAt: raw.manifest.quality?.cleanedAt || new Date().toISOString(),
  originalChoiceCount: uniqueChoices.length,
  activeChoiceCount: raw.choices.length,
  excludedMissingVisual: excludedChoices.length,
  repairedVisualReferences: [...repairedStems.keys()].filter((id) => uniqueChoices.some((question) => question.id === id)).length,
};

const caseQuestion = raw.cases
  .find((item) => item.id === "case-real-2025年上半年-1")
  ?.subQuestions.find((item) => item.question_label === "问题2");
if (caseQuestion) {
  caseQuestion.prompt = "解释器风格由被解释的程序、程序执行的当前状态、解释器引擎和解释器引擎的内部状态组成。请说明这四个组成部分的职责，并分析该平台为什么适合采用解释器风格。";
}

const report = {
  generatedAt: raw.manifest.quality.cleanedAt,
  ...raw.manifest.quality,
  repairedQuestionIds: [...repairedStems.keys()].filter((id) => uniqueChoices.some((question) => question.id === id)),
  excludedQuestions: excludedChoices.map(({ id, term, questionNo, module, sourceFile }) => ({ id, term, questionNo, module, sourceFile, reason: "缺少作答所需的配图" })),
};

await writeFile(bankPath, JSON.stringify(raw), "utf8");
await writeFile(new URL("../public/practice/data/bank-index.json", import.meta.url), JSON.stringify({
  counts: raw.manifest.counts,
  choices: raw.choices.map(({ id, chapterId, topicId }) => ({ id, chapterId, topicId })),
  cases: raw.cases.map(({ id, chapterId, topicId }) => ({ id, chapterId, topicId })),
  essays: raw.essays.map(({ id, chapterId, topicId }) => ({ id, chapterId, topicId })),
}), "utf8");
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(`Practice bank cleaned: ${raw.choices.length} active, ${excludedChoices.length} missing-visual questions excluded, ${report.repairedQuestionIds.length} repaired.`);
