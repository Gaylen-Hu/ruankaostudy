import test from "node:test";
import assert from "node:assert/strict";
import { buildTodayTasks, dateForPlanDay, planDayNumber, reviewQuestionIds } from "../app/study-plan.js";
import { buildPracticeSet, summarizeProgressPayload } from "../public/practice/src/core.mjs";

test("personal plan uses the learner's start day and local date", () => {
  const profile = { startDate: "2026-09-17", startDay: 1 };
  assert.equal(planDayNumber(profile, 60, "2026-09-17"), 1);
  assert.equal(planDayNumber(profile, 60, "2026-09-19"), 3);
  assert.equal(planDayNumber({ ...profile, startDay: 20 }, 60, "2026-09-19"), 22);
  assert.equal(planDayNumber(profile, 60, "2027-01-01"), 60);
  assert.equal(dateForPlanDay(profile, 3).getDate(), 19);
});

test("daily question task counts distinct answers for its topic, not one attempt as completion", () => {
  const input = {
    planDay: { chapterId: 3, topicId: "topic-a", title: "主题 A" },
    profile: { dailyMinutes: 30 }, today: "2026-09-17",
    bank: { choices: Array.from({ length: 12 }, (_, index) => ({ id: `q${index}`, chapterId: 3, topicId: "topic-a" })) },
    attempts: [{ questionId: "q1", answeredAt: "2026-09-17T08:00:00" }, { questionId: "q1", answeredAt: "2026-09-17T09:00:00" }],
    contentState: [],
  };
  const quiz = buildTodayTasks(input).find((item) => item.id === "quiz");
  assert.equal(quiz.current, 1);
  assert.equal(quiz.total, 10);
  assert.equal(quiz.done, false);
  input.contentState = [{ kind: "topic-complete", topicId: "topic-a", updatedAt: "2026-09-17T10:00:00" }];
  assert.equal(buildTodayTasks(input).find((item) => item.id === "read").done, true);
});

test("a topic without unanswered questions does not create an impossible quiz task", () => {
  const tasks = buildTodayTasks({
    planDay: { chapterId: 3, topicId: "topic-a", title: "主题 A" },
    profile: { dailyMinutes: 30 }, today: "2026-09-17",
    bank: { choices: [{ id: "q1", chapterId: 3, topicId: "topic-a" }] },
    attempts: [{ questionId: "q1", answeredAt: "2026-09-16T08:00:00" }],
    contentState: [],
  });
  assert.equal(tasks.some((item) => item.id === "quiz"), false);
});

test("review days use a reachable chapter or exam pool and omit unavailable recall cards", () => {
  const bank = { choices: [{ id: "architecture", chapterId: 3, topicId: "architecture-concepts" }, { id: "security", chapterId: 9, topicId: "security-basics" }] };
  const base = { profile: { dailyMinutes: 30 }, today: "2026-09-17", bank, attempts: [], contentState: [] };
  const chapterTasks = buildTodayTasks({ ...base, planDay: { day: 24, chapterId: 3, topicId: "chapter-3-review", title: "章节复盘" } });
  assert.equal(chapterTasks.find((item) => item.id === "quiz").total, 1);
  assert.equal(chapterTasks.find((item) => item.id === "quiz").mode, "special");
  assert.equal(chapterTasks.some((item) => item.id === "recall"), false);
  const examTasks = buildTodayTasks({ ...base, planDay: { day: 56, chapterId: 3, topicId: "chapter-3-review", title: "真题模拟" } });
  assert.equal(examTasks.find((item) => item.id === "quiz").total, 2);
  assert.equal(examTasks.find((item) => item.id === "quiz").mode, "exam");
});

test("backup preview accepts full v2 and legacy v1 formats", () => {
  const attempt = { questionId: "q1", answeredAt: "2026-09-17T09:00:00Z", correct: false };
  const legacy = summarizeProgressPayload({ schemaVersion: 1, attempts: [attempt] });
  assert.equal(legacy.wrong, 1);
  const full = summarizeProgressPayload({ schemaVersion: 2, attempts: [attempt], bookmarks: [], meta: [], contentState: [{ kind: "essay-draft" }], learningEvents: [] });
  assert.equal(full.drafts, 1);
  assert.throws(() => summarizeProgressPayload({ schemaVersion: 2, attempts: [], bookmarks: [] }), /缺少学习记录/);
});

test("uncertain questions enter review even before their normal due date", () => {
  const question = { id: "q1", answer: "A", chapterId: 3, topicId: "topic-a", term: "2026", questionNo: 1 };
  const set = buildPracticeSet([question], [], { mode: "review", uncertainIds: ["q1"] });
  assert.deepEqual(set.map((item) => item.id), ["q1"]);
});

test("review count deduplicates wrong and uncertain questions", () => {
  const attempts = [{ questionId: "q1", correct: false, answeredAt: "2026-09-16T09:00:00Z" }];
  const flags = [{ kind: "uncertain-question", targetId: "q1" }, { kind: "uncertain-question", targetId: "q2" }];
  assert.deepEqual([...reviewQuestionIds(attempts, flags, new Date("2026-09-17T09:00:00Z"))].sort(), ["q1", "q2"]);
});
