export function localDateKey(value = new Date()) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dayNumber(value) {
  const [year, month, day] = String(value).split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function planDayNumber(profile, totalDays, today = localDateKey()) {
  if (!profile?.startDate || !totalDays) return 1;
  const elapsed = Math.max(0, Math.floor((dayNumber(today) - dayNumber(profile.startDate)) / 86400000));
  return Math.min(totalDays, Math.max(1, Number(profile.startDay || 1) + elapsed));
}

export function dateForPlanDay(profile, day) {
  const date = new Date(`${profile.startDate}T00:00:00`);
  date.setDate(date.getDate() + day - Number(profile.startDay || 1));
  return date;
}

export function buildTodayTasks({ planDay, profile, attempts = [], contentState = [], bank = null, today = localDateKey() }) {
  if (!planDay) return [];
  const topicId = planDay.topicId;
  const chapterId = planDay.chapterId;
  const isReviewDay = String(topicId).endsWith("-review");
  const isFinalReview = isReviewDay && planDay.day >= 56;
  const relevant = (bank?.choices || []).filter((item) => isFinalReview || (isReviewDay ? item.chapterId === chapterId : item.topicId === topicId));
  const pool = relevant;
  const minutes = Number(profile?.dailyMinutes || 30);
  const poolIds = new Set(pool.map((item) => item.id));
  const answeredToday = new Set(attempts.filter((item) => poolIds.has(item.questionId) && localDateKey(item.answeredAt) === today).map((item) => item.questionId)).size;
  const answeredEver = new Set(attempts.filter((item) => poolIds.has(item.questionId)).map((item) => item.questionId));
  const available = pool.length - answeredEver.size + answeredToday;
  const questionGoal = Math.min(minutes <= 15 ? 3 : minutes >= 45 ? 20 : 10, available);
  const read = contentState.some((item) => item.kind === "topic-complete" && item.topicId === topicId && localDateKey(item.updatedAt) === today);
  const recall = contentState.some((item) => item.kind === "recall" && String(item.targetId).startsWith(`${topicId}:`) && localDateKey(item.reviewedAt || item.updatedAt) === today);
  const tasks = [
    { id: "read", title: "学习本日主题", detail: planDay.title, done: read, current: Number(read), total: 1, chapterId, topicId },
    { id: "quiz", title: isFinalReview && [56, 57].includes(planDay.day) ? "完成真题模拟" : isReviewDay ? "完成综合练习" : "完成主题练习", detail: pool.length ? `${answeredToday}/${questionGoal} 道` : "本主题暂无可作答题目", done: questionGoal > 0 && answeredToday >= questionGoal, current: Math.min(answeredToday, questionGoal), total: questionGoal, chapterId, topicId: isReviewDay ? null : topicId, mode: isFinalReview && [56, 57].includes(planDay.day) ? "exam" : isFinalReview ? "continue" : "special" },
    { id: "recall", title: "完成一次主动回忆", detail: "先回答，再查看参考答案", done: recall, current: Number(recall), total: 1, chapterId, topicId },
  ];
  return tasks.filter((item) => item.total > 0 && !(isReviewDay && item.id === "recall"));
}

export function reviewQuestionIds(attempts = [], contentState = [], now = new Date(), availableIds = null) {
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
