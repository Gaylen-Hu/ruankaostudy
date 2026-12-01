// 校验课程讲义：node scripts/validate-lessons.mjs [topicId ...]
import { readFile, readdir } from "node:fs/promises";
import { knowledgeFramework } from "../app/knowledge-framework.js";
import { EXTRA_TOPICS } from "../app/lib/course-catalog.js";

const dir = new URL("../public/data/lessons/", import.meta.url);
const topicIds = new Set([...knowledgeFramework.flatMap((c) => c.topics.map((t) => t.id)), ...EXTRA_TOPICS.map((t) => t.id)]);
const only = process.argv.slice(2);
const files = (await readdir(dir)).filter((f) => f.endsWith(".json")).filter((f) => !only.length || only.includes(f.replace(".json", "")));
const KEYS = ["A", "B", "C", "D"];
let failed = 0;

const isStr = (v, min = 1) => typeof v === "string" && v.trim().length >= min;
function checkMcq(q, where, errors) {
  if (!q || !isStr(q.question, 6)) errors.push(`${where}: question 缺失`);
  if (!q?.options || !KEYS.every((k) => isStr(q.options[k]))) errors.push(`${where}: options 需含 A-D`);
  if (!KEYS.includes(q?.answer)) errors.push(`${where}: answer 必须是 A-D`);
}

for (const file of files) {
  const errors = [];
  let lesson;
  try { lesson = JSON.parse(await readFile(new URL(file, dir), "utf8")); } catch (e) { console.log(`✗ ${file}: JSON 解析失败 ${e.message}`); failed++; continue; }
  const id = file.replace(".json", "");
  if (lesson.topicId !== id) errors.push("topicId 与文件名不一致");
  if (!topicIds.has(id)) errors.push("topicId 不在知识框架中");
  if (!isStr(lesson.title) || !isStr(lesson.hook, 20)) errors.push("title/hook 缺失或过短");
  if (!Number.isFinite(lesson.minutes) || lesson.minutes < 5 || lesson.minutes > 60) errors.push("minutes 应为 5-60");
  if (!Array.isArray(lesson.goals) || lesson.goals.length < 2) errors.push("goals 至少 2 条");
  if (!Array.isArray(lesson.sections) || lesson.sections.length < 3 || lesson.sections.length > 7) errors.push("sections 应为 3-7 节");
  let chars = 0;
  for (const [i, s] of (lesson.sections || []).entries()) {
    if (!isStr(s.id) || !isStr(s.title) || !isStr(s.body, 120)) errors.push(`sections[${i}] id/title/body(≥120字) 缺失`);
    chars += String(s.body || "").length;
    if (!Array.isArray(s.keyPoints) || s.keyPoints.length < 1) errors.push(`sections[${i}].keyPoints 缺失`);
    checkMcq(s.check, `sections[${i}].check`, errors);
    if (!isStr(s.check?.explain, 10)) errors.push(`sections[${i}].check.explain 过短`);
  }
  if (chars < 1200) errors.push(`正文总字数 ${chars} < 1200，过于单薄`);
  if (!Array.isArray(lesson.examTips) || lesson.examTips.length < 3 || !lesson.examTips.every((t) => isStr(t.signal) && isStr(t.think))) errors.push("examTips 至少 3 条且含 signal/think");
  if (lesson.workedExample) { checkMcq(lesson.workedExample, "workedExample", errors); if (!Array.isArray(lesson.workedExample.steps) || lesson.workedExample.steps.length < 2) errors.push("workedExample.steps 至少 2 步"); }
  else errors.push("workedExample 缺失");
  if (!Array.isArray(lesson.summary) || lesson.summary.length < 3) errors.push("summary 至少 3 条");
  for (const [i, c] of (lesson.comparisons || []).entries()) if (!Array.isArray(c.columns) || !Array.isArray(c.rows) || c.rows.some((r) => r.length !== c.columns.length)) errors.push(`comparisons[${i}] 行列数不一致`);
  for (const p of lesson.prerequisites || []) if (!topicIds.has(p)) errors.push(`prerequisites 中 ${p} 不存在`);
  if (errors.length) { failed++; console.log(`✗ ${file}\n  - ${errors.join("\n  - ")}`); }
  else console.log(`✓ ${file}  ${lesson.sections.length} 节 · ${chars} 字 · ${lesson.minutes} 分钟`);
}
console.log(`\n${files.length - failed}/${files.length} 通过`);
process.exit(failed ? 1 : 0);
