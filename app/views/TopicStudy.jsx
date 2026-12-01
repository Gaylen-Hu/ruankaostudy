import { useEffect, useMemo, useState } from "react";
import { PATH_ORDER, findTopic } from "../lib/learning-model.js";
import { loadLesson, loadTopicItems } from "../lib/data.js";
import { putRecord, stores } from "../study-db";
import { Bar, FreqDots, Highlight, RichText, StatusBadge, accuracyTone, pct } from "../components/ui.jsx";
import LessonReader from "../components/LessonReader.jsx";

const nowIso = () => new Date().toISOString();

function splitCue(text) {
  const match = String(text).match(/^(.{2,24}?)[：:](.+)$/);
  return match ? { cue: match[1], answer: match[2].trim() } : null;
}

export default function TopicStudy({ app, topicId }) {
  const topic = findTopic(topicId);
  const [step, setStep] = useState(0);
  const [lesson, setLesson] = useState(undefined);
  const [tab, setTab] = useState(null);
  useEffect(() => {
    let alive = true;
    setLesson(undefined);
    loadLesson(topicId).then((data) => { if (alive) setLesson(data); });
    if (topic) {
      putRecord(stores.contentState, { id: `recent-reading:lesson:${topic.id}`, kind: "recent-reading", targetId: `lesson:${topic.id}`, topicId: topic.id, chapterId: topic.chapterId, title: topic.name, sourceTitle: topic.chapterName, isLesson: true, updatedAt: nowIso() }).then(app.refresh).catch(() => {});
    }
    return () => { alive = false; };
  }, [topicId]);
  if (!topic) return <div className="page"><p>没有找到这个主题。</p><button className="btn btn-soft" type="button" onClick={() => app.navigate({ view: "framework" })}>返回知识地图</button></div>;
  const unit = app.summary?.teachingUnits?.[topicId];
  const summary = app.summary?.topicSummaries?.[topicId];
  const stats = app.topicStats.get(topicId);
  const position = PATH_ORDER.indexOf(topicId);
  const prevTopic = position > 0 ? findTopic(PATH_ORDER[position - 1]) : null;
  const nextTopic = position >= 0 && position < PATH_ORDER.length - 1 ? findTopic(PATH_ORDER[position + 1]) : null;
  const steps = topic.review || !unit ? [{ id: "practice", label: "练题" }] : [
    { id: "understand", label: "理解" }, { id: "remember", label: "记住" }, { id: "traps", label: "避坑" }, { id: "recall", label: "自测" },
  ];
  const current = steps[step]?.id;
  const activeTab = tab || (lesson ? "lesson" : lesson === null ? (topic.review || !unit ? "practice" : "review") : "loading");
  const pathIndex = PATH_ORDER.indexOf(topicId);
  const practiceNow = (count = 5) => {
    if (lesson && !stats?.studied && !window.confirm(`建议先学完讲义（约 ${lesson.minutes} 分钟）再做题，正确率和记忆效果都会更好。\n\n仍然直接做题吗？`)) { setTab("lesson"); return; }
    app.launch("topic", topic.id, count);
  };
  const isCase = topic.kind === "case";
  const isGuide = topic.kind === "guide";
  const hasMcq = (stats?.total || 0) > 0;
  const tabs = [
    lesson && { id: "lesson", label: "📖 讲义", hint: `${lesson.minutes} 分钟` },
    unit && !topic.review && !topic.extra && { id: "review", label: "🧠 速记复习", hint: "要点 · 易错 · 自测" },
    hasMcq && { id: "practice", label: "✍️ 真题练习", hint: `${stats?.total || 0} 题` },
    isCase && { id: "case-practice", label: "📋 练对应案例题", hint: "分小问作答与对照" },
  ].filter(Boolean);
  const goPractice = () => {
    if (isCase) app.navigate({ view: "output", tab: "cases", topic: topic.id });
    else if (hasMcq) app.launch("topic", topic.id, 5);
    else if (topic.chapterId) app.launch("chapter", topic.chapterId, topic.chapterName, 10);
    else app.navigate({ view: "framework" });
  };

  return <div className="page topic-page">
    <nav className="breadcrumb"><button type="button" onClick={() => app.navigate({ view: "framework" })}>知识地图</button><span>›</span><span>{topic.chapterName}</span>{pathIndex >= 0 && <><span>·</span><span>学习路线第 {pathIndex + 1} 课</span></>}</nav>
    <header className="topic-hero">
      <div>
        <div className="topic-tags">
          {!topic.extra && <StatusBadge status={stats?.status} />}
          {topic.kind === "case" ? <span className="tag tag-case">案例专题 · 下午高频</span> : topic.kind === "guide" ? <span className="tag tag-guide">备考导学</span> : topic.kind === "specialty" ? <span className="tag tag-specialty">专题强化</span> : <FreqDots real={stats?.real || 0} />}
          {stats?.studied && <span className="tag">📖 已学完</span>}
        </div>
        <h1>{topic.name}</h1>
        <p className="page-lead">{unit?.learningGoal || topic.objective}</p>
      </div>
      <div className="topic-score">
        {hasMcq ? <>
          <div><strong className={`tone-${accuracyTone(stats?.accuracy)}`}>{pct(stats?.accuracy)}</strong><span>正确率</span></div>
          <div><strong>{stats?.answered || 0}<small>/{stats?.total || 0}</small></strong><span>已做题</span></div>
          <div><strong className={stats?.wrong ? "tone-bad" : ""}>{stats?.wrong || 0}</strong><span>错题</span></div>
        </> : <>
          <div><strong>{lesson?.sections?.length || "—"}</strong><span>小节</span></div>
          <div><strong>{lesson?.minutes || "—"}</strong><span>分钟</span></div>
          <div><strong>{stats?.studied ? "已学" : "未学"}</strong><span>状态</span></div>
        </>}
      </div>
    </header>

    <div className="topic-tabs" role="tablist">{tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={activeTab === item.id} className={activeTab === item.id ? "active" : ""} onClick={() => item.id === "case-practice" ? app.navigate({ view: "output", tab: "cases", topic: topic.id }) : setTab(item.id)}><strong>{item.label}</strong><small>{item.hint}</small></button>)}</div>

    {activeTab === "loading" && <div className="study-panel"><p className="muted">正在加载讲义…</p></div>}
    {activeTab === "lesson" && lesson && <LessonReader app={app} topic={topic} lesson={lesson} stats={stats} onPractice={goPractice} practiceLabel={isCase ? "去练对应案例真题 →" : isGuide ? "返回课程目录 →" : null} />}
    {activeTab === "practice" && <section className="study-panel"><PracticeStep app={app} topic={topic} stats={stats} lesson={lesson} onPractice={practiceNow} onLesson={() => setTab("lesson")} /></section>}
    {activeTab === "review" && <>
      <ol className="stepper">{steps.map((item, index) => <li key={item.id} className={index === step ? "active" : index < step ? "passed" : ""}><button type="button" onClick={() => setStep(index)}><span>{index < step ? "✓" : index + 1}</span>{item.label}</button></li>)}</ol>
      <section className="study-panel">
        {current === "understand" && <UnderstandStep unit={unit} summary={summary} topic={topic} />}
        {current === "remember" && <RememberStep unit={unit} summary={summary} />}
        {current === "traps" && <TrapsStep unit={unit} summary={summary} />}
        {current === "recall" && <RecallStep app={app} topic={topic} unit={unit} summary={summary} />}
      </section>
      <footer className="step-nav">
        <button className="btn btn-ghost" type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>← 上一步</button>
        <span>{step + 1} / {steps.length}</span>
        {step < steps.length - 1
          ? <button className="btn btn-primary" type="button" onClick={() => { setStep(step + 1); window.scrollTo({ top: 0 }); }}>下一步：{steps[step + 1].label} →</button>
          : <button className="btn btn-primary" type="button" onClick={() => setTab("practice")}>去做真题 →</button>}
      </footer>
    </>}

    {!topic.extra && <Materials app={app} topicId={topicId} />}

    <nav className="topic-pager">
      {prevTopic ? <button type="button" onClick={() => app.openTopic(prevTopic.id)}><small>上一课</small><strong>← {prevTopic.name}</strong></button> : <span />}
      {nextTopic ? <button type="button" onClick={() => app.openTopic(nextTopic.id)}><small>下一课</small><strong>{nextTopic.name} →</strong></button> : <span />}
    </nav>
  </div>;
}

