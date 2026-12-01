import { useEffect, useMemo, useRef, useState } from "react";
import { ERROR_REASONS, EXAM_TOTAL, PASS_LINE, findTopic, xpForAnswer } from "../lib/learning-model.js";
import { formatQuestion, sourceLabel } from "../lib/question-format.js";
import { buildQuestionTutorPrompt } from "../lib/ai-prompts.js";
import { Bar, RichText, Ring, accuracyTone, pct } from "./ui.jsx";

const KEYS = ["A", "B", "C", "D"];
const fmtClock = (sec) => { const s = Math.max(0, Math.floor(sec)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`; };

const praise = ["答对了！", "漂亮！", "稳！", "完全正确", "思路清晰"];
const comfort = ["没关系，错题就是提分点", "看懂解析，下次就会了", "记下来，这题不会再错", "错一次，记一辈子"];

/**
 * 统一的做题引擎。
 * session.kind = "practice"：选完立即反馈；"exam"：交卷后统一判分。
 */
export default function QuizRunner({ session: initial, bankById, onPersist, onRecord, onFinish, onClose, onOpenTopic, onRetry, bookmarkIds, uncertainIds, hiddenIds, onToggleBookmark, onToggleUncertain, onToggleHidden, onSaveReason, reasonsById, onAskAi }) {
  const [session, setSession] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showCard, setShowCard] = useState(false);
  const [flash, setFlash] = useState("");
  const flagged = new Set(session.flagged || []);
  const toggleFlag = () => {
    if (!question) return;
    const next = new Set(flagged);
    next.has(question.id) ? next.delete(question.id) : next.add(question.id);
    update({ flagged: [...next] });
  };
  const tickRef = useRef(null);
  const questions = useMemo(() => session.questionIds.map((id) => bankById.get(id)).filter(Boolean).map(formatQuestion), [session.questionIds, bankById]);
  const exam = session.kind === "exam";
  const question = questions[session.index];
  const answer = question ? session.answers[question.id] : null;
  const answeredCount = Object.keys(session.answers).length;

  const update = (patch) => setSession((current) => {
    const next = { ...current, ...patch };
    onPersist?.(next);
    return next;
  });

  // 计时：考试倒计时，练习正计时
  useEffect(() => {
    if (session.result) return undefined;
    tickRef.current = window.setInterval(() => setSession((current) => {
      const next = { ...current, elapsedSec: (current.elapsedSec || 0) + 1 };
      if (next.elapsedSec % 15 === 0) onPersist?.(next);
      return next;
    }), 1000);
    return () => window.clearInterval(tickRef.current);
  }, [Boolean(session.result)]);

  const remaining = session.timeLimitSec ? session.timeLimitSec - (session.elapsedSec || 0) : null;
  useEffect(() => { if (exam && remaining !== null && remaining <= 0 && !session.result && !saving) submitExam(true); }, [remaining]);

  const makeRecord = (q, chosen, answeredAt, durationMs) => ({
    questionId: q.id, sourceType: q.sourceType, term: q.term, module: q.module,
    chapterId: q.chapterId || null, topicId: q.topicId || null, knowledge: q.knowledge || "",
    answer: chosen, correctAnswer: String(q.answer || "").toUpperCase(), correct: chosen === String(q.answer || "").toUpperCase(),
    durationMs, answeredAt, mode: session.tag === "review" ? "review" : exam ? "exam" : "practice",
  });

  const questionStart = useRef(Date.now());
  useEffect(() => { questionStart.current = Date.now(); setFlash(""); }, [session.index]);

  const choose = async (key) => {
    if (!question || session.result || saving) return;
    if (exam) { update({ answers: { ...session.answers, [question.id]: { answer: key } } }); return; }
    if (answer) return;
    const record = makeRecord(question, key, new Date().toISOString(), Date.now() - questionStart.current);
    setSaving(true); setError("");
    try {
      await onRecord([record]);
      const combo = record.correct ? (session.combo || 0) + 1 : 0;
      update({ answers: { ...session.answers, [question.id]: { answer: key, correct: record.correct } }, combo, bestCombo: Math.max(session.bestCombo || 0, combo), xp: (session.xp || 0) + xpForAnswer(record.correct) });
      setFlash(record.correct ? (combo >= 3 ? `连对 ${combo} 题 🔥` : praise[Math.floor(Math.random() * praise.length)]) : comfort[Math.floor(Math.random() * comfort.length)]);
      if (record.correct && session.tag === "review" && uncertainIds.has(question.id)) onToggleUncertain(question.id, false);
    } catch (issue) { setError(`保存失败：${issue.message}，请重试`); }
    finally { setSaving(false); }
  };

  const go = (index) => update({ index: Math.max(0, Math.min(questions.length - 1, index)) });
  const next = () => {
    if (session.index < questions.length - 1) go(session.index + 1);
    else if (!exam) finishPractice();
  };

  const buildResult = (answers, extra = {}) => {
    const rows = questions.filter((q) => answers[q.id] || exam).map((q) => ({ q, answer: answers[q.id]?.answer || "", correct: answers[q.id]?.answer === String(q.answer).toUpperCase() }));
    const correct = rows.filter((row) => row.correct).length;
    const byTopic = new Map();
    for (const row of rows) {
      const key = row.q.topicId || `chapter-${row.q.chapterId}-review`;
      const item = byTopic.get(key) || { topicId: key, chapterId: row.q.chapterId, total: 0, correct: 0 };
      item.total += 1; if (row.correct) item.correct += 1;
      byTopic.set(key, item);
    }
    return {
      total: rows.length, correct, accuracy: rows.length ? correct / rows.length : 0,
      wrongIds: rows.filter((row) => !row.correct).map((row) => row.q.id),
      byTopic: [...byTopic.values()].map((item) => { const t = findTopic(item.topicId); return { ...item, name: t ? (t.review ? `${t.chapterName} · 综合题` : t.name) : "综合", accuracy: item.correct / item.total }; }).sort((a, b) => a.accuracy - b.accuracy || b.total - a.total),
      durationSec: session.elapsedSec || 0, finishedAt: new Date().toISOString(), ...extra,
    };
  };

  const finishPractice = () => {
    const result = buildResult(session.answers, { xp: session.xp || 0, bestCombo: session.bestCombo || 0 });
    update({ result });
    onFinish?.({ ...session, result });
  };

  const submitExam = async (timeUp = false) => {
    if (saving || session.result) return;
    const unanswered = questions.length - answeredCount;
    if (!timeUp && unanswered > 0 && !window.confirm(`还有 ${unanswered} 道题未作答，未答按错误计分。确定交卷吗？`)) return;
    setSaving(true); setError("");
    try {
      const answeredAt = new Date().toISOString();
      const records = questions.map((q) => makeRecord(q, session.answers[q.id]?.answer || "", answeredAt, 0));
      await onRecord(records);
      const base = buildResult(session.answers);
      const scaled = Math.round((base.correct / Math.max(1, questions.length)) * EXAM_TOTAL);
      const result = { ...base, score: scaled, timeUp, xp: records.filter((r) => r.correct).length * 10 + records.filter((r) => !r.correct && r.answer).length * 4 + (session.tag === "diagnostic" ? 0 : 60) };
      update({ result });
      onFinish?.({ ...session, result });
    } catch (issue) { setError(`交卷失败：${issue.message}`); }
    finally { setSaving(false); }
  };

  useEffect(() => {
    const onKey = (event) => {
      if (session.result || ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) return;
      const key = event.key.toUpperCase();
      const index = ["1", "2", "3", "4"].indexOf(key);
      if (KEYS.includes(key)) choose(key);
      else if (index >= 0) choose(KEYS[index]);
      else if (event.key === "ArrowRight" || (event.key === "Enter" && (exam || answer))) next();
      else if (event.key === "ArrowLeft") go(session.index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (session.result) return <QuizReport session={session} questions={questions} onClose={onClose} onOpenTopic={onOpenTopic} onRetry={onRetry} onAskAi={onAskAi} />;

  if (!question) return <div className="quiz-shell"><div className="quiz-empty"><h2>这一组没有可做的题目</h2><p>换一个练习方式试试。</p><button className="btn btn-primary" type="button" onClick={onClose}>返回</button></div></div>;

  const revealed = !exam && Boolean(answer);
  const topic = findTopic(question.topicId);
  const progress = exam ? answeredCount / questions.length : (session.index + (revealed ? 1 : 0)) / questions.length;

  return <div className="quiz-shell">
    <header className="quiz-top">
      <button className="btn btn-ghost" type="button" onClick={() => { if (exam && answeredCount && !window.confirm("考试进度会保存，可稍后从首页继续。确定先离开吗？")) return; onClose(); }}>✕ <span className="hide-sm">{exam ? "暂离" : "退出"}</span></button>
      <div className="quiz-title"><strong>{session.title}</strong><small>{session.subtitle}</small></div>
      <div className="quiz-top-right">
        {!exam && (session.combo || 0) >= 2 && <span className="combo-chip">🔥 连对 {session.combo}</span>}
        <span className={`timer ${remaining !== null && remaining < 600 ? "timer-alert" : ""}`}>⏱ {remaining !== null ? fmtClock(remaining) : fmtClock(session.elapsedSec || 0)}</span>
        {exam && <button className="btn btn-primary" type="button" disabled={saving} onClick={() => submitExam(false)}>交卷</button>}
      </div>
    </header>
    <div className="quiz-progress"><i style={{ width: `${progress * 100}%` }} /></div>

    <div className={`quiz-body ${exam ? "with-card" : ""}`}>
      <main className="quiz-main">
        <div className="question-head">
          <span className="q-index">第 {session.index + 1} / {questions.length} 题</span>
          <span className="q-meta">{sourceLabel(question)}</span>
          {topic && <span className="q-topic">{topic.chapterName} · {topic.name}</span>}
          {session.reasons?.[question.id] && <span className="q-reason">{session.reasons[question.id]}</span>}
        </div>
        <div className="question-stem"><RichText text={question.stem} /></div>
        <div className="option-list" role="radiogroup" aria-label="选项">
          {KEYS.map((key) => {
            const chosen = answer?.answer === key;
            const isRight = String(question.answer).toUpperCase() === key;
            const cls = ["option", chosen ? "chosen" : "", revealed && isRight ? "right" : "", revealed && chosen && !isRight ? "wrong" : "", revealed ? "locked" : ""].join(" ");
            return <button key={key} type="button" role="radio" aria-checked={chosen} className={cls} onClick={() => choose(key)} disabled={saving && !exam}>
              <b>{key}</b><span>{question.options[key] || "（选项缺失）"}</span>{revealed && isRight && <em>✓</em>}{revealed && chosen && !isRight && <em>✗</em>}
            </button>;
          })}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}

        {revealed && <section className={`feedback ${answer.correct ? "is-right" : "is-wrong"}`} aria-live="polite">
          <header><strong>{flash || (answer.correct ? "回答正确" : "回答错误")}</strong><span>你的答案 {answer.answer} · 正确答案 {String(question.answer).toUpperCase()}</span>{answer.correct && <small className="xp-pop">+{xpForAnswer(true)} XP</small>}</header>
          {question.analysisKind === "available"
            ? <div className="analysis"><RichText text={question.analysis} /></div>
            : <p className="analysis muted">这道题暂时只有标准答案，没有详细解析。建议点下面的知识主题，对照要点理解。</p>}
          {!answer.correct && <div className="reason-picker"><span>错因是？</span>{ERROR_REASONS.map((reason) => <button type="button" key={reason.id} className={reasonsById.get(question.id) === reason.id ? "active" : ""} onClick={() => onSaveReason(question, reason.id)}>{reason.label}</button>)}</div>}
          <div className="feedback-actions">
            {onAskAi && <button type="button" className="btn btn-ai" onClick={() => {
              const reasonId = reasonsById.get(question.id);
              const reasonLabel = ERROR_REASONS.find((r) => r.id === reasonId)?.label || "";
              onAskAi(buildQuestionTutorPrompt({ question, chosenAnswer: answer.answer, topic, errorReason: reasonLabel }));
            }}>{answer.correct ? "✨ AI 深挖考点" : "✨ AI 精讲错题"}</button>}
            {topic && <button type="button" className="btn btn-soft" onClick={() => { if (window.confirm(`当前练习进度已保存，可稍后从「今日」继续。\n确定先去回顾「${topic.name}」吗？`)) onOpenTopic(topic.id); }}>📖 回顾「{topic.name}」</button>}
            {answer.correct && <button type="button" className={`btn btn-soft ${uncertainIds.has(question.id) ? "active" : ""}`} onClick={() => onToggleUncertain(question.id)}>{uncertainIds.has(question.id) ? "已加入复习 ✓" : "🤔 蒙对的，加入复习"}</button>}
            <button type="button" className={`btn btn-soft ${bookmarkIds.has(question.id) ? "active" : ""}`} onClick={() => onToggleBookmark(question.id)}>{bookmarkIds.has(question.id) ? "★ 已收藏" : "☆ 收藏"}</button>
            <button type="button" className={`btn btn-soft ${hiddenIds?.has(question.id) ? "active" : ""}`} onClick={() => onToggleHidden?.(question.id)}>{hiddenIds?.has(question.id) ? "已屏蔽此题（点此恢复）" : "🚫 题有误，屏蔽此题"}</button>
          </div>
        </section>}

        <footer className="quiz-nav">
          <button className="btn btn-ghost" type="button" disabled={session.index === 0} onClick={() => go(session.index - 1)}>← 上一题</button>
          {!exam && <button className="btn btn-ghost hide-sm" type="button" onClick={finishPractice} disabled={!answeredCount}>提前结束</button>}
          {exam && <button className={`btn btn-soft ${flagged.has(question.id) ? "active" : ""}`} type="button" onClick={toggleFlag}>{flagged.has(question.id) ? "🚩 已标存疑" : "⚑ 标记存疑"}</button>}
          {exam && <button className="btn btn-ghost show-sm" type="button" onClick={() => setShowCard((v) => !v)}>答题卡 {answeredCount}/{questions.length}</button>}
          {exam
            ? (session.index < questions.length - 1 ? <button className="btn btn-primary" type="button" onClick={next}>下一题 →</button> : <button className="btn btn-primary" type="button" onClick={() => submitExam(false)} disabled={saving}>交卷</button>)
            : <button className="btn btn-primary" type="button" onClick={next} disabled={!revealed}>{session.index < questions.length - 1 ? "下一题 →" : "查看本次总结"}</button>}
        </footer>
        <p className="kbd-hint hide-sm">快捷键：A–D 或 1–4 选择，Enter / → 下一题</p>
      </main>

      {exam && <aside className={`answer-card ${showCard ? "open" : ""}`}>
        <header><strong>答题卡</strong><span>已答 {answeredCount} / {questions.length}{flagged.size ? ` · 存疑 ${flagged.size}` : ""}</span></header>
        <div className="card-grid">{questions.map((q, i) => <button type="button" key={q.id} className={`${session.answers[q.id] ? "done" : ""} ${flagged.has(q.id) ? "flagged" : ""} ${i === session.index ? "current" : ""}`} onClick={() => { go(i); setShowCard(false); }}>{i + 1}</button>)}</div>
        <p>考试模式下不显示对错，橙色角标为“存疑”题；完成后点右上角「交卷」统一判分。</p>
      </aside>}
    </div>
  </div>;
}

function QuizReport({ session, questions, onClose, onOpenTopic, onRetry, onAskAi }) {
  const { result } = session;
  const exam = session.kind === "exam";
  const accuracy = result.accuracy;
  const passed = exam ? result.score >= PASS_LINE : accuracy >= 0.6;
  const [openWrong, setOpenWrong] = useState(null);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const headline = exam
    ? (passed ? "恭喜，这次模考达到及格线！" : result.score >= PASS_LINE - 8 ? "离及格线只差一点点" : "这次模考帮你找到了提分空间")
    : accuracy >= 0.9 ? "太强了，几乎全对！" : accuracy >= 0.75 ? "很稳，继续保持" : accuracy >= 0.6 ? "及格线以上，把错题吃透就能更进一步" : "错题就是提分点，先看解析再补知识";
  const weakest = result.byTopic.find((row) => row.accuracy < 0.6 && !String(row.topicId).endsWith("-review")) || result.byTopic.find((row) => row.accuracy < 1);
  return <div className="quiz-shell">
    <header className="quiz-top"><button className="btn btn-ghost" type="button" onClick={onClose}>✕ 关闭</button><div className="quiz-title"><strong>{session.title}</strong><small>本次总结</small></div><span /></header>
    <div className="report-page">
      <section className={`report-hero ${passed ? "pass" : "fail"}`}>
        {exam
          ? <Ring value={result.score / EXAM_TOTAL} size={150} stroke={12} label={`${result.score}`} sub={`/ ${EXAM_TOTAL} 分`} tone={passed ? "good" : "warn"} />
          : <Ring value={accuracy} size={150} stroke={12} label={pct(accuracy)} sub={`${result.correct}/${result.total} 正确`} tone={accuracyTone(accuracy)} />}
        <div>
          <p className="eyebrow">{exam ? `及格线 ${PASS_LINE} 分` : "练习完成"}</p>
          <h2>{headline}</h2>
          <div className="report-facts">
            <span><strong>{result.correct}/{result.total}</strong>答对</span>
            <span><strong>{fmtClock(result.durationSec)}</strong>用时</span>
            {!exam && <span><strong>{result.bestCombo || 0}</strong>最高连对</span>}
            <span><strong>+{result.xp || 0}</strong>经验值</span>
          </div>
          {exam && result.timeUp && <p className="muted">考试时间到，已自动交卷。</p>}
          {exam && questions.length < EXAM_TOTAL && <p className="muted">本套共 {questions.length} 题，分数已按 75 题折算。</p>}
        </div>
      </section>

      <section className="report-next">
        <h3>下一步建议</h3>
        <div className="next-grid">
          {result.wrongIds.length > 0 && <button type="button" className="next-card" onClick={() => onRetry(result.wrongIds)}><span>🔁</span><strong>重做 {result.wrongIds.length} 道错题</strong><small>趁热打铁，错题马上再做一次记得最牢</small></button>}
          {weakest && <button type="button" className="next-card" onClick={() => onOpenTopic(weakest.topicId)}><span>📖</span><strong>补学「{weakest.name}」</strong><small>本次 {weakest.correct}/{weakest.total}，先回顾要点再练</small></button>}
          <button type="button" className="next-card" onClick={onClose}><span>🏠</span><strong>返回继续今日计划</strong><small>进度已自动保存</small></button>
        </div>
      </section>

      <section className="report-topics">
        <h3>按知识点看</h3>
        <div className="topic-break">{result.byTopic.map((row) => <button type="button" key={row.topicId} onClick={() => onOpenTopic(row.topicId)}>
          <span>{row.name}</span><Bar value={row.accuracy} tone={accuracyTone(row.accuracy)} /><strong>{row.correct}/{row.total}</strong>
        </button>)}</div>
      </section>

      {result.wrongIds.length > 0 && <section className="report-wrong">
        <h3>错题回看（{result.wrongIds.length}）</h3>
        {result.wrongIds.map((id, index) => { const q = byId.get(id); if (!q) return null; const mine = session.answers[id]?.answer; return <article key={id} className={openWrong === id ? "open" : ""}>
          <button type="button" className="wrong-head" onClick={() => setOpenWrong(openWrong === id ? null : id)}><em>{index + 1}</em><span>{q.stem.slice(0, 80)}{q.stem.length > 80 ? "…" : ""}</span><small>你选 {mine || "未答"} · 正确 {String(q.answer).toUpperCase()}</small></button>
          {openWrong === id && <div className="wrong-body"><RichText text={q.stem} /><ul className="wrong-options">{KEYS.map((key) => <li key={key} className={key === String(q.answer).toUpperCase() ? "right" : key === mine ? "wrong" : ""}><b>{key}</b>{q.options[key]}</li>)}</ul>{q.analysisKind === "available" ? <div className="analysis"><RichText text={q.analysis} /></div> : <p className="muted">暂无详细解析。</p>}{onAskAi && <div className="btn-row" style={{ marginTop: 10 }}><button type="button" className="btn btn-ai btn-sm" onClick={() => onAskAi(buildQuestionTutorPrompt({ question: q, chosenAnswer: mine || "", topic: findTopic(q.topicId) }))}>✨ AI 精讲这道错题</button></div>}</div>}
        </article>; })}
      </section>}
    </div>
  </div>;
}
