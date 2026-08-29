"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { essayTopics, recallDeck } from "./study-data";
import { knowledgeFramework as chapters } from "./knowledge-framework";
import { addEvent, getAll, migrateLegacyState, putRecord, removeRecord, stores, toggleContentState } from "./study-db";

const views = [
  { id: "today", short: "今日", label: "今日学习" },
  { id: "framework", short: "框架", label: "知识框架" },
  { id: "review", short: "复习", label: "复习中心" },
  { id: "output", short: "输出", label: "输出训练" },
];
const validViews = new Set(views.map((item) => item.id));
const nowIso = () => new Date().toISOString();
const dateKey = (value = new Date()) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const utcDateNumber = (value) => { const [year, month, day] = value.split("-").map(Number); return Date.UTC(year, month - 1, day); };

function readRoute() {
  const params = new URLSearchParams(window.location.search);
  const view = validViews.has(params.get("view")) ? params.get("view") : "today";
  return { view, chapter: Number(params.get("chapter")) || 3, topic: params.get("topic") || "" };
}

function updateRoute(next, replace = false) {
  const route = { ...readRoute(), ...next };
  const params = new URLSearchParams({ view: route.view });
  if (route.view === "framework") {
    params.set("chapter", String(route.chapter || 3));
    if (route.topic) params.set("topic", route.topic);
  }
  window.history[replace ? "replaceState" : "pushState"]({}, "", `?${params}`);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export default function Home() {
  const [route, setRoute] = useState(() => readRoute());
  const [materials, setMaterials] = useState(null);
  const [bank, setBank] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [contentState, setContentState] = useState([]);
  const [events, setEvents] = useState([]);
  const [notice, setNotice] = useState("");
  const [readerItem, setReaderItem] = useState(null);

  const refreshProgress = async () => {
    const [nextAttempts, nextContent, nextEvents] = await Promise.all([getAll(stores.attempts), getAll(stores.contentState), getAll(stores.learningEvents)]);
    setAttempts(nextAttempts); setContentState(nextContent); setEvents(nextEvents);
  };

  useEffect(() => {
    const onRoute = () => { setRoute(readRoute()); window.scrollTo({ top: 0, behavior: "auto" }); };
    window.addEventListener("popstate", onRoute);
    if (!window.location.search) updateRoute({ view: "today" }, true);
    return () => window.removeEventListener("popstate", onRoute);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch("/data/study-content.json?v=teaching-v4", { cache: "no-store" }).then((response) => response.json()),
      fetch("/practice/data/bank.json?v=framework-v1", { cache: "no-store" }).then((response) => response.json()),
      migrateLegacyState().then(refreshProgress),
    ]).then(([study, questions]) => { setMaterials(study); setBank(questions); })
      .catch((error) => setNotice(`本地数据加载失败：${error.message}`));
  }, []);

  const openPractice = (options = {}) => {
    const params = new URLSearchParams({ view: options.view || "practice", mode: options.mode || "continue" });
    if (options.chapter) params.set("chapter", String(options.chapter));
    if (options.topic) params.set("topic", options.topic);
    window.location.href = `/practice/index.html?${params}`;
  };
  const showNotice = (message) => { setNotice(message); window.setTimeout(() => setNotice(""), 2400); };

  return <div className="study-shell">
    <aside className="side-rail">
      <button className="brand" type="button" onClick={() => updateRoute({ view: "today" })}><span className="brand-mark">A</span><span><strong>架构师研习所</strong><small>系统架构设计师</small></span></button>
      <nav className="side-nav" aria-label="学习工作区">{views.map((item) => <button key={item.id} className={route.view === item.id ? "active" : ""} type="button" onClick={() => updateRoute({ view: item.id })}><span>{item.short}</span>{item.label}</button>)}<button type="button" onClick={() => openPractice()}><span>题库</span>题库训练</button></nav>
      <div className="side-note"><span>本地学习空间</span><strong>所有进度保存在本机</strong><p>阅读、回忆和作答已统一记录。</p></div>
    </aside>
    <main className="workspace">
      <header className="topbar"><div><p>2026 SYSTEM ARCHITECT</p><strong>{views.find((item) => item.id === route.view)?.label}</strong></div><div className="topbar-actions"><span className="local-state"><i /> 本地进度已开启</span><span className="avatar-button">HX</span></div></header>
      {route.view === "today" && <TodayWorkspace materials={materials} bank={bank} attempts={attempts} contentState={contentState} events={events} openPractice={openPractice} openView={updateRoute} />}
      {route.view === "framework" && <FrameworkWorkspace route={route} materials={materials} bank={bank} attempts={attempts} contentState={contentState} refresh={refreshProgress} openPractice={openPractice} openView={updateRoute} openReader={setReaderItem} showNotice={showNotice} />}
      {route.view === "review" && <ReviewWorkspace materials={materials} attempts={attempts} contentState={contentState} refresh={refreshProgress} openView={updateRoute} openPractice={openPractice} openReader={setReaderItem} />}
      {route.view === "output" && <OutputWorkspace bank={bank} openPractice={openPractice} showNotice={showNotice} />}
      <footer className="site-footer"><p>本地学习空间 · 原始资料、被过滤的缺图题与来源页码均保留。</p><span>{materials ? `${materials.manifest.pageCount} 页 · ${materials.items?.length || 0} 条语义内容` : "正在建立学习索引"}</span></footer>
    </main>
    <nav className="mobile-nav" aria-label="移动端导航">{views.map((item) => <button key={item.id} className={route.view === item.id ? "active" : ""} type="button" onClick={() => updateRoute({ view: item.id })}><span>{item.short}</span></button>)}<button type="button" onClick={() => openPractice()}><span>题库</span></button></nav>
    {readerItem && <ReaderModal item={readerItem} contentState={contentState} refresh={refreshProgress} close={() => setReaderItem(null)} showNotice={showNotice} />}
    {notice && <div className="toast" role="status">{notice}</div>}
  </div>;
}