function UnderstandStep({ unit, summary, topic }) {
  return <div className="step-understand">
    <div className="concept-card"><span>一句话理解</span><p>{unit?.concept || summary?.definition || topic.objective}</p></div>
    <div className="two-col">
      <div className="info-card"><span>🎯 考试中怎么用</span><p>{unit?.examUse || "先理解概念，再通过题目检验能否正确调用。"}</p></div>
      {(unit?.workedExample || summary?.example) && <div className="info-card example"><span>💡 举个例子</span><RichText text={unit?.workedExample || summary?.example} /></div>}
    </div>
    <div className="study-tip"><strong>学习方法</strong>{(unit?.studySequence || []).map((item, index) => <span key={item}><i>{index + 1}</i>{item}</span>)}</div>
  </div>;
}

function RememberStep({ unit, summary }) {
  const points = unit?.corePoints || (summary?.mustRemember || []).map((text, index) => ({ id: index, mode: "understand", label: "需理解", text }));
  const [revealed, setRevealed] = useState(new Set());
  const clozeCount = points.filter((point) => point.mode === "remember" && splitCue(point.text)).length;
  const toggle = (id) => setRevealed((set) => { const next = new Set(set); next.has(id) ? next.delete(id) : next.add(id); return next; });
  return <div>
    <div className="step-intro"><p>不是所有内容都要死记。<b className="mode-remember">需记忆</b> 的先遮住回想再翻开；<b className="mode-understand">需理解</b> 的用自己的话讲一遍；<b className="mode-apply">需会用</b> 的想想题目里怎么出现。</p>
      {clozeCount > 0 && <button type="button" className="btn btn-soft btn-sm" onClick={() => setRevealed(revealed.size ? new Set() : new Set(points.map((p) => p.id)))}>{revealed.size ? "全部遮住" : "全部翻开"}</button>}</div>
    <div className="point-grid">{points.map((point, index) => {
      const cloze = point.mode === "remember" ? splitCue(point.text) : null;
      const open = revealed.has(point.id);
      return <article key={point.id} className={`point-card mode-${point.mode} ${cloze ? "cloze" : ""} ${open ? "open" : ""}`}>
        <header><span className={`mode-tag mode-${point.mode}`}>{point.label}</span><em>{String(index + 1).padStart(2, "0")}</em></header>
        {cloze ? <button type="button" className="cloze-body" onClick={() => toggle(point.id)}><strong>{cloze.cue}：</strong>{open ? <span className="cloze-answer">{cloze.answer}</span> : <span className="cloze-mask">先回想，再点击翻开</span>}</button> : <h4>{point.text}</h4>}
        {point.practice && <small>{point.practice}</small>}
      </article>;
    })}</div>
  </div>;
}

