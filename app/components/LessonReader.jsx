import { useEffect, useRef, useState } from "react";
import { findTopic } from "../lib/learning-model.js";
import { putRecord, stores } from "../study-db";
import { RichText, StatusBadge } from "./ui.jsx";

const KEYS = ["A", "B", "C", "D"];
const nowIso = () => new Date().toISOString();

/** 一道选择题：先选再看解析（讲义检测题 / 例题共用）。 */
export function CheckQuestion({ q, saved, onAnswer, label = "小测验", reveal = "explain" }) {
  const [chosen, setChosen] = useState(saved || "");
  useEffect(() => setChosen(saved || ""), [q.question]);
  const done = Boolean(chosen);
  const right = chosen === q.answer;
  const pick = (key) => { if (done) return; setChosen(key); onAnswer?.(key, key === q.answer); };
  return <div className={`check-card ${done ? (right ? "is-right" : "is-wrong") : ""}`}>
    <span className="check-label">{label}</span>
    <p className="check-q">{q.question}</p>
    <div className="check-options">{KEYS.map((key) => <button key={key} type="button" disabled={done && key !== chosen && key !== q.answer}
      className={[done && key === q.answer ? "right" : "", done && key === chosen && !right ? "wrong" : "", done ? "locked" : ""].join(" ")} onClick={() => pick(key)}><b>{key}</b>{q.options[key]}</button>)}</div>
    {done && <div className="check-feedback"><strong>{right ? "✓ 答对了！" : `✗ 正确答案是 ${q.answer}`}</strong>
      {reveal === "explain" && q.explain && <p>{q.explain}</p>}
      {reveal === "steps" && q.steps && <ol>{q.steps.map((step) => <li key={step}>{step}</li>)}</ol>}
    </div>}
  </div>;
}

/**
 * 逐节讲义：每节读完做一道小测验再进入下一节，最后是解题信号、口诀、例题和总结。
 * 进度保存在 contentState（kind = lesson-progress），换设备也能接着学。
 */
