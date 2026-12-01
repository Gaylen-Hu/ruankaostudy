import assert from "node:assert/strict";
import test from "node:test";
import { isAiConfigured, parseSseChunk, resolveChatEndpoint } from "../app/lib/ai-client.js";
import { buildCaseReviewPrompt, buildEssayReviewPrompt, buildQuestionTutorPrompt, buildStudyDiagnosisPrompt } from "../app/lib/ai-prompts.js";

test("resolveChatEndpoint normalizes OpenAI-compatible URLs", () => {
  assert.equal(resolveChatEndpoint("https://api.deepseek.com/v1"), "https://api.deepseek.com/v1/chat/completions");
  assert.equal(resolveChatEndpoint("https://api.deepseek.com/v1/"), "https://api.deepseek.com/v1/chat/completions");
  assert.equal(resolveChatEndpoint("https://proxy.example.com/v1/chat/completions"), "https://proxy.example.com/v1/chat/completions");
  assert.throws(() => resolveChatEndpoint("api.deepseek.com/v1"), /http/);
});

test("isAiConfigured requires API key for remote endpoints but allows localhost", () => {
  assert.equal(isAiConfigured({ baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat", apiKey: "" }), false);
  assert.equal(isAiConfigured({ baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat", apiKey: "sk-123" }), true);
  assert.equal(isAiConfigured({ baseUrl: "http://localhost:11434/v1", model: "qwen2.5:14b", apiKey: "" }), true);
});

test("parseSseChunk parses content, reasoning_content, DONE and preserves partial buffer", () => {
  const chunk = [
    'data: {"choices":[{"delta":{"reasoning_content":"先分析"}}]}',
    'data: {"choices":[{"delta":{"content":"答案选 B"}}]}',
    "data: [DONE]",
    'data: {"choices":[{"delta":{"content":"半截',
  ].join("\n");
  const { events, rest } = parseSseChunk(chunk);
  assert.equal(events.length, 3);
  assert.equal(events[0].reasoning, "先分析");
  assert.equal(events[1].content, "答案选 B");
  assert.equal(events[2].done, true);
  assert.ok(rest.startsWith("data:"));
});

test("4 exam prompt builders construct expected context and modes", () => {
  const essayDraft = buildEssayReviewPrompt({
    title: "论微服务架构设计",
    topic: { title: "论微服务架构设计", brief: "结合项目阐述服务拆分与治理", principles: ["领域驱动设计", "熔断降级"] },
    project: "某政务云平台",
    system: "日活 50 万，负责架构设计",
    body: "这是一段超过四十个字的论文正文内容，用于验证模拟阅卷模式下的提示词是否正确拼装了评分标准与修改建议。",
  });
  assert.equal(essayDraft.messages.length, 2);
  assert.match(essayDraft.messages[1].content, /模拟打分与过线判断/);

  const essayEmpty = buildEssayReviewPrompt({ title: "论微服务架构设计", body: "" });
  assert.match(essayEmpty.messages[1].content, /定制化写作提纲/);

  const caseWithAns = buildCaseReviewPrompt({
    caseItem: { term: "2024下", title: "案例一", description: "某电商高并发架构改造" },
    subQuestion: { question_label: "问题 1", prompt: "分析缓存穿透方案", reference_answer: "布隆过滤器与缓存空值" },
    userAnswer: "使用布隆过滤器拦截不存在的 key",
  });
  assert.match(caseWithAns.title, /批改/);
  assert.match(caseWithAns.messages[1].content, /得分点核对/);

  const caseEmpty = buildCaseReviewPrompt({
    caseItem: { term: "2024下", title: "案例一", description: "某电商高并发架构改造" },
    subQuestion: { question_label: "问题 1", prompt: "分析缓存穿透方案" },
    userAnswer: "",
  });
  assert.match(caseEmpty.title, /分步引导/);

  const wrongQ = buildQuestionTutorPrompt({
    question: { stem: "ATAM 评估中，哪个概念描述冲突的质量属性？", options: { A: "敏感点", B: "权衡点", C: "风险点", D: "非风险点" }, answer: "B" },
    chosenAnswer: "A",
    topic: { chapterName: "系统架构评估", name: "ATAM" },
    errorReason: "概念混淆",
  });
  assert.match(wrongQ.title, /错题精讲/);
  assert.match(wrongQ.messages[1].content, /为什么选 A 是坑/);

  const diag = buildStudyDiagnosisPrompt({
    prediction: { reliable: true, score: 41, low: 37, high: 45, answered: 120, gap: -4 },
    chapterStats: [{ name: "系统架构评估", expected: 8, answered: 10, total: 30, correct: 5, accuracy: 0.5 }],
    weakTopics: [{ name: "ATAM", chapterName: "系统架构评估", correct: 2, answered: 5, accuracy: 0.4 }],
    blindSpots: [{ name: "鸿蒙内核", chapterName: "嵌入式", real: 5 }],
    reasons: { rows: [{ label: "概念混淆", count: 6 }] },
    streak: { current: 5, totalDays: 12 },
    profile: { targetDate: "2027-05-24", dailyMinutes: 45 },
    currentPlanDay: 14,
  });
  assert.match(diag.messages[1].content, /41 \/ 75 分/);
  assert.match(diag.messages[1].content, /未来 7 天可执行计划表/);
});
