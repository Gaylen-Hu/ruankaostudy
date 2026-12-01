import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDailyMission, computeChapterStats, computeTopicStats, dueQuestionIds, examWeights, findBlindSpots,
  pickDiagnostic, pickMockPaper, predictScore, rankWeakTopics, streakInfo, xpInfo, EXAM_TOTAL,
} from "../app/lib/learning-model.js";

const q = (id, topicId, chapterId, sourceType = "real") => ({ id, topicId, chapterId, sourceType, analysis: "这是一条足够长的解析内容。" });
const choices = [
  ...Array.from({ length: 10 }, (_, i) => q(`a${i}`, "architecture-evaluation", 3)),
  ...Array.from({ length: 10 }, (_, i) => q(`b${i}`, "cryptography", 4)),
  ...Array.from({ length: 6 }, (_, i) => q(`c${i}`, "copyright", 12)),
];
const at = (day, hour = 9) => `${day}T0${hour}:00:00`;
const attempt = (questionId, correct, day = "2026-11-20") => ({ questionId, correct, answeredAt: at(day), topicId: choices.find((c) => c.id === questionId).topicId });

test("topic status reflects accuracy only after enough answers", () => {
  const attempts = [attempt("a0", false), attempt("a1", false), attempt("a2", true), attempt("b0", true), attempt("b1", true), attempt("b2", true), attempt("b3", true), attempt("b4", true), attempt("c0", true)];
  const stats = computeTopicStats({ choices, attempts, contentState: [] });
  assert.equal(stats.get("architecture-evaluation").status, "weak");
  assert.equal(stats.get("cryptography").status, "mastered");
  assert.equal(stats.get("copyright").status, "learning");
  assert.equal(stats.get("system-methods").status, "new");
  const weak = rankWeakTopics(stats);
  assert.deepEqual(weak.map((row) => row.topicId), ["architecture-evaluation"]);
  assert.ok(!findBlindSpots(stats).some((row) => row.topicId === "copyright"));
});

test("exam weights sum to 75 and prediction stays within bounds", () => {
  const weights = examWeights(choices);
  const total = [...weights.values()].reduce((sum, value) => sum + value, 0);
  assert.ok(Math.abs(total - EXAM_TOTAL) < 1e-6);
  const stats = computeTopicStats({ choices, attempts: choices.map((c) => attempt(c.id, true)), contentState: [] });
  const prediction = predictScore(computeChapterStats(stats, weights));
  assert.ok(prediction.score > 60 && prediction.score <= 75);
  assert.equal(prediction.reliable, false);
});

test("streak counts consecutive days and tolerates not-yet-studied today", () => {
  const days = new Map([["2026-11-24", 3], ["2026-11-25", 1], ["2026-11-26", 5]]);
  assert.deepEqual(streakInfo(days, "2026-11-27"), { current: 3, best: 3, activeToday: false, totalDays: 3 });
  days.set("2026-11-27", 1);
  assert.equal(streakInfo(days, "2026-11-27").current, 4);
});

test("xp rewards effort and levels up", () => {
  const info = xpInfo({ attempts: Array.from({ length: 40 }, (_, i) => ({ correct: i % 2 === 0 })), contentState: [] });
  assert.equal(info.xp, 20 * 10 + 20 * 4);
  assert.equal(info.level, 1);
  assert.ok(info.progress > 0.9);
});

test("wrong answers are due immediately; correct ones later", () => {
  const now = new Date("2026-11-20T12:00:00");
  const due = dueQuestionIds([attempt("a0", false), attempt("a1", true)], [], now);
  assert.ok(due.has("a0"));
  assert.ok(!due.has("a1"));
});

test("daily mission counts review progress and picks an unstudied plan topic", () => {
  const now = new Date("2026-11-27T10:00:00");
  const attempts = [{ ...attempt("a0", false, "2026-11-26") }, { ...attempt("a1", false, "2026-11-26") }];
  const stats = computeTopicStats({ choices, attempts, contentState: [] });
  const mission = buildDailyMission({ profile: { dailyMinutes: 30 }, planTopicIds: ["architecture-evaluation", "cryptography"], attempts, contentState: [{ kind: "topic-complete", topicId: "architecture-evaluation", updatedAt: "2026-11-20T10:00:00" }], topicStats: stats, availableIds: new Set(choices.map((c) => c.id)), now });
  const review = mission.tasks.find((task) => task.id === "review");
  assert.equal(review.total, 2);
  assert.equal(review.done, false);
  assert.equal(mission.tasks.find((task) => task.id === "learn").topicId, "cryptography");
});

test("diagnostic covers chapters and mock paper has 75 unique questions when possible", () => {
  const diag = pickDiagnostic(choices, "seed");
  assert.deepEqual([...new Set(diag.map((item) => item.chapterId))].sort((a, b) => a - b), [3, 4, 12]);
  const big = Array.from({ length: 300 }, (_, i) => q(`x${i}`, "architecture-evaluation", (i % 13) + 1));
  const paper = pickMockPaper(big, examWeights(big), "seed");
  assert.equal(paper.length, 75);
  assert.equal(new Set(paper.map((item) => item.id)).size, 75);
});