export default function LessonReader({ app, topic, lesson, stats, onPractice, practiceLabel = null }) {
  const progressId = `lesson-progress:${topic.id}`;
  const record = app.contentState.find((item) => item.id === progressId);
  const sections = lesson.sections;
  const finalIndex = sections.length; // 最后一页：总结
  const [index, setIndex] = useState(() => Math.min(record?.index ?? 0, finalIndex));
  const [answers, setAnswers] = useState(() => record?.answers || {});
  const [mode, setMode] = useState("step"); // step | full
  const topRef = useRef(null);

  const save = (patch) => {
    const next = { id: progressId, kind: "lesson-progress", targetId: topic.id, topicId: topic.id, chapterId: topic.chapterId, index, answers, maxIndex: Math.max(record?.maxIndex || 0, index), ...patch, updatedAt: nowIso() };
    putRecord(stores.contentState, next).then(app.refresh).catch(() => {});
  };
  const go = (next) => {
    const target = Math.max(0, Math.min(finalIndex, next));
    setIndex(target);
    save({ index: target, maxIndex: Math.max(record?.maxIndex || 0, target) });
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const answer = (sectionId, key) => { const next = { ...answers, [sectionId]: key }; setAnswers(next); save({ answers: next }); };

  const correct = sections.filter((s) => answers[s.id] === s.check.answer).length;
  const answered = sections.filter((s) => answers[s.id]).length;
  const section = sections[index];
  const canNext = !section || Boolean(answers[section.id]);
  const studied = stats?.studied;

  return <div className="lesson" ref={topRef}>
    <div className="lesson-intro">
      <div>
        <p className="lesson-hook">{lesson.hook}</p>
        <div className="lesson-goals"><strong>学完你能：</strong><ul>{lesson.goals.map((goal) => <li key={goal}>{goal}</li>)}</ul></div>
      </div>
      <aside>
        <div><strong>{lesson.minutes}</strong><span>分钟</span></div>
        <div><strong>{sections.length}</strong><span>小节</span></div>
        <div><strong>{answered ? `${correct}/${answered}` : "—"}</strong><span>小测正确</span></div>
      </aside>
    </div>
    {lesson.prerequisites?.length > 0 && <div className="prereq">建议先学：{lesson.prerequisites.map((id) => { const t = findTopic(id); return t ? <button key={id} type="button" onClick={() => app.openTopic(id)}>{t.name} <StatusBadge status={app.topicStats.get(id)?.status} /></button> : null; })}</div>}

    <div className="lesson-toolbar">
      <div className="lesson-dots" aria-label="讲义进度">{[...sections, { id: "__end", title: "总结" }].map((s, i) => <button key={s.id} type="button" title={s.title} className={[i === index && mode === "step" ? "current" : "", answers[s.id] ? (answers[s.id] === s.check?.answer ? "ok" : "bad") : "", i === finalIndex && studied ? "ok" : ""].join(" ")} onClick={() => { setMode("step"); go(i); }}>{i === finalIndex ? "★" : i + 1}</button>)}</div>
      <div className="segmented small"><button type="button" className={mode === "step" ? "active" : ""} onClick={() => setMode("step")}>逐节学习</button><button type="button" className={mode === "full" ? "active" : ""} onClick={() => setMode("full")}>全文浏览</button></div>
    </div>

    {mode === "full"
      ? <div className="lesson-full">{sections.map((s, i) => <SectionView key={s.id} s={s} n={i + 1} total={sections.length} saved={answers[s.id]} onAnswer={(key) => answer(s.id, key)} />)}<LessonEnd app={app} topic={topic} lesson={lesson} stats={stats} correct={correct} answered={answered} exampleSaved={answers.__example} onExampleAnswer={(key) => answer("__example", key)} onPractice={onPractice} practiceLabel={practiceLabel} /></div>
      : section
        ? <>
          <SectionView s={section} n={index + 1} total={sections.length} saved={answers[section.id]} onAnswer={(key) => answer(section.id, key)} />
          <footer className="lesson-nav">
            <button type="button" className="btn btn-ghost" disabled={index === 0} onClick={() => go(index - 1)}>← 上一节</button>
            <span>{canNext ? "" : "做完上面的小测验再继续 👆"}</span>
            <button type="button" className="btn btn-primary" disabled={!canNext} onClick={() => go(index + 1)}>{index === sections.length - 1 ? "看总结与解题技巧 →" : "下一节 →"}</button>
          </footer>
        </>
        : <LessonEnd app={app} topic={topic} lesson={lesson} stats={stats} correct={correct} answered={answered} exampleSaved={answers.__example} onExampleAnswer={(key) => answer("__example", key)} onPractice={onPractice} practiceLabel={practiceLabel} onBack={() => go(sections.length - 1)} />}
  </div>;
}

function SectionView({ s, n, total, saved, onAnswer }) {
  return <article className="lesson-section">
    <header><span>第 {n} / {total} 节</span><h2>{s.title}</h2></header>
    <div className="lesson-body"><RichText text={s.body} /></div>
    {s.analogy && <div className="analogy"><span>💡 打个比方</span><p>{s.analogy}</p></div>}
    {s.keyPoints?.length > 0 && <div className="key-points"><span>📌 本节要点</span><ul>{s.keyPoints.map((point) => <li key={point}>{point}</li>)}</ul></div>}
    <CheckQuestion q={s.check} saved={saved} onAnswer={(key) => onAnswer(key)} label="✋ 本节小测验" />
  </article>;
}

function LessonEnd({ app, topic, lesson, stats, correct, answered, exampleSaved, onExampleAnswer, onPractice, practiceLabel, onBack }) {
  const studied = stats?.studied;
  const total = lesson.sections.length;
  return <div className="lesson-end">
    <section className="lesson-block">
      <h2>🎯 解题信号：看到什么，想到什么</h2>
      <div className="signal-list">{lesson.examTips.map((tip) => <div key={tip.signal}><span>{tip.signal}</span><i>→</i><strong>{tip.think}</strong></div>)}</div>
    </section>
    {lesson.comparisons?.map((table) => <section className="lesson-block" key={table.title}>
      <h2>⚖️ {table.title}</h2>
      <div className="table-wrap"><table><thead><tr>{table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>{table.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>
    </section>)}
    {lesson.mnemonics?.length > 0 && <section className="lesson-block mnemonic"><h2>🧩 记忆口诀</h2><ul>{lesson.mnemonics.map((m) => <li key={m}>{m}</li>)}</ul></section>}
    <section className="lesson-block">
      <h2>📝 典型例题</h2>
      <CheckQuestion q={lesson.workedExample} saved={exampleSaved} onAnswer={onExampleAnswer} label="先自己做，再看解题步骤" reveal="steps" />
    </section>
    <section className="lesson-block summary">
      <h2>✅ 本课总结</h2>
      <ul>{lesson.summary.map((s) => <li key={s}>{s}</li>)}</ul>
    </section>
    <section className={`lesson-finish ${studied ? "done" : ""}`}>
      {studied ? <>
        <strong>📖 你已学完「{topic.name}」</strong>
        <span>下一步：用真题检验，错题会按遗忘曲线自动回来找你。</span>
      </> : <>
        <strong>{answered === total ? `小测验 ${correct}/${total} 正确${correct === total ? "，满分！🎉" : ""}` : `还有 ${total - answered} 节小测验没做`}</strong>
        <span>{correct >= Math.ceil(total * 0.6) || answered < total ? "确认学完后，可以开始做真题了。" : "错得有点多，建议回看错题对应的小节再标记学完。"}</span>
      </>}
      <div className="btn-row">
        {onBack && <button type="button" className="btn btn-ghost" onClick={onBack}>← 回到上一节</button>}
        {!studied && <button type="button" className="btn btn-soft" onClick={() => app.markTopicComplete(topic)}>✓ 我学会了</button>}
        <button type="button" className="btn btn-primary" onClick={async () => { if (!studied) await app.markTopicComplete(topic); onPractice(); }}>{practiceLabel || (studied ? "做 5 道真题检验" : "学会了，去做 5 道真题 →")}</button>
      </div>
    </section>
  </div>;
}