function TodayWorkspace({ materials, bank, attempts, contentState, events, openPractice, openView }) {
  const latest = latestAttempts(attempts);
  const todayEvents = events.filter((event) => dateKey(event.occurredAt) === dateKey());
  const recent = contentState.filter((item) => item.kind === "recent-reading").sort(byUpdated)[0];
  const mastery = buildMastery(materials, bank, attempts, contentState);
  const weak = mastery.filter((item) => item.answered >= 3).sort((a, b) => a.accuracy - b.accuracy)[0] || mastery[2];
  const tasks = [
    { id: "read", done: todayEvents.some((event) => event.type === "reading-complete"), title: "完成一次主题阅读", detail: "从定义、必背点和易错点开始", action: () => openView({ view: "framework", chapter: weak?.chapterId || 3 }) },
    { id: "quiz", done: todayEvents.some((event) => event.type === "question-attempt") || [...latest.values()].some((item) => dateKey(item.answeredAt) === dateKey()), title: "完成章节真题训练", detail: `${weak?.name || "软件架构设计"} · 建议 20 道`, action: () => openPractice({ mode: "special", chapter: weak?.chapterId || 3 }) },
    { id: "recall", done: todayEvents.some((event) => event.type === "recall"), title: "完成一次主动回忆", detail: "先回答，再查看参考答案", action: () => openView({ view: "review" }) },
  ];
  const autoMastered = mastery.filter((item) => item.autoMet).length;
  const plan = materials?.learningPlan;
  const currentPlanDay = plan ? Math.max(1, Math.min(plan.totalDays, Math.floor((utcDateNumber(dateKey()) - utcDateNumber(plan.startDate)) / 86400000) + 1)) : 1;
  const [selectedPlanDay, setSelectedPlanDay] = useState(null);
  const planDayNumber = selectedPlanDay || currentPlanDay;
  const planDay = plan?.days?.find((item) => item.day === planDayNumber);
  const planChapter = chapters.find((item) => item.id === planDay?.chapterId);
  const planTopic = planChapter?.topics.find((item) => item.id === planDay?.topicId);
  const planDate = plan ? new Date(`${plan.startDate}T00:00:00`) : null;
  if (planDate) planDate.setDate(planDate.getDate() + planDayNumber - 1);
  const openPlanTopic = () => openView({ view: "framework", chapter: planDay?.chapterId || 3, topic: planTopic?.id || "" });
  const practicePlanTopic = () => openPractice({ mode: "special", chapter: planDay?.chapterId || 3, ...(planTopic ? { topic: planTopic.id } : {}) });
  return <>
    <section className="dashboard-hero"><div className="hero-copy"><p className="kicker">今日学习 · 真实进度</p><h1>把架构知识，<br className="hero-break" />练成考场上的答案。</h1><p className="hero-lead">阅读、主动回忆和题库表现现在汇总到同一条学习路线。</p><div className="hero-actions"><button className="primary-button" type="button" onClick={() => recent ? openView({ view: "framework", chapter: recent.chapterId, topic: recent.topicId }) : openPractice()}>继续上次学习 <span>→</span></button><span>{recent ? "返回最近阅读主题" : "从第一道未做题继续"}</span></div></div><div className="today-card"><div className="today-head"><div><span>今日任务</span><strong>{tasks.filter((item) => item.done).length} / 3</strong></div><small>由真实学习行为自动完成</small></div><div className="task-list">{tasks.map((task, index) => <article className={task.done ? "task-done" : ""} key={task.id}><span className="task-check">{task.done ? "✓" : `0${index + 1}`}</span><button className="task-main" type="button" onClick={task.action}><span className="task-copy"><strong>{task.title}</strong><small>{task.detail}</small></span><span className="task-meta">→</span></button></article>)}</div></div></section>
    <section className="metric-row"><div><strong>{bank?.choices?.length || "—"}</strong><span>可作答选择题</span></div><div><strong>{latest.size}</strong><span>已做不同题</span></div><div><strong>{autoMastered}</strong><span>自动达标章节</span></div><div><strong>{materials?.manifest?.sourceCount || 13}</strong><span>资料来源</span></div></section>
    {planDay && <section className="learning-plan-panel"><header><div><p className="kicker">YOUR 60-DAY PLAN</p><h2>第 {planDay.day} 天 · {planDay.phase}</h2></div><div className="plan-navigation"><button type="button" aria-label="上一天" disabled={planDayNumber <= 1} onClick={() => setSelectedPlanDay(Math.max(1, planDayNumber - 1))}>←</button><button type="button" onClick={() => setSelectedPlanDay(null)}>回到今天</button><button type="button" aria-label="下一天" disabled={planDayNumber >= plan.totalDays} onClick={() => setSelectedPlanDay(Math.min(plan.totalDays, planDayNumber + 1))}>→</button></div></header><div className="plan-progress"><i><em style={{ width: `${planDay.day / plan.totalDays * 100}%` }} /></i><span>{planDate?.toLocaleDateString("zh-CN", { month: "long", day: "numeric" })} · Day {planDay.day} / {plan.totalDays}</span></div><div className="plan-body"><div><span>{planChapter?.name || "综合复盘"}{planTopic ? ` · ${planTopic.name}` : " · 章节综合"}</span><h3>{planDay.title.replace(/^第\s*\d+\s*天[：:]?\s*/, "")}</h3><p>当天按“阅读讲义 → 完成自测 → 形成输出”闭环学习；详细讲义已经归入对应知识主题。</p></div><ol><li><strong>阅读</strong><span>{planDay.sectionCount} 个讲义模块</span></li><li><strong>训练</strong><span>{planDay.selfTest[0] || "完成对应主题专项题"}</span></li><li><strong>输出</strong><span>{planDay.outputs[0] || "写下结论、易错点和复盘"}</span></li></ol></div><footer><button className="primary-button" type="button" onClick={openPlanTopic}>学习本日内容 →</button><button type="button" onClick={practicePlanTopic}>练习对应题目</button></footer></section>}
    <section className="dashboard-grid"><article className="progress-panel"><SectionHead kicker="LEARNING PULSE" title="学习概况" extra={`${autoMastered} / 13 自动达标`} /><div className="mastery-overview">{mastery.map((item) => <button type="button" key={item.chapterId} onClick={() => openView({ view: "framework", chapter: item.chapterId })}><span>{String(item.chapterId).padStart(2, "0")}</span><strong>{item.name}</strong><i><em style={{ width: `${item.score}%` }} /></i><small>{item.score}% {item.manual ? "· 手动确认" : item.autoMet ? "· 自动达标" : ""}</small></button>)}</div></article><article className="weakness-panel"><SectionHead kicker="NEXT BEST ACTION" title="当前薄弱点" extra="动态计算" /><h3>{weak?.name || "先从架构设计开始"}</h3><p>{weak?.answered ? `已做 ${weak.answered} 道，正确率 ${Math.round(weak.accuracy * 100)}%。` : "尚未形成足够的作答记录。"} 建议先补主题阅读，再做章节专项。</p><button className="primary-button" type="button" onClick={() => openView({ view: "framework", chapter: weak?.chapterId || 3 })}>进入本章路线 →</button></article></section>
  </>;
}

