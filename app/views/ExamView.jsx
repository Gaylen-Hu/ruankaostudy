import { EXAM_MINUTES, EXAM_TOTAL, PASS_LINE, realPapers } from "../lib/learning-model.js";
import { PageHeader } from "../components/ui.jsx";

export function ScoreChart({ results }) {
  if (results.length < 2) return null;
  const width = 560, height = 180, pad = 28;
  const points = results.map((item, index) => ({ x: pad + (index / (results.length - 1)) * (width - pad * 2), y: height - pad - (item.score / EXAM_TOTAL) * (height - pad * 2), score: item.score }));
  const passY = height - pad - (PASS_LINE / EXAM_TOTAL) * (height - pad * 2);
  return <svg className="score-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="模考成绩趋势">
    <line x1={pad} x2={width - pad} y1={passY} y2={passY} className="pass-line" />
    <text x={width - pad} y={passY - 6} textAnchor="end" className="pass-label">及格 {PASS_LINE}</text>
    <polyline points={points.map((p) => `${p.x},${p.y}`).join(" ")} className="trend" />
    {points.map((p, i) => <g key={i}><circle cx={p.x} cy={p.y} r="5" className={p.score >= PASS_LINE ? "good" : "warn"} /><text x={p.x} y={p.y - 10} textAnchor="middle">{p.score}</text></g>)}
  </svg>;
}

export default function ExamView({ app }) {
  const results = app.contentState.filter((item) => item.kind === "exam-result").sort((a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt)));
  const papers = app.bank ? realPapers(app.bank.choices) : [];
  const best = new Map();
  for (const item of results) if (item.term) best.set(item.term, Math.max(best.get(item.term) || 0, item.score));
  const lastScore = results.at(-1)?.score;
  const bestScore = results.length ? Math.max(...results.map((item) => item.score)) : null;

  const pausedExam = app.savedQuiz?.kind === "exam" && !app.savedQuiz.result ? app.savedQuiz : null;

  return <div className="page exam-page">
    <PageHeader eyebrow="MOCK EXAM" title="综合知识模拟考试">
      上午综合知识机考模拟：{EXAM_TOTAL} 题、{EXAM_MINUTES} 分钟、{PASS_LINE} 分及格。考试中不显示对错，交卷后统一判分并给出知识点诊断。（下午案例与论文请到「案例论文」训练）
    </PageHeader>

    {pausedExam && <section className="resume-banner">
      <div><strong>⏸ 你有一场未交卷的考试：{pausedExam.title}</strong><small>已答 {Object.keys(pausedExam.answers || {}).length} / {pausedExam.questionIds.length} 题</small></div>
      <div className="btn-row"><button type="button" className="btn btn-primary" onClick={app.resumeQuiz}>继续答题 →</button><button type="button" className="btn btn-ghost" onClick={app.discardQuiz}>放弃这场</button></div>
    </section>}

    <section className="exam-options">
      <article className="exam-option primary">
        <span className="mode-icon">🎲</span>
        <h3>智能组卷</h3>
        <p>按历年各章考频比例，从 1800+ 题中随机抽 75 题。每次都是新卷子。</p>
        <button type="button" className="btn btn-light btn-lg" onClick={() => app.launch("mock")}>开始考试（150 分钟）</button>
      </article>
      <article className="exam-option">
        <span className="mode-icon">🩺</span>
        <h3>快速摸底</h3>
        <p>每章 1～2 题，约 10 分钟。适合刚开始或阶段性检查，快速定位弱项。</p>
        <button type="button" className="btn btn-soft" onClick={() => app.launch("diagnostic")}>开始摸底</button>
      </article>
      <article className="exam-option stats">
        <span className="mode-icon">🏆</span>
        <h3>我的模考</h3>
        <div className="exam-stats"><div><strong>{results.length}</strong><span>已完成</span></div><div><strong>{bestScore ?? "—"}</strong><span>最高分</span></div><div><strong className={lastScore >= PASS_LINE ? "tone-good" : lastScore !== undefined ? "tone-warn" : ""}>{lastScore ?? "—"}</strong><span>最近一次</span></div></div>
      </article>
    </section>

    {results.length > 0 && <section className="card">
      <header className="card-head"><div><p className="eyebrow">TREND</p><h2>成绩趋势</h2><small>{results.length >= 2 ? "保持每周 1 套，看着曲线稳定站上及格线" : "再完成一次模考，就能看到成绩趋势"}</small></div></header>
      <ScoreChart results={results.slice(-12)} />
      <div className="exam-history">{[...results].reverse().slice(0, 8).map((item) => <div key={item.id}><span>{new Date(item.updatedAt).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })}</span><strong>{item.title}</strong><em className={item.score >= PASS_LINE ? "tone-good" : "tone-warn"}>{item.score} 分</em><small>{item.correct}/{item.total} · {Math.round((item.durationSec || 0) / 60)} 分钟</small></div>)}</div>
    </section>}

    <section className="card">
      <header className="card-head"><div><p className="eyebrow">REAL PAPERS</p><h2>历年真题套卷</h2><small>部分年份因原卷配图缺失题量不足 75 题，分数会自动按 75 题折算</small></div></header>
      {!app.bank ? <p className="muted">正在加载真题列表…</p> : <div className="paper-grid">{papers.map((paper) => <button type="button" key={paper.term} className="paper-card" onClick={() => app.launch("paper", paper.term)}>
        <strong>{paper.term}</strong>
        <small>{paper.count} 题</small>
        {best.has(paper.term) ? <em className={best.get(paper.term) >= PASS_LINE ? "tone-good" : "tone-warn"}>最高 {best.get(paper.term)} 分</em> : <em className="muted">未考过</em>}
      </button>)}</div>}
    </section>
  </div>;
}
