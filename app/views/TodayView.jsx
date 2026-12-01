import { PASS_LINE, EXAM_TOTAL, daysBetween, encouragement, examPhase, localDay } from "../lib/learning-model.js";
import { Bar, FreqDots, Ring, accuracyTone, pct } from "../components/ui.jsx";

const greeting = () => { const h = new Date().getHours(); return h < 6 ? "夜深了" : h < 11 ? "早上好" : h < 14 ? "中午好" : h < 18 ? "下午好" : "晚上好"; };

export default function TodayView({ app }) {
  const { profile, mission, streak, prediction, weakTopics, blindSpots, savedQuiz, days, contentState, attempts } = app;
  const daysLeft = profile.targetDate ? daysBetween(localDay(), profile.targetDate) : null;
  const phase = examPhase(daysLeft);
  const nextTask = mission.tasks.find((task) => !task.done);
  const diagnosed = contentState.some((item) => item.kind === "diagnostic-result");
  const doTask = (task) => {
    const remaining = Math.max(3, task.total - task.current);
    if (task.kind === "review") app.launch("review", remaining);
    else if (task.kind === "learn" || task.locked) app.openTopic(task.topicId);
    else app.launch("topic", task.topicId, remaining);
  };
  const taskDone = mission.tasks.filter((task) => task.kind !== "learn").reduce((sum, task) => sum + Math.min(task.current, task.total), 0);
  const goalRatio = mission.goalQuestions ? Math.min(1, taskDone / mission.goalQuestions) : (mission.completed ? 1 : 0);
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const key = localDay(d); return { key, label: "日一二三四五六"[d.getDay()], value: days.get(key) || 0, today: i === 6 }; });
  const maxWeek = Math.max(10, ...week.map((d) => d.value));

  return <div className="page today-page">
    <section className="today-hero">
      <div className="hero-main">
        <p className="eyebrow">{greeting()} · {new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" })}</p>
        <h1>{mission.completed ? "今日任务完成 🎉" : attempts.length === 0 ? "开始你的第一次学习" : nextTask ? "今天也向及格线靠近一步" : "选一组练习开始吧"}</h1>
        <p className="page-lead">{encouragement({ streak, mission, weakCount: weakTopics.length })}</p>
        <div className="hero-actions">
          {savedQuiz && !savedQuiz.result
            ? <button className="btn btn-primary btn-lg" type="button" onClick={app.resumeQuiz}>继续「{savedQuiz.title}」· 第 {Math.min(savedQuiz.index + 1, savedQuiz.questionIds.length)}/{savedQuiz.questionIds.length} 题 →</button>
            : nextTask
              ? <button className="btn btn-primary btn-lg" type="button" onClick={() => doTask(nextTask)}>{nextTask.icon} {nextTask.title} →</button>
              : <button className="btn btn-primary btn-lg" type="button" onClick={() => app.launch("smart", 10)}>⚡ 再来一组智能练习 →</button>}
          {savedQuiz && !savedQuiz.result && <button className="btn btn-ghost" type="button" onClick={app.discardQuiz}>放弃这组</button>}
          {!diagnosed && attempts.length < 30 && savedQuiz?.tag !== "diagnostic" && <button className="btn btn-soft" type="button" onClick={() => app.launch("diagnostic")}>🩺 10 分钟摸底测试</button>}
        </div>
      </div>
      <aside className="countdown-card">
        {daysLeft !== null && daysLeft >= 0 ? <><span>距离考试</span><strong>{daysLeft}<small>天</small></strong></> : <><span>考试日期</span><strong className="small">未设置</strong></>}
        <em>{phase.name}</em>
        <p>{phase.tip}</p>
        <button type="button" className="link-btn" onClick={() => app.navigate({ view: "review", tab: "settings" })}>调整计划 ›</button>
      </aside>
    </section>

    <section className="stat-strip">
      <div className="stat-tile streak"><span>🔥</span><div><strong>{streak.current} 天</strong><small>{streak.activeToday ? "今日已打卡" : streak.current ? "今天学一题保持连胜" : "连续学习"}</small></div></div>
      <div className="stat-tile"><span>✅</span><div><strong>{mission.answeredToday} 题</strong><small>今日已做 · 答对 {mission.correctToday}</small></div></div>
      <div className="stat-tile"><span>⭐</span><div><strong>Lv.{app.xp.level} {app.xp.name}</strong><small>{app.xp.xp} 经验值</small></div></div>
      <div className="stat-tile"><span>🔁</span><div><strong>{app.dueCount} 题</strong><small>等待复习</small></div></div>
    </section>

    <div className="today-grid">
      <section className="card mission-card">
        <header className="card-head">
          <div><p className="eyebrow">TODAY'S MISSION</p><h2>今日任务</h2><small>约 {mission.minutes} 分钟 · 按你的 {profile.dailyMinutes} 分钟预算安排</small></div>
          <Ring value={goalRatio} size={84} stroke={8} label={mission.goalQuestions ? `${taskDone}/${mission.goalQuestions}` : "—"} sub="任务题量" tone={mission.completed ? "good" : "primary"} />
        </header>
        <ol className="mission-list">{mission.tasks.map((task, index) => <li key={task.id} className={task.done ? "done" : task === nextTask ? "next" : ""}>
          <span className="mission-check">{task.done ? "✓" : index + 1}</span>
          <button type="button" onClick={() => doTask(task)}>
            <span className="mission-copy"><strong>{task.icon} {task.title}</strong><small>{task.detail}</small></span>
            <span className="mission-meta">{task.kind === "learn" ? (task.done ? "已学完" : `约 ${task.minutes} 分钟`) : `${task.current}/${task.total} 题`}<Bar value={task.total ? task.current / task.total : 0} tone={task.done ? "good" : "primary"} /></span>
          </button>
        </li>)}</ol>
        {mission.completed && <div className="mission-done"><strong>🎉 太棒了，今日任务全部完成！</strong><span>想多学一点？</span><button className="btn btn-soft" type="button" onClick={() => app.launch("smart", 10)}>智能练习 10 题</button><button className="btn btn-soft" type="button" onClick={() => app.navigate({ view: "exam" })}>来一套模考</button></div>}
      </section>

      <div className="today-side">
        <section className="card predict-card">
          <header className="card-head"><div><p className="eyebrow">SCORE FORECAST</p><h2>综合知识预估分</h2></div></header>
          {prediction.reliable ? <>
            <div className="predict-number"><strong className={prediction.score >= PASS_LINE ? "good" : "warn"}>{prediction.score}</strong><span>/ {EXAM_TOTAL}</span><small>可能区间 {prediction.low}–{prediction.high}</small></div>
            <div className="score-track"><i style={{ width: `${prediction.score / EXAM_TOTAL * 100}%` }} className={prediction.score >= PASS_LINE ? "good" : "warn"} /><b style={{ left: `${PASS_LINE / EXAM_TOTAL * 100}%` }}><em>及格 {PASS_LINE}</em></b></div>
            <p className="muted">{prediction.gap >= 0 ? `已高出及格线 ${prediction.gap} 分，继续扩大优势、防止遗忘。` : `还差 ${-prediction.gap} 分。补强下面的薄弱点是最快的提分方式。`}</p>
          </> : <>
            <p className="muted">再做 <strong>{30 - prediction.answered}</strong> 道题，就能根据你各章的正确率和历年考频估算得分。</p>
            <Bar value={prediction.answered / 30} />
            <button className="btn btn-soft btn-block" type="button" onClick={() => app.launch(diagnosed ? "smart" : "diagnostic")}>{diagnosed ? "做 10 道智能练习" : "做个摸底测试，马上解锁"}</button>
          </>}
        </section>

        <section className="card weak-card">
          <header className="card-head"><div><p className="eyebrow">FOCUS</p><h2>{weakTopics.length ? "最该补的薄弱点" : "高频但还没学的"}</h2></div><button type="button" className="link-btn" onClick={() => app.navigate({ view: "review" })}>完整诊断 ›</button></header>
          {weakTopics.length ? <ul className="focus-list">{weakTopics.slice(0, 3).map((row) => <li key={row.topicId}>
            <button type="button" className="focus-name" onClick={() => app.openTopic(row.topicId)}><strong>{row.name}</strong><small>{row.chapterName} · 做过 {row.answered} 题</small></button>
            <span className={`acc tone-${accuracyTone(row.accuracy)}`}>{pct(row.accuracy)}</span>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => app.launch("topic", row.topicId, 8)}>补强</button>
          </li>)}</ul>
            : blindSpots.length ? <ul className="focus-list">{blindSpots.slice(0, 3).map((row) => <li key={row.topicId}>
              <button type="button" className="focus-name" onClick={() => app.openTopic(row.topicId)}><strong>{row.name}</strong><small>{row.chapterName}</small></button>
              <FreqDots real={row.real} />
              <button type="button" className="btn btn-soft btn-sm" onClick={() => app.openTopic(row.topicId)}>去学</button>
            </li>)}</ul>
            : <p className="muted">暂时没有发现明显薄弱点，继续保持！</p>}
          {weakTopics.length === 0 && attempts.length > 0 && attempts.length < 20 && <p className="hint">每个知识点做满 3 题后，系统才会判断强弱，避免误判。</p>}
        </section>

        <section className="card week-card">
          <header className="card-head"><div><p className="eyebrow">THIS WEEK</p><h2>本周学习</h2></div><small>{week.filter((d) => d.value).length}/7 天</small></header>
          <div className="week-bars">{week.map((d) => <div key={d.key} className={d.today ? "today" : ""}><i style={{ height: `${Math.max(d.value ? 8 : 3, d.value / maxWeek * 100)}%` }} className={d.value ? "on" : ""} /><span>{d.label}</span></div>)}</div>
        </section>
      </div>
    </div>
  </div>;
}
