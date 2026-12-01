import { readFile } from "node:fs/promises";
import { knowledgeFramework } from "../app/knowledge-framework.js";
import { teachingSupplements } from "../app/teaching-supplements.js";

const study = JSON.parse(await readFile(new URL("../public/data/study-content.json", import.meta.url), "utf8"));
const bank = JSON.parse(await readFile(new URL("../public/practice/data/bank.json", import.meta.url), "utf8"));
const summary = JSON.parse(await readFile(new URL("../public/data/study-summary.json", import.meta.url), "utf8"));
const bankIndex = JSON.parse(await readFile(new URL("../public/practice/data/bank-index.json", import.meta.url), "utf8"));
const failures = [];
const assert = (condition, message) => { if (!condition) failures.push(message); };
const chapterIds = new Set(knowledgeFramework.map((chapter) => chapter.id));
const topicIds = new Set(knowledgeFramework.flatMap((chapter) => [...chapter.topics.map((topic) => topic.id), `chapter-${chapter.id}-review`]));
const meaningless = /^(解析|例如|例|答案|参考答案|说明|知识点|问题)[：:]?$/;

assert(study.schemaVersion === 4, "study-content schemaVersion 应为 4");
assert(summary.manifest.itemCount === study.items.length, "首页摘要资料总数必须一致");
assert(bankIndex.choices.length === bank.choices.length, "题库索引数量必须一致");
for (const topicId of new Set(study.items.map((item) => item.topicId))) {
  const shard = JSON.parse(await readFile(new URL(`../public/data/topics/${topicId}.json`, import.meta.url), "utf8"));
  assert(shard.length === study.items.filter((item) => item.topicId === topicId).length, `${topicId} 资料分片数量必须一致`);
}
assert(study.pages.filter((page) => page.frameworkStatus === "organized").length >= 753, "有效资料页数不能少于原有 753 页");
assert(study.pages.filter((page) => page.frameworkStatus === "reference").length >= 2, "至少应保留原有 2 页参考索引");
assert(study.sources.filter((source) => source.key.startsWith("batch0919_")).length === 23, "0919 批次应接入 23 份去重资料");
assert(study.items.length > 0, "语义条目不能为空");
assert(!study.items.some((item) => meaningless.test(item.title)), "语义条目不能使用无意义标题");
assert(study.items.every((item) => chapterIds.has(item.chapterId) && topicIds.has(item.topicId)), "所有语义条目必须映射到合法章节与主题");
assert(Object.keys(study.topicSummaries || {}).length === 52, "应生成 52 个主题摘要");
assert(Object.keys(study.teachingUnits || {}).length === 52, "应生成 52 个结构化教学单元");
assert([...topicIds].filter((id) => !id.includes("-review")).every((id) => teachingSupplements[id]), "52 个主题必须全部提供人工整理教学卡");
assert(study.learningPlan?.days?.length === 60, "应完整导入 60 天学习计划");
assert(study.learningPlan?.days?.every((day, index) => day.day === index + 1 && chapterIds.has(day.chapterId) && topicIds.has(day.topicId)), "每日计划必须连续并映射到合法知识主题");
assert(study.items.some((item) => item.sources?.some((source) => source.sourceKey === "learning_plan")), "学习日志讲义必须进入语义内容层");
assert(Object.values(study.topicSummaries || {}).every((summary) => summary.definition && summary.mustRemember?.length && summary.traps?.length && summary.itemCount > 0), "52 个主题必须全部具备定义、必背点、易错点和资料内容");
const teachingSummaries = Object.values(study.topicSummaries || {});
assert(teachingSummaries.every((summary) => summary.mustRemember.length >= 3 && summary.mustRemember.length <= 6), "每个主题必须有 3–6 条可背诵结论");
assert(teachingSummaries.every((summary) => summary.mustRemember.every((text) => text.length <= 90 && !/(?:资料：|\.md|\|\s*---|《[^》]+》第|\|\s*对比项)/.test(text))), "必背点不能包含资料路径、Markdown 表格残片或超长段落");
assert(teachingSummaries.every((summary) => summary.traps.length >= 2 && summary.traps.every((text) => text.length <= 100)), "每个主题必须有至少 2 条简洁易错点");
const teachingUnits = Object.values(study.teachingUnits || {});
assert(teachingUnits.every((unit) => unit.learningGoal && unit.examUse && unit.concept && unit.workedExample), "教学单元必须包含目标、考试用途、概念和示例");
assert(teachingUnits.every((unit) => unit.corePoints.length >= 3 && unit.corePoints.every((point) => ["remember", "understand", "apply"].includes(point.mode) && point.text && point.why && point.practice)), "核心知识必须标注记忆层级、理由和练习方式");
assert(teachingUnits.every((unit) => unit.retrievalPrompts.length >= 3 && unit.studySequence.length === 3), "教学单元必须包含主动回忆题和三步学习顺序");

for (const [type, rows] of [["选择题", bank.choices], ["案例", bank.cases], ["论文", bank.essays]]) {
  assert(rows.every((item) => chapterIds.has(item.chapterId) && topicIds.has(item.topicId)), `${type}必须全部映射章节与主题`);
}
assert(bank.choices.length === 1848, "可作答选择题应为 1848 道（含 2026 年上半年真题 70 道）");
assert(bank.choices.filter((item) => item.term === "2026年上半年" && item.sourceType === "real").length === 70, "2026 年上半年真题应完整导入第 1—70 题");
assert(bank.excludedChoices.length === 44, "应保留 44 道缺图排除题");

if (failures.length) {
  console.error(failures.map((message) => `- ${message}`).join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Validated: ${study.pages.filter((page) => page.frameworkStatus === "organized").length} organized pages, ${study.items.length} semantic items, 52 topics, ${bank.choices.length} active choices.`);
}
