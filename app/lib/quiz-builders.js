// 各种练习/考试的组题规则。每个函数接收 ctx = { choices, attempts, contentState, topicStats, bookmarks, weights }。
import {
  EXAM_MINUTES, dueQuestionIds, findTopic, latestByQuestion, paperQuestions, pickChapterQuestions,
  pickDiagnostic, pickMockPaper, pickSmartMix, pickTopicQuestions, shuffle,
} from "./learning-model.js";

const ids = (questions) => questions.map((q) => q.id);

export const quizBuilders = {
  smart: (ctx, count = 10) => {
    const picked = pickSmartMix({ ...ctx, count });
    return {
      kind: "practice", tag: "smart", title: "智能练习", subtitle: "到期复习 + 薄弱补强 + 高频新题",
      questionIds: picked.map((row) => row.question.id), reasons: Object.fromEntries(picked.map((row) => [row.question.id, row.reason])),
      empty: "题库还在加载，请稍后再试",
    };
  },
  review: (ctx, limit = 10) => {
    const available = new Set(ctx.choices.map((q) => q.id));
    const due = [...dueQuestionIds(ctx.attempts, ctx.contentState, new Date(), available)];
    const latest = latestByQuestion(ctx.attempts);
    // 错得越久越优先
    due.sort((a, b) => String(latest.get(a)?.answeredAt || "").localeCompare(String(latest.get(b)?.answeredAt || "")));
    return { kind: "practice", tag: "review", title: "到期复习", subtitle: "按遗忘曲线安排的复习题", questionIds: due.slice(0, limit), empty: "现在没有到期的复习题，很棒！" };
  },
  wrong: (ctx, topicId = null) => {
    const latest = latestByQuestion(ctx.attempts);
    const pool = ctx.choices.filter((q) => latest.get(q.id)?.correct === false && (!topicId || q.topicId === topicId));
    return { kind: "practice", tag: "wrong", title: topicId ? `错题重练 · ${findTopic(topicId)?.name || ""}` : "错题重练", subtitle: "把错过的题重新做对", questionIds: ids(shuffle(pool)).slice(0, 20), empty: "目前没有错题" };
  },
  uncertain: (ctx) => {
    const set = new Set(ctx.contentState.filter((item) => item.kind === "uncertain-question").map((item) => item.targetId));
    return { kind: "practice", tag: "review", title: "蒙对的题", subtitle: "答对但没把握的题，再确认一次", questionIds: ctx.choices.filter((q) => set.has(q.id)).map((q) => q.id).slice(0, 20), empty: "没有标记为“蒙对”的题" };
  },
  bookmarks: (ctx) => {
    const set = new Set(ctx.bookmarks.map((item) => item.questionId));
    return { kind: "practice", tag: "bookmark", title: "收藏题", subtitle: "你标记的重点题", questionIds: ctx.choices.filter((q) => set.has(q.id)).map((q) => q.id), empty: "还没有收藏题，做题时点“☆ 收藏”即可" };
  },
  fresh: (ctx, count = 10) => {
    const latest = latestByQuestion(ctx.attempts);
    return { kind: "practice", tag: "fresh", title: "新题挑战", subtitle: "只出你没做过的题", questionIds: ids(shuffle(ctx.choices.filter((q) => !latest.has(q.id)))).slice(0, count), empty: "题库已全部做过一遍，了不起！" };
  },
  topic: (ctx, topicId, count = 5) => {
    const topic = findTopic(topicId);
    return { kind: "practice", tag: "topic", topicId, title: `主题练习 · ${topic?.name || ""}`, subtitle: topic ? `${topic.chapterName} · 优先未做和做错的题` : "", questionIds: ids(pickTopicQuestions(ctx.choices, ctx.attempts, topicId, count, String(Date.now()))), empty: "这个主题暂时没有对应题目，可以先做本章综合题" };
  },
  chapter: (ctx, chapterId, chapterName, count = 10) => ({
    kind: "practice", tag: "chapter", title: `章节练习 · ${chapterName}`, subtitle: "优先未做和做错的题",
    questionIds: ids(pickChapterQuestions(ctx.choices, ctx.attempts, chapterId, count, String(Date.now()))), empty: "本章暂无题目",
  }),
  diagnostic: (ctx) => ({
    kind: "exam", tag: "diagnostic", title: "快速摸底测试", subtitle: "覆盖 13 章，约 10 分钟，交卷后生成薄弱点诊断",
    questionIds: ids(pickDiagnostic(ctx.choices, String(Date.now()))), timeLimitSec: 15 * 60,
  }),
  paper: (ctx, term) => ({
    kind: "exam", tag: "exam", title: `真题模考 · ${term}`, subtitle: `综合知识 · ${EXAM_MINUTES} 分钟 · 交卷后判分`,
    questionIds: ids(paperQuestions(ctx.choices, term)), timeLimitSec: EXAM_MINUTES * 60, term,
  }),
  mock: (ctx) => ({
    kind: "exam", tag: "exam", title: "智能组卷模考", subtitle: `按历年考频组 75 题 · ${EXAM_MINUTES} 分钟`,
    questionIds: ids(pickMockPaper(ctx.choices, ctx.weights, String(Date.now()))), timeLimitSec: EXAM_MINUTES * 60, term: "智能组卷",
  }),
  retry: (ctx, questionIds) => ({ kind: "practice", tag: "wrong", title: "错题再练", subtitle: "趁热打铁，马上再做一次", questionIds }),
};