function TrapsStep({ unit, summary }) {
  const traps = unit?.misconceptions?.length ? unit.misconceptions : summary?.traps || [];
  return <div>
    <div className="step-intro"><p>这些是出题人最爱设的“坑”。读完后试着说出：<b>为什么容易错？正确的判断依据是什么？</b></p></div>
    <div className="trap-list">{traps.length ? traps.map((text, index) => <article key={index}><span>⚠️ 易错 {index + 1}</span><p>{text}</p></article>) : <p className="muted">这个主题暂未整理易错点，做题时遇到的错题会自动帮你积累。</p>}</div>
  </div>;
}

function RecallStep({ app, topic, unit, summary }) {
  const prompts = unit?.retrievalPrompts || [];
  const records = new Map(app.contentState.filter((item) => item.kind === "recall" && String(item.targetId).startsWith(`${topic.id}:`)).map((item) => [item.targetId, item]));
  const [answers, setAnswers] = useState({});
  const [showRef, setShowRef] = useState(false);
  const rate = async (index, score) => {
    const targetId = `${topic.id}:p${index}`;
    const reviewedAt = nowIso();
    const due = new Date(); due.setDate(due.getDate() + (score === 1 ? 1 : score === 2 ? 3 : 7));
    await putRecord(stores.contentState, { id: `recall:${targetId}`, kind: "recall", targetId, topicId: topic.id, chapterId: topic.chapterId, score, response: answers[index] || "", reviewedAt, dueAt: due.toISOString(), updatedAt: reviewedAt });
    await app.refresh();
  };
  return <div>
    <div className="step-intro"><p>合上资料，<b>先自己回答</b>再对照。研究表明，主动回忆比反复阅读的记忆效果高出约一倍。</p></div>
    <div className="recall-list">{prompts.map((prompt, index) => {
      const record = records.get(`${topic.id}:p${index}`);
      return <article key={prompt} className={record ? "rated" : ""}>
        <header><span>自测 {index + 1}</span>{record && <em>{["", "需要再看", "基本掌握", "很熟练"][record.score]} ✓</em>}</header>
        <p>{prompt}</p>
        <textarea placeholder="写下关键词即可，不必完整（可选）" value={answers[index] ?? record?.response ?? ""} onChange={(event) => setAnswers({ ...answers, [index]: event.target.value })} />
        <div className="rate-row"><span>我答得怎么样？</span><button type="button" className={record?.score === 1 ? "active" : ""} onClick={() => rate(index, 1)}>😣 没想起来</button><button type="button" className={record?.score === 2 ? "active" : ""} onClick={() => rate(index, 2)}>🤔 模糊</button><button type="button" className={record?.score === 3 ? "active" : ""} onClick={() => rate(index, 3)}>😎 很清楚</button></div>
      </article>;
    })}</div>
    <button type="button" className="btn btn-soft" onClick={() => setShowRef(!showRef)}>{showRef ? "收起参考要点" : "查看参考要点"}</button>
    {showRef && <div className="ref-box"><p><b>概念：</b>{unit?.concept || summary?.definition}</p><ul>{(summary?.mustRemember || []).map((text) => <li key={text}>{text}</li>)}</ul></div>}
  </div>;
}

