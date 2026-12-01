import { useEffect, useMemo, useRef, useState } from "react";
import { knowledgeFramework } from "../knowledge-framework.js";
import { rankWeakTopics } from "../lib/learning-model.js";
import { loadEnglishVocab } from "../lib/data.js";
import { putRecord, stores } from "../study-db";
import { Bar, PageHeader, StatusBadge, accuracyTone, pct } from "../components/ui.jsx";

export default function PracticeView({ app }) {
  const [chapterId, setChapterId] = useState(() => app.weakTopics[0]?.chapterId || 3);
  const [deckMode, setDeckMode] = useState(null); // null | "concept" | "english"
  const { topicStats, chapterStats, latest, choices, mission } = app;
  const unseen = useMemo(() => choices.filter((q) => !latest.has(q.id)).length, [choices, latest]);
  const weak = rankWeakTopics(topicStats, { limit: 3 });
  const chapter = chapterStats.find((row) => row.chapterId === chapterId);
  const wrongByTopic = useMemo(() => {
    const map = new Map();
    for (const q of choices) { const a = latest.get(q.id); if (a && !a.correct) map.set(q.topicId, (map.get(q.topicId) || 0) + 1); }
    return [...map.entries()].map(([topicId, count]) => ({ topicId, count, stats: topicStats.get(topicId) })).filter((row) => row.stats).sort((a, b) => b.count - a.count).slice(0, 6);
  }, [choices, latest, topicStats]);

  const topWeak = weak[0];
  const modes = [
    { id: "review", icon: "🔁", title: "到期复习", count: app.dueCount, unit: "题到期", desc: "遗忘曲线提醒你该复习了", run: () => app.launch("review", 20), highlight: app.dueCount > 0 },
    { id: "wrong", icon: "❌", title: "错题重练", count: app.wrongCount, unit: "道错题", desc: "把错题一道道变成对题", run: () => app.launch("wrong") },
    { id: "weak", icon: "🎯", title: "薄弱点专练", count: topWeak ? topWeak.wrong || topWeak.answered : 0, unit: topWeak ? topWeak.name.slice(0, 8) : "待发现", desc: topWeak ? `正确率 ${pct(topWeak.accuracy)}，集中补强` : "多做几题后自动锁定薄弱点", run: () => topWeak && app.launch("topic", topWeak.topicId, 8) },
    { id: "uncertain", icon: "🤔", title: "蒙对的题", count: app.uncertainIds.size, unit: "题待确认", desc: "答对但没把握，再确认一次", run: () => app.launch("uncertain") },
    { id: "bookmark", icon: "⭐", title: "收藏题", count: app.bookmarks.length, unit: "题", desc: "你标记的重点题", run: () => app.launch("bookmarks") },
    { id: "fresh", icon: "🆕", title: "新题挑战", count: unseen, unit: "题未做", desc: "只出没做过的题，扩大覆盖", run: () => app.launch("fresh", 10) },
    { id: "flash", icon: "🃏", title: "知识闪卡", count: Object.keys(app.summary?.topicSummaries || {}).length, unit: "个主题", desc: "不刷题，用卡片快速回忆概念", run: () => setDeckMode("concept") },
    { id: "english", icon: "EN", title: "架构英语词卡", count: 104, unit: "高频词", desc: "官方教程核心术语，拿下最后 5 道英语题", run: () => setDeckMode("english") },
  ];

  return <div className="page practice-page">
    <PageHeader eyebrow="PRACTICE" title="刷题" actions={<div className="map-summary"><label className="real-toggle"><input type="checkbox" checked={app.realOnly} onChange={(e) => app.setRealOnly(e.target.checked)} />只刷历年真题</label><span>今日已做 <strong>{mission?.answeredToday || 0}</strong> 题</span><span>累计 <strong>{latest.size}</strong>/{choices.length}</span></div>}>
      题目会自动记录、自动安排复习。每道错题都会关联到知识点，告诉你该补哪里。
    </PageHeader>

    <section className="smart-card">
      <div>
        <p className="eyebrow">推荐 · 智能练习</p>
        <h2>不知道练什么？交给系统</h2>
        <p>根据你的记录自动组合：<b>到期复习</b>（{app.dueCount} 题待复习）+ <b>薄弱补强</b>{weak.length ? `（${weak.map((row) => row.name).join("、")}）` : ""} + <b>高频新题</b>。</p>
      </div>
      <div className="btn-row">
        <button type="button" className="btn btn-primary btn-lg" onClick={() => app.launch("smart", 10)}>⚡ 来 10 题</button>
        <button type="button" className="btn btn-light" onClick={() => app.launch("smart", 20)}>20 题</button>
      </div>
    </section>

    <section className="mode-grid">{modes.map((mode) => <button type="button" key={mode.id} className={`mode-card ${mode.highlight ? "highlight" : ""}`} onClick={mode.run} disabled={!["flash", "english", "fresh"].includes(mode.id) && !mode.count}>
      <span className={`mode-icon ${mode.id === "english" ? "en-badge" : ""}`}>{mode.icon}</span>
      <strong>{mode.title}</strong>
      <span className="mode-count"><b>{mode.count}</b> {mode.unit}</span>
      <small>{mode.desc}</small>
    </button>)}</section>

    {deckMode === "concept" && <RecallDeck app={app} close={() => setDeckMode(null)} />}
    {deckMode === "english" && <EnglishDeck app={app} close={() => setDeckMode(null)} />}

    <section className="card">
      <header className="card-head"><div><p className="eyebrow">BY CHAPTER</p><h2>专项练习</h2><small>选一章，按知识点逐个击破</small></div></header>
      <div className="chip-group wrap">{chapterStats.map((row) => <button type="button" key={row.chapterId} className={row.chapterId === chapterId ? "active" : ""} onClick={() => setChapterId(row.chapterId)}>{String(row.chapterId).padStart(2, "0")} {row.name}{row.weak > 0 && <i className="chip-dot" />}</button>)}</div>
      {chapter && <>
        <div className="chapter-line"><span>{chapter.name} · 考试约 {Math.max(1, Math.round(chapter.expected))} 分 · 做过 {chapter.answered}/{chapter.total} 题 · 正确率 <b className={`tone-${accuracyTone(chapter.accuracy)}`}>{pct(chapter.accuracy)}</b></span><button type="button" className="btn btn-soft btn-sm" onClick={() => app.launch("chapter", chapter.chapterId, chapter.name, 10)}>本章随机 10 题</button></div>
        <div className="topic-rows">{chapter.topics.filter((row) => row.total > 0).map((row) => <div className="topic-row" key={row.topicId}>
          <button type="button" className="topic-row-name" onClick={() => app.openTopic(row.topicId)}><strong>{row.name}</strong><small>{row.answered}/{row.total} 题{row.wrong ? ` · ${row.wrong} 错` : ""}</small></button>
          <StatusBadge status={row.review ? "new" : row.status} />
          <span className="topic-row-bar"><Bar value={row.coverage} /><small>{pct(row.accuracy)}</small></span>
          <span className="btn-row"><button type="button" className="btn btn-soft btn-sm" onClick={() => app.launch("topic", row.topicId, 5)}>5 题</button><button type="button" className="btn btn-soft btn-sm" onClick={() => app.launch("topic", row.topicId, 10)}>10 题</button></span>
        </div>)}</div>
      </>}
    </section>

    {wrongByTopic.length > 0 && <section className="card">
      <header className="card-head"><div><p className="eyebrow">MISTAKES</p><h2>错题集中在这些知识点</h2><small>同一知识点反复出错，说明需要回去看讲解</small></div></header>
      <div className="wrong-topics">{wrongByTopic.map((row) => <div key={row.topicId}>
        <button type="button" className="focus-name" onClick={() => app.openTopic(row.topicId)}><strong>{row.stats.name}</strong><small>{row.stats.chapterName}</small></button>
        <span className="wrong-count">{row.count} 错</span>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => app.openTopic(row.topicId)}>看讲解</button>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => app.launch("wrong", row.topicId)}>重练</button>
      </div>)}</div>
    </section>}

    <section className="more-links">
      <a href="/practice/index.html?view=practice">🔎 高级题库（按年份 / 来源 / 关键词筛选）</a>
      <button type="button" onClick={() => app.navigate({ view: "output" })}>🖋️ 案例分析与论文训练</button>
      <button type="button" onClick={() => app.navigate({ view: "exam" })}>📝 真题模考</button>
    </section>
  </div>;
}