function FrameworkWorkspace({ route, materials, bank, attempts, contentState, refresh, openPractice, openView, openReader, showNotice }) {
  const activeChapter = chapters.find((item) => item.id === route.chapter) || chapters[2];
  const chapterStats = materials?.chapters?.find((item) => item.chapterId === activeChapter.id);
  const activeTopic = activeChapter.topics.find((item) => item.id === route.topic) || activeChapter.topics[0];
  const topicSummary = materials?.topicSummaries?.[activeTopic.id];
  const teachingUnit = materials?.teachingUnits?.[activeTopic.id];
  const items = (materials?.items || []).filter((item) => item.topicId === activeTopic.id).sort((a, b) => a.sourceRank - b.sourceRank);
  const topicQuestions = (bank?.choices || []).filter((item) => item.topicId === activeTopic.id);
  const latest = latestAttempts(attempts);
  const answered = topicQuestions.map((item) => latest.get(item.id)).filter(Boolean);
  const savedIds = new Set(contentState.filter((item) => item.kind === "material-bookmark").map((item) => item.targetId));
  const manual = contentState.some((item) => item.kind === "manual-mastery" && Number(item.chapterId || item.targetId) === activeChapter.id);
  const [query, setQuery] = useState("");
  const activeTopicRef = useRef(null);
  useEffect(() => {
    if (window.matchMedia("(max-width: 720px)").matches) activeTopicRef.current?.scrollIntoView({ block: "nearest", inline: "center", behavior: "auto" });
  }, [activeTopic.id]);
  const visibleItems = items.filter((item) => !query.trim() || `${item.title} ${item.content}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 24);
  const markManual = async () => {
    const key = `manual-mastery:${activeChapter.id}`;
    if (manual) await removeRecord(stores.contentState, key); else await putRecord(stores.contentState, { id: key, kind: "manual-mastery", targetId: String(activeChapter.id), chapterId: activeChapter.id, updatedAt: nowIso() });
    await refresh(); showNotice(manual ? "已取消手动确认" : "已标记为手动确认掌握");
  };
  return <>
    <section className="workspace-intro"><div><p className="kicker">UNIFIED KNOWLEDGE FRAMEWORK</p><h1>十三章，五十二个主题。</h1><p>每个主题先看考点摘要，再按需展开来源资料；章节与题库使用同一套标识。</p></div><div className="intro-stat"><strong>{materials?.manifest?.pageCount || "—"}</strong><span>页资料已归档</span></div></section>
    <div className="chapter-strip" aria-label="章节列表">{chapters.map((chapter) => <button className={chapter.id === activeChapter.id ? "active" : ""} type="button" key={chapter.id} onClick={() => openView({ view: "framework", chapter: chapter.id, topic: chapter.topics[0].id })}><span>{String(chapter.id).padStart(2, "0")}</span><strong>{chapter.name}</strong><small>{materials?.chapters?.find((item) => item.chapterId === chapter.id)?.pageCount || 0} 页</small></button>)}</div>
    <section className="framework-layout"><aside className="topic-rail"><div><p>CHAPTER {String(activeChapter.id).padStart(2, "0")}</p><h2>{activeChapter.name}</h2><span>{activeChapter.priority}章节 · {chapterStats?.pageCount || 0} 页</span></div>{activeChapter.topics.map((topic, index) => <button ref={topic.id === activeTopic.id ? activeTopicRef : null} className={topic.id === activeTopic.id ? "active" : ""} type="button" key={topic.id} onClick={() => openView({ view: "framework", chapter: activeChapter.id, topic: topic.id })}><em>{String(index + 1).padStart(2, "0")}</em><span><strong>{topic.name}</strong><small>{topic.objective}</small></span></button>)}<div className="topic-rail-actions"><button type="button" onClick={() => openPractice({ mode: "special", chapter: activeChapter.id })}>做本章题目</button><button type="button" onClick={markManual}>{manual ? "取消手动确认" : "手动确认掌握"}</button></div></aside>
      <article className="topic-page"><header className="topic-heading"><div><p>{activeChapter.name} · 主题 {activeChapter.topics.indexOf(activeTopic) + 1}</p><h2>{activeTopic.name}</h2><span>{activeTopic.objective}</span></div><button className="primary-button" type="button" onClick={() => openPractice({ mode: "special", chapter: activeChapter.id, topic: activeTopic.id })}>练习本主题 · {topicQuestions.length} 题</button></header>
        <div className="topic-stats"><span><strong>{topicSummary?.itemCount || items.length}</strong> 条资料</span><span><strong>{answered.length}</strong> 道已做</span><span><strong>{answered.filter((item) => !item.correct).length}</strong> 道错题</span><span><strong>{answered.length ? Math.round(answered.filter((item) => item.correct).length / answered.length * 100) : 0}%</strong> 正确率</span></div>
        <TopicSection number="01" title="学习目标"><div className="learning-objective"><div><span>学完要做到</span><strong>{teachingUnit?.learningGoal || activeTopic.objective}</strong><p>{teachingUnit?.concept || topicSummary?.definition || activeTopic.objective}</p></div><aside><span>考试中怎么用</span><p>{teachingUnit?.examUse || "先理解概念，再通过题目检验能否正确调用。"}</p></aside></div><div className="study-sequence">{(teachingUnit?.studySequence || ["理解概念", "记住最小事实", "完成检索练习"]).map((step, index) => <span key={step}><i>{index + 1}</i>{step}</span>)}</div></TopicSection>
        <TopicSection number="02" title="核心知识"><p className="section-guidance">不是全部逐字背诵。请按卡片标记分别处理：事实和公式准确记忆，机制解释清楚，规则放进题目里使用。</p><div className="core-knowledge-list">{(teachingUnit?.corePoints || (topicSummary?.mustRemember || [activeTopic.objective]).map((text, index) => ({ id: index, label: "需理解", mode: "understand", text, why: "先理解含义，再用自己的话复述。", practice: "遮住答案后解释这条结论。" }))).map((point, index) => <article className={`knowledge-mode-${point.mode}`} key={point.id}><header><span>{point.label}</span><em>{String(index + 1).padStart(2, "0")}</em></header><h4><Highlight text={point.text} query={query} /></h4><p><strong>为什么学：</strong>{point.why}</p><small>{point.practice}</small></article>)}</div></TopicSection>
        <TopicSection number="03" title="易错点"><div className="trap-box">{(topicSummary?.traps?.length ? topicSummary.traps : ["先区分概念边界，再记忆适用场景和限制条件。"]).map((text, index) => <p key={index}><Highlight text={text} query={query} /></p>)}</div></TopicSection>
        {topicSummary?.example && <TopicSection number="04" title="示例"><div className="worked-example"><span>把概念放进答题场景</span><RichContent text={topicSummary.example} query={query} /></div></TopicSection>}
        <TopicSection number="05" title="主动回忆"><div className="retrieval-prompts">{(teachingUnit?.retrievalPrompts || []).map((prompt, index) => <article key={prompt}><span>自测 {index + 1}</span><p>{prompt}</p></article>)}</div></TopicSection>
        <TopicSection number="06" title="相关题"><div className="question-callout"><div><strong>{Math.max(0, topicQuestions.length - answered.length)} 道未做 · {answered.filter((item) => !item.correct).length} 道错题</strong><span>从当前主题直接进入对应题池，不混入其他章节。</span></div><button type="button" onClick={() => openPractice({ mode: "special", chapter: activeChapter.id, topic: activeTopic.id })}>开始练习 →</button></div></TopicSection>
        <TopicSection number="07" title="资料依据"><div className="topic-search"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="在本主题内搜索" aria-label="在本主题内搜索"/><span>{visibleItems.length} / {items.length}</span></div><div className="evidence-list">{visibleItems.length ? visibleItems.map((item) => <article key={item.id}><div><span>{item.sources.some((source) => source.sourceKey === "learning_plan") ? "60 天计划讲义" : item.type === "teaching" ? "标准教学卡" : item.type === "question" ? "题目解析" : item.learningLayer}</span>{item.quality === "low-ocr" && <em>原文识别质量较低</em>}</div><h3><Highlight text={item.title} query={query} /></h3><p><Highlight text={item.content.slice(0, 240)} query={query} /></p><footer><small>{item.sources.map((source) => `${source.sourceTitle} P${source.page}`).join(" · ")}</small><button type="button" onClick={() => openReader(item)}>阅读原文</button><button type="button" onClick={async () => { await toggleContentState("material-bookmark", item.id, { chapterId: item.chapterId, topicId: item.topicId }); await refresh(); }}>{savedIds.has(item.id) ? "取消收藏" : "收藏"}</button></footer></article>) : <div className="empty-state">没有匹配的资料条目。</div>}</div></TopicSection>
      </article></section>
  </>;
}

function ReviewWorkspace({ materials, attempts, contentState, refresh, openView, openPractice, openReader }) {
  const [recallIndex, setRecallIndex] = useState(0), [revealed, setRevealed] = useState(false);
  const deck = useMemo(() => {
    const generated = chapters.flatMap((chapter) => chapter.topics.flatMap((topic) => {
      const summary = materials?.topicSummaries?.[topic.id];
      if (!summary) return [];
      return [
        { id: `${topic.id}:definition`, chapterId: chapter.id, tag: `${chapter.name} · ${topic.name}`, prompt: `${topic.name}是什么？请用自己的话说明。`, hint: "先说定义，再说适用目标。", answer: summary.definition },
        { id: `${topic.id}:traps`, chapterId: chapter.id, tag: `${chapter.name} · 易错辨析`, prompt: `学习“${topic.name}”时最容易混淆什么？`, hint: "回忆边界、限制条件与常见误区。", answer: summary.traps.join("；") },
      ];
    }));
    return generated.length ? generated : recallDeck;
  }, [materials]);
  const card = deck[recallIndex % deck.length];
  const bookmarks = contentState.filter((item) => item.kind === "material-bookmark").sort(byUpdated);
  const recent = contentState.filter((item) => item.kind === "recent-reading").sort(byUpdated).slice(0, 8);
  const itemMap = new Map((materials?.items || []).map((item) => [item.id, item]));
  const latest = latestAttempts(attempts), wrong = [...latest.values()].filter((item) => !item.correct).length;
  const rate = async (score) => { await putRecord(stores.contentState, { id: `recall:${card.id}`, kind: "recall", targetId: card.id, chapterId: card.chapterId, score, reviewedAt: nowIso(), updatedAt: nowIso() }); await addEvent({ type: "recall", chapterId: card.chapterId, targetId: card.id }); await refresh(); setRevealed(false); setRecallIndex((value) => (value + 1) % deck.length); };
  const list = (records, empty) => records.length ? records.map((record) => { const item = itemMap.get(record.targetId); return item ? <button key={record.id} type="button" onClick={() => openReader(item)}><span>{item.title}</span><small>{item.sources[0]?.sourceTitle} P{item.sources[0]?.page}</small></button> : null; }) : <p className="empty-copy">{empty}</p>;
  return <><section className="workspace-intro"><div><p className="kicker">ACTIVE REVIEW</p><h1>把“看过”变成“能答出”。</h1><p>主动回忆、错题、收藏和最近阅读集中在一个工作区。</p></div><button className="primary-button" type="button" onClick={() => openPractice({ mode: "review" })}>复习到期题 →</button></section>
    <section className="review-grid"><article className="recall-card"><div className="recall-meta"><span>{card.tag}</span><small>{recallIndex + 1} / {deck.length}</small></div><h2>{card.prompt}</h2><p>提示：{card.hint}</p>{revealed ? <div className="recall-answer"><span>参考答案</span><strong>{card.answer}</strong><div><button onClick={() => rate(1)} type="button">模糊</button><button onClick={() => rate(2)} type="button">想起来了</button><button onClick={() => rate(3)} type="button">很熟练</button></div></div> : <button className="primary-button" type="button" onClick={() => setRevealed(true)}>显示答案</button>}</article><article className="review-summary"><SectionHead kicker="REVIEW QUEUE" title="复习队列" /><div><button type="button" onClick={() => openPractice({ mode: "review" })}><strong>{wrong}</strong><span>当前错题</span></button><button type="button" onClick={() => openPractice({ mode: "continue" })}><strong>{Math.max(0, 20 - [...latest.values()].filter((item) => dateKey(item.answeredAt) === dateKey()).length)}</strong><span>今日建议题量</span></button><button type="button" onClick={() => openView({ view: "framework" })}><strong>{bookmarks.length}</strong><span>资料收藏</span></button></div></article></section>
    <section className="library-grid"><article><SectionHead kicker="SAVED MATERIALS" title="资料收藏" extra={`${bookmarks.length} 条`} /><div className="compact-list">{list(bookmarks, "收藏主题资料后会出现在这里。")}</div></article><article><SectionHead kicker="RECENT READING" title="最近阅读" extra="继续上次学习" /><div className="compact-list">{list(recent, "阅读主题资料后会记录最近位置。")}</div></article></section></>;
}

function OutputWorkspace({ bank, openPractice, showNotice }) {
  const [topicId, setTopicId] = useState(essayTopics[0].id), [project, setProject] = useState(""), [system, setSystem] = useState("");
  const topic = essayTopics.find((item) => item.id === topicId) || essayTopics[0];
  const outline = `【题目】${topic.title}\n\n【项目背景】本人作为系统架构师参与${project || "某业务平台建设项目"}，系统主要建设${system || "核心业务与统一管理能力"}。\n\n【理论说明】围绕${topic.principles.join("、")}说明架构原理。\n\n【项目实践】\n${topic.measures.map((item, index) => `${index + 1}. ${item}：按“问题—决策—实施—效果”展开。`).join("\n")}\n\n【效果与复盘】${topic.effects.join("；")}。`;
  return <><section className="workspace-intro"><div><p className="kicker">STRUCTURED OUTPUT</p><h1>把知识组织成案例与论文答案。</h1><p>以项目情境为主线，形成“问题—决策—实施—效果”的可评分表达。</p></div><div className="output-actions"><button type="button" onClick={() => openPractice({ view: "cases" })}>案例题库</button><button type="button" onClick={() => openPractice({ view: "essays" })}>论文题库</button></div></section>
    <section className="output-layout"><article className="outline-builder"><SectionHead kicker="ESSAY WORKSHOP" title="论文提纲生成器" /><div className="essay-topic-tabs">{essayTopics.map((item) => <button className={item.id === topic.id ? "active" : ""} type="button" key={item.id} onClick={() => setTopicId(item.id)}>{item.title}</button>)}</div><p>{topic.brief}</p><label><span>项目名称</span><input value={project} onChange={(event) => setProject(event.target.value)} placeholder="例如：智慧政务一体化平台" /></label><label><span>系统范围</span><textarea value={system} onChange={(event) => setSystem(event.target.value)} placeholder="主要业务、用户规模、技术挑战" /></label><div className="recommended-output"><strong>相关推荐</strong><span>{(bank?.cases || []).filter((item) => item.chapterId === 3).length} 道架构案例 · {(bank?.essays || []).filter((item) => item.chapterId === 3).length} 道架构论文</span></div></article><aside className="outline-preview"><header><span>论文提纲预览</span><button type="button" onClick={async () => { await navigator.clipboard.writeText(outline); showNotice("论文提纲已复制"); }}>复制提纲</button></header><pre>{outline}</pre></aside></section></>;
}

function ReaderModal({ item, contentState, refresh, close, showNotice }) {
  const dialogRef = useRef(null), previousFocus = useRef(document.activeElement);
  const saved = contentState.some((record) => record.kind === "material-bookmark" && record.targetId === item.id);
  useEffect(() => {
    const dialog = dialogRef.current; dialog?.focus();
    putRecord(stores.contentState, { id: `recent-reading:${item.id}`, kind: "recent-reading", targetId: item.id, chapterId: item.chapterId, topicId: item.topicId, updatedAt: nowIso() });
    const onKey = (event) => { if (event.key === "Escape") close(); if (event.key === "Tab") { const focusable = [...dialog.querySelectorAll("button, a, input, [tabindex]:not([tabindex='-1'])")]; if (!focusable.length) return; const first = focusable[0], last = focusable.at(-1); if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } } };
    document.addEventListener("keydown", onKey); return () => { document.removeEventListener("keydown", onKey); previousFocus.current?.focus?.(); refresh(); };
  }, [item.id]);
  const completeReading = async () => { await putRecord(stores.contentState, { id: `topic-complete:${item.topicId}`, kind: "topic-complete", targetId: item.topicId, chapterId: item.chapterId, topicId: item.topicId, updatedAt: nowIso() }); await addEvent({ type: "reading-complete", chapterId: item.chapterId, topicId: item.topicId, targetId: item.id }); close(); };
  return <div className="reader-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><section className="reader-panel" role="dialog" aria-modal="true" aria-labelledby="reader-title" tabIndex="-1" ref={dialogRef}><header><div><span>{item.learningLayer} · {item.type}</span><h2 id="reader-title">{item.title}</h2><p>{item.sources.map((source) => `${source.sourceTitle} · 第 ${source.page} 页`).join(" / ")}</p></div><button type="button" onClick={close} aria-label="关闭阅读器">×</button></header>{item.quality === "low-ocr" && <div className="quality-warning">原文识别质量较低，建议结合来源页核对。</div>}<div className="reader-content"><RichContent text={item.content} /></div><footer><span>已记录到最近阅读</span><button type="button" onClick={async () => { const next = await toggleContentState("material-bookmark", item.id, { chapterId: item.chapterId, topicId: item.topicId }); await refresh(); showNotice(next ? "已收藏资料" : "已取消收藏"); }}>{saved ? "取消收藏" : "收藏资料"}</button><button type="button" onClick={completeReading}>完成阅读</button></footer></section></div>;
}

function RichContent({ text = "", query = "" }) {
  const blocks = String(text).split(/\n{2,}/).filter(Boolean);
  return <>{blocks.map((block, index) => { const lines = block.split("\n").filter(Boolean); if (lines.length >= 2 && lines[0].includes("|") && /^\|?\s*:?-{2,}/.test(lines[1])) { const rows = lines.filter((_, i) => i !== 1).map((line) => line.split("|").map((cell) => cell.trim()).filter(Boolean)); return <div className="table-wrap" key={index}><table><thead><tr>{rows[0].map((cell, i) => <th key={i}><Highlight text={cell} query={query} /></th>)}</tr></thead><tbody>{rows.slice(1).map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}><Highlight text={cell} query={query} /></td>)}</tr>)}</tbody></table></div>; } if (lines.every((line) => /^[-*]\s+/.test(line))) return <ul key={index}>{lines.map((line, i) => <li key={i}><Highlight text={line.replace(/^[-*]\s+/, "")} query={query} /></li>)}</ul>; if (lines.every((line) => /^\d+[.、]\s*/.test(line))) return <ol key={index}>{lines.map((line, i) => <li key={i}><Highlight text={line.replace(/^\d+[.、]\s*/, "")} query={query} /></li>)}</ol>; if (/^```/.test(block)) return <pre key={index}><code>{block.replace(/^```\w*|```$/g, "")}</code></pre>; return <p key={index}><Highlight text={block} query={query} /></p>; })}</>;
}
function Highlight({ text = "", query = "" }) { if (!query.trim()) return text; const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); const parts = String(text).split(new RegExp(`(${escaped})`, "ig")); return parts.map((part, index) => part.toLowerCase() === query.toLowerCase() ? <mark key={index}>{part}</mark> : part); }
function TopicSection({ number, title, children }) { return <section className="topic-section"><header><span>{number}</span><h3>{title}</h3></header>{children}</section>; }
function SectionHead({ kicker, title, extra }) { return <div className="panel-heading"><div><p className="kicker">{kicker}</p><h2>{title}</h2></div>{extra && <span>{extra}</span>}</div>; }
function latestAttempts(attempts) { const map = new Map(); for (const attempt of attempts) { const previous = map.get(attempt.questionId); if (!previous || String(attempt.answeredAt) > String(previous.answeredAt)) map.set(attempt.questionId, attempt); } return map; }
function byUpdated(a, b) { return String(b.updatedAt || b.reviewedAt || "").localeCompare(String(a.updatedAt || a.reviewedAt || "")); }
function buildMastery(materials, bank, attempts, contentState) {
  const latest = latestAttempts(attempts);
  contentState = contentState.filter((item) => item.kind !== "recent-reading").map((item) => item.kind === "topic-complete" ? { ...item, kind: "recent-reading" } : item);
  return chapters.map((chapter) => { const topicsWithContent = chapter.topics.filter((topic) => (materials?.topicSummaries?.[topic.id]?.itemCount || 0) > 0); const readTopics = new Set(contentState.filter((item) => item.kind === "recent-reading" && item.chapterId === chapter.id).map((item) => item.topicId)); const chapterQuestions = (bank?.choices || []).filter((question) => question.chapterId === chapter.id); const answers = chapterQuestions.map((question) => latest.get(question.id)).filter(Boolean); const recall = contentState.filter((item) => item.kind === "recall" && item.chapterId === chapter.id); const readingScore = topicsWithContent.length ? Math.min(1, readTopics.size / topicsWithContent.length) : 0; const recallScore = recall.length ? recall.reduce((sum, item) => sum + Math.min(3, Number(item.score || 0)) / 3, 0) / recall.length : null; const practiceCoverage = chapterQuestions.length ? Math.min(1, answers.length / Math.min(20, chapterQuestions.length)) : 0; const accuracy = answers.length ? answers.filter((item) => item.correct).length / answers.length : 0; const weights = recallScore === null ? { reading: .375, practice: .625, recall: 0 } : { reading: .3, recall: .2, practice: .5 }; const score = Math.round((readingScore * weights.reading + (recallScore || 0) * weights.recall + practiceCoverage * accuracy * weights.practice) * 100); const manual = contentState.some((item) => item.kind === "manual-mastery" && Number(item.chapterId || item.targetId) === chapter.id); const autoMet = topicsWithContent.every((topic) => readTopics.has(topic.id)) && answers.length >= Math.min(20, chapterQuestions.length) && accuracy >= .75 && score >= 75; return { chapterId: chapter.id, name: chapter.name, score, answered: answers.length, accuracy, manual, autoMet }; });
}