function PracticeStep({ app, topic, stats, lesson, onPractice, onLesson }) {
  const studied = stats?.studied;
  return <div className="step-practice">
    {lesson && !studied && <div className="learn-first"><span>📖</span><div><strong>还没学这一课？</strong><p>新手建议先花 {lesson.minutes} 分钟读完讲义（每节都有小测验），再来做真题，正确率和记忆效果都会高很多。</p></div><button type="button" className="btn btn-primary" onClick={onLesson}>先去学讲义</button></div>}
    <div className="practice-hero">
      <div>
        <h3>{topic.review ? "章节综合练习" : "学完马上练，检验是否真的会用"}</h3>
        <p className="muted">{stats?.total ? `本主题共 ${stats.total} 道题，其中真题 ${stats.real} 道。系统会优先出你没做过和做错的题。` : "这个主题暂时没有对应题目，可以去做本章综合题。"}</p>
        <div className="btn-row">
          {stats?.total > 0 && <button type="button" className={`btn ${lesson && !studied ? "btn-soft" : "btn-primary"}`} onClick={() => onPractice(5)}>做 5 道检验题</button>}
          {stats?.total > 5 && <button type="button" className="btn btn-soft" onClick={() => onPractice(10)}>练 10 题</button>}
          {stats?.wrong > 0 && <button type="button" className="btn btn-soft" onClick={() => app.launch("wrong", topic.id)}>重做 {stats.wrong} 道错题</button>}
          {!stats?.total && <button type="button" className="btn btn-soft" onClick={() => app.openTopic(`chapter-${topic.chapterId}-review`)}>去本章综合题</button>}
        </div>
      </div>
      {stats?.answered > 0 && <div className="mini-stat"><span>当前掌握</span><StatusBadge status={stats.status} /><Bar value={stats.accuracy} tone={accuracyTone(stats.accuracy)} /><small>{stats.correct}/{stats.answered} 正确</small></div>}
    </div>
    {!topic.review && <div className={`complete-box ${studied ? "done" : ""}`}>
      {studied
        ? <><strong>📖 你已学完这个主题</strong><span>之后会按遗忘曲线安排复习题。想再巩固？切到“速记复习”过一遍要点。</span></>
        : <><div><strong>学完了吗？</strong><span>标记后计入学习路线进度并获得 30 经验值。</span></div><button type="button" className="btn btn-primary" onClick={() => app.markTopicComplete(topic)}>✓ 我已学完本主题</button></>}
    </div>}
  </div>;
}

function Materials({ app, topicId }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(20);
  const count = app.summary?.topicSummaries?.[topicId]?.itemCount;
  useEffect(() => {
    if (!open || items) return;
    loadTopicItems(topicId).then((rows) => setItems([...rows].sort((a, b) => a.sourceRank - b.sourceRank))).catch((issue) => setError(issue.message));
  }, [open, topicId]);
  const matched = useMemo(() => (items || []).filter((item) => !query.trim() || `${item.title} ${item.content}`.toLowerCase().includes(query.trim().toLowerCase())), [items, query]);
  return <details className="materials" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary><span>📚 原始资料与讲义{count ? `（${count} 条）` : ""}</span><small>想深入了解时再展开，按需阅读即可</small></summary>
    {error && <div className="load-error">资料加载失败：{error}</div>}
    {!items && !error && open && <p className="muted">正在加载资料…</p>}
    {items && <>
      <input className="search-input" type="search" placeholder="在本主题资料中搜索" value={query} onChange={(event) => { setQuery(event.target.value); setVisible(20); }} />
      <div className="material-list">{matched.slice(0, visible).map((item) => <article key={item.id}>
        <span className="tag">{item.sources?.some((source) => source.sourceKey === "learning_plan") ? "计划讲义" : item.type === "question" ? "题目解析" : item.learningLayer}</span>
        <h4><Highlight text={item.title} query={query} /></h4>
        <p><Highlight text={item.content.slice(0, 160)} query={query} />{item.content.length > 160 ? "…" : ""}</p>
        <button type="button" className="link-btn" onClick={() => app.openReader(item)}>阅读全文 ›</button>
      </article>)}</div>
      {visible < matched.length && <button type="button" className="btn btn-ghost btn-block" onClick={() => setVisible(visible + 20)}>加载更多（剩余 {matched.length - visible} 条）</button>}
      {!matched.length && <p className="muted">没有匹配的资料。</p>}
    </>}
  </details>;
}