function RecallDeck({ app, close }) {
  const records = new Map(app.contentState.filter((item) => item.kind === "recall").map((item) => [item.targetId, item]));
  const deck = useMemo(() => knowledgeFramework.flatMap((chapter) => chapter.topics.flatMap((topic) => {
    const summary = app.summary?.topicSummaries?.[topic.id];
    if (!summary) return [];
    return [
      { id: `${topic.id}:definition`, topicId: topic.id, chapterId: chapter.id, tag: `${chapter.name} · ${topic.name}`, prompt: `「${topic.name}」是什么？用一句话说明。`, answer: summary.definition, extra: summary.mustRemember },
      ...(summary.traps?.length ? [{ id: `${topic.id}:traps`, topicId: topic.id, chapterId: chapter.id, tag: `${chapter.name} · 易错辨析`, prompt: `学习「${topic.name}」时最容易混淆什么？`, answer: summary.traps.join("\n") }] : []),
    ];
  })), [app.summary]);
  const now = new Date().toISOString();
  const queue = useMemo(() => [...deck].sort((a, b) => {
    const rank = (card) => { const r = records.get(card.id); return !r ? 1 : r.dueAt <= now ? 0 : 2; };
    return rank(a) - rank(b);
  }), [deck]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const rootRef = useRef(null);
  useEffect(() => { rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, []);
  const card = queue[index % Math.max(1, queue.length)];
  const dueCount = deck.filter((c) => { const r = records.get(c.id); return r && r.dueAt <= now; }).length;
  const rate = async (score) => {
    const reviewedAt = new Date().toISOString();
    const due = new Date(); due.setDate(due.getDate() + (score === 1 ? 1 : score === 2 ? 3 : 7));
    await putRecord(stores.contentState, { id: `recall:${card.id}`, kind: "recall", targetId: card.id, topicId: card.topicId, chapterId: card.chapterId, score, reviewedAt, dueAt: due.toISOString(), updatedAt: reviewedAt });
    await app.refresh();
    setDone(done + 1); setRevealed(false); setIndex(index + 1);
  };
  if (!card) return null;
  return <section className="card deck-card" ref={rootRef}>
    <header className="card-head"><div><p className="eyebrow">FLASHCARDS</p><h2>知识闪卡</h2><small>{dueCount} 张到期 · 本次已复习 {done} 张</small></div><button type="button" className="btn btn-ghost" onClick={close}>收起</button></header>
    <div className={`flashcard ${revealed ? "flipped" : ""}`}>
      <span className="tag">{card.tag}</span>
      <h3>{card.prompt}</h3>
      {revealed ? <div className="flash-answer"><p>{card.answer}</p>{card.extra && <ul>{card.extra.map((text) => <li key={text}>{text}</li>)}</ul>}</div> : <p className="muted">先在脑子里回答，再翻开对照。</p>}
    </div>
    {revealed
      ? <div className="rate-row center"><button type="button" onClick={() => rate(1)}>😣 没想起来<small>明天再见</small></button><button type="button" onClick={() => rate(2)}>🤔 模糊<small>3 天后</small></button><button type="button" onClick={() => rate(3)}>😎 很清楚<small>7 天后</small></button></div>
      : <div className="btn-row center"><button type="button" className="btn btn-primary btn-lg" onClick={() => setRevealed(true)}>翻开答案</button><button type="button" className="btn btn-ghost" onClick={() => app.openTopic(card.topicId)}>去看这个主题</button></div>}
  </section>;
}

function EnglishDeck({ app, close }) {
  const [words, setWords] = useState([]);
  const [dir, setDir] = useState("en2zh"); // en2zh | zh2en
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState(0);
  const rootRef = useRef(null);
  useEffect(() => { loadEnglishVocab().then(setWords); rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, []);
  const records = useMemo(() => new Map(app.contentState.filter((item) => item.kind === "vocab").map((item) => [item.targetId, item])), [app.contentState]);
  const now = new Date().toISOString();
  const queue = useMemo(() => [...words].sort((a, b) => {
    const rank = (w) => { const r = records.get(w.id); return !r ? 1 : r.dueAt <= now ? 0 : 2; };
    return rank(a) - rank(b);
  }), [words]);
  const card = queue[index % Math.max(1, queue.length)];
  const mastered = words.filter((w) => (records.get(w.id)?.score || 0) === 3).length;
  const rate = async (score) => {
    const reviewedAt = new Date().toISOString();
    const due = new Date(); due.setDate(due.getDate() + (score === 1 ? 1 : score === 2 ? 3 : 7));
    await putRecord(stores.contentState, { id: `vocab:${card.id}`, kind: "vocab", targetId: card.id, score, reviewedAt, dueAt: due.toISOString(), updatedAt: reviewedAt });
    await app.refresh();
    setDone(done + 1); setRevealed(false); setIndex(index + 1);
  };
  return <section className="card deck-card" ref={rootRef}>
    <header className="card-head">
      <div><p className="eyebrow">ENGLISH VOCABULARY</p><h2>架构英语高频词卡</h2><small>已熟练 {mastered}/{words.length} · 本次已背 {done} 词</small></div>
      <div className="btn-row">
        <div className="segmented small"><button type="button" className={dir === "en2zh" ? "active" : ""} onClick={() => { setDir("en2zh"); setRevealed(false); }}>英 → 中</button><button type="button" className={dir === "zh2en" ? "active" : ""} onClick={() => { setDir("zh2en"); setRevealed(false); }}>中 → 英</button></div>
        <button type="button" className="btn btn-ghost" onClick={close}>收起</button>
      </div>
    </header>
    {!card ? <p className="muted">正在加载词表…</p> : <>
      <div className={`flashcard ${revealed ? "flipped" : ""}`}>
        <span className="tag">官方教程术语 #{card.no}</span>
        <h3>{dir === "en2zh" ? card.en : card.zh}</h3>
        {revealed ? <div className="flash-answer"><p>{dir === "en2zh" ? card.zh : card.en}</p></div> : <p className="muted">先在脑子里说出对应翻译，再翻开。</p>}
      </div>
      {revealed
        ? <div className="rate-row center"><button type="button" onClick={() => rate(1)}>😣 不认识<small>明天再见</small></button><button type="button" onClick={() => rate(2)}>🤔 有印象<small>3 天后</small></button><button type="button" onClick={() => rate(3)}>😎 很熟练<small>7 天后</small></button></div>
        : <div className="btn-row center"><button type="button" className="btn btn-primary btn-lg" onClick={() => setRevealed(true)}>翻开释义</button></div>}
    </>}
  </section>;
}
