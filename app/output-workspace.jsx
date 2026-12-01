import { useEffect, useMemo, useRef, useState } from "react";
import { essayTopics } from "./study-data";
import { getAll, putRecord, removeRecord, stores } from "./study-db";
import { CASE_TOPICS, classifyCase } from "./lib/course-catalog.js";
import { loadEssayGuide } from "./lib/data.js";
import { buildCaseReviewPrompt, buildEssayReviewPrompt } from "./lib/ai-prompts.js";
import { PageHeader, RichText } from "./components/ui.jsx";

const blankDraft = () => ({ id: `essay-draft:${crypto.randomUUID()}`, kind: "essay-draft", title: "新论文草稿", topicId: essayTopics[0].id, project: "", system: "", body: "", updatedAt: new Date().toISOString() });

const TABS = [
  { id: "cases", label: "📋 案例专题实战" },
  { id: "essay-guide", label: "🎓 论文写作课与范文对比" },
  { id: "essay-draft", label: "✍️ 论文草稿箱" },
];

export default function OutputWorkspace({ app }) {
  const initialTab = TABS.some((t) => t.id === app.route.tab) ? app.route.tab : "cases";
  const [tab, setTab] = useState(initialTab);
  useEffect(() => { if (TABS.some((t) => t.id === app.route.tab)) setTab(app.route.tab); }, [app.route.tab]);

  return <div className="page output-page">
    <PageHeader eyebrow="CASE & ESSAY STUDIO" title="案例分析与论文实战">
      下午两科最怕“光看不写”。先学专题套路，再按小问独立作答、对照评分要点；论文先看高分范文对比，再落笔写自己的项目。
    </PageHeader>
    <div className="tab-bar" role="tablist">
      {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "active" : ""} onClick={() => { setTab(t.id); app.navigate({ view: "output", tab: t.id, topic: t.id === "cases" ? app.route.topic : "" }); }}>{t.label}</button>)}
    </div>
    {tab === "cases" && <CaseTrainer app={app} />}
    {tab === "essay-guide" && <EssayGuideView onStartDraft={() => setTab("essay-draft")} />}
    {tab === "essay-draft" && <EssayDraftWorkshop showNotice={app.showNotice} onRefresh={app.refresh} openAiTutor={app.openAiTutor} />}
  </div>;
}

function CaseTrainer({ app }) {
  const cases = app.bank?.cases || [];
  const [topicFilter, setTopicFilter] = useState(app.route.topic || "all");
  const [activeId, setActiveId] = useState("");
  const [revealed, setRevealed] = useState({});
  const [drafts, setDrafts] = useState({});
  const [saveTip, setSaveTip] = useState({});
  useEffect(() => { if (app.route.topic) setTopicFilter(app.route.topic); }, [app.route.topic]);

  // 历年真题排在模拟卷前面，真题按年份倒序
  const classified = useMemo(() => cases.map((c) => ({ ...c, caseTopic: classifyCase(c) })).sort((a, b) => {
    const ra = a.sourceType === "real" ? 0 : 1;
    const rb = b.sourceType === "real" ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return String(b.term || "").localeCompare(String(a.term || ""), "zh-Hans-CN", { numeric: true });
  }), [cases]);
  const counts = useMemo(() => {
    const map = new Map();
    for (const c of classified) map.set(c.caseTopic, (map.get(c.caseTopic) || 0) + 1);
    return map;
  }, [classified]);
  const filtered = useMemo(() => topicFilter === "all" ? classified : classified.filter((c) => c.caseTopic === topicFilter), [classified, topicFilter]);
  const active = filtered.find((c) => c.id === activeId) || filtered[0] || null;
  const activeTopic = CASE_TOPICS.find((t) => t.id === (topicFilter !== "all" ? topicFilter : active?.caseTopic));

  const savedDraftMap = useMemo(() => new Map(app.contentState.filter((r) => r.kind === "case-draft").map((r) => [r.targetId, r.content || ""])), [app.contentState]);
  const ratedMap = useMemo(() => new Map(app.contentState.filter((r) => r.kind === "case-status").map((r) => [r.targetId, r.status])), [app.contentState]);

  const saveAnswer = async (subKey, text) => {
    setDrafts((d) => ({ ...d, [subKey]: text }));
    setSaveTip((s) => ({ ...s, [subKey]: "保存中…" }));
    try {
      await putRecord(stores.contentState, { id: `case-draft:${subKey}`, kind: "case-draft", targetId: subKey, content: text, updatedAt: new Date().toISOString() });
      setSaveTip((s) => ({ ...s, [subKey]: "已自动保存 ✓" }));
      app.refresh();
    } catch { setSaveTip((s) => ({ ...s, [subKey]: "保存失败" })); }
  };

  const markCase = async (caseItem, status) => {
    await putRecord(stores.contentState, { id: `case-status:${caseItem.id}`, kind: "case-status", targetId: caseItem.id, topicId: caseItem.caseTopic, status, updatedAt: new Date().toISOString() });
    await app.refresh();
    app.showNotice(status === "mastered" ? "已标记为掌握 ✓" : "已加入待复习", "success");
  };

  if (!app.bank) return <div className="card"><p className="muted">正在加载 78 道案例真题…</p></div>;

  return <div className="case-workspace">
    <div className="case-filter-bar">
      <div className="chip-group wrap">
        <button type="button" className={topicFilter === "all" ? "active" : ""} onClick={() => setTopicFilter("all")}>全部案例（{cases.length}）</button>
        {CASE_TOPICS.map((t) => <button type="button" key={t.id} className={topicFilter === t.id ? "active" : ""} onClick={() => { setTopicFilter(t.id); setActiveId(""); }}>{t.name.replace("案例专题", "").replace("案例", "")}（{counts.get(t.id) || 0}）</button>)}
      </div>
      {activeTopic && <div className="case-lesson-banner">
        <span>📖 不会答这类题？先看对应的案例方法课：<strong>{activeTopic.name}</strong></span>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => app.openTopic(activeTopic.id)}>去学本专题讲义 →</button>
      </div>}
    </div>

    <div className="case-split">
      <div className="case-mobile-picker">
        <label>选择案例（{filtered.length} 题，真题优先）
          <select value={active?.id || ""} onChange={(e) => { setActiveId(e.target.value); setRevealed({}); }}>
            {filtered.map((c, idx) => <option key={c.id} value={c.id}>{c.sourceType === "real" ? "【真题】" : "【模拟】"}{c.term} {c.title} - {(c.description || "案例 " + (idx + 1)).slice(0, 26)}</option>)}
          </select>
        </label>
      </div>
      <aside className="case-list-pane">
        {filtered.length ? filtered.map((c, idx) => {
          const st = ratedMap.get(c.id);
          return <button type="button" key={c.id} className={`case-item ${active?.id === c.id ? "active" : ""} ${st === "mastered" ? "done" : ""}`} onClick={() => { setActiveId(c.id); setRevealed({}); }}>
            <span className="case-item-meta">{c.sourceType === "real" ? "📌 真题 · " : ""}{c.term} · {c.title}{st === "mastered" ? " ✓" : st === "review" ? " 🔁" : ""}</span>
            <strong>{(c.description || "案例题 " + (idx + 1)).slice(0, 44)}…</strong>
          </button>;
        }) : <p className="muted">该专题暂无案例题。</p>}
      </aside>

      {active && <section className="card case-detail">
        <header className="card-head">
          <div>
            <p className="eyebrow">{active.term} · {active.title}</p>
            <h2>{CASE_TOPICS.find((t) => t.id === active.caseTopic)?.name || "案例分析"}</h2>
          </div>
          <div className="btn-row">
            <button type="button" className={`btn btn-sm ${ratedMap.get(active.id) === "review" ? "btn-primary" : "btn-soft"}`} onClick={() => markCase(active, "review")}>🔁 标记需复习</button>
            <button type="button" className={`btn btn-sm ${ratedMap.get(active.id) === "mastered" ? "btn-primary" : "btn-soft"}`} onClick={() => markCase(active, "mastered")}>✓ 我已掌握</button>
          </div>
        </header>
        <div className="case-stem"><RichText text={active.description || "暂无题干"} /></div>

        <div className="case-subs">
          {(active.subQuestions || []).map((sub, i) => {
            const subKey = `${active.id}:${i}`;
            const val = drafts[subKey] ?? savedDraftMap.get(subKey) ?? "";
            const open = Boolean(revealed[subKey]);
            return <article className="case-sub" key={subKey}>
              <h4>{sub.question_label || `问题 ${i + 1}`}</h4>
              <div className="case-sub-prompt"><RichText text={sub.prompt || ""} /></div>
              <label className="case-sub-input">
                <span>先独立写出你的要点（不看答案，写关键词也行）</span>
                <textarea value={val} onChange={(e) => saveAnswer(subKey, e.target.value)} placeholder="分点写出你的分析思路或填空答案…" />
                <small>{saveTip[subKey] || (savedDraftMap.has(subKey) ? "已恢复上次作答" : "输入后自动保存并同步")}</small>
              </label>
              <div className="btn-row">
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setRevealed((r) => ({ ...r, [subKey]: !r[subKey] }))}>{open ? "收起参考答案" : "对照参考答案与评分要点"}</button>
                <button type="button" className="btn btn-ai btn-sm" onClick={() => app.openAiTutor?.(buildCaseReviewPrompt({ caseItem: active, subQuestion: sub, subIndex: i, userAnswer: val }))}>{val.trim() ? "✨ AI 批改要点" : "✨ AI 分步引导"}</button>
              </div>
              {open && <div className="case-ref"><RichText text={sub.reference_answer || "暂无参考答案"} /></div>}
            </article>;
          })}
        </div>
      </section>}
    </div>
  </div>;
}

function EssayGuideView({ onStartDraft }) {
  const [guide, setGuide] = useState(null);
  const [activeComp, setActiveComp] = useState(0);
  useEffect(() => { loadEssayGuide().then(setGuide); }, []);
  if (!guide) return <div className="card"><p className="muted">正在加载论文写作课与范文对比…</p></div>;
  const comp = guide.comparisons?.[activeComp];
  return <div className="essay-guide">
    <section className="card">
      <header className="card-head"><div><p className="eyebrow">ESSAY BLUEPRINT</p><h2>软考论文 5 段通关结构</h2><small>{guide.overview}</small></div><button type="button" className="btn btn-primary" onClick={onStartDraft}>去写我的论文 →</button></header>
      <div className="blueprint-grid">{(guide.blueprint || []).map((b, i) => <article className="bp-card" key={b.part}>
        <header><span className="bp-no">{i + 1}</span><strong>{b.part}</strong><small>{b.words} · {b.minutes}</small></header>
        <p className="bp-formula"><b>公式：</b>{b.formula}</p>
        <ul>{(b.tips || []).map((t) => <li key={t}>{t}</li>)}</ul>
        {b.example && <blockquote className="bp-example">{b.example}</blockquote>}
      </article>)}</div>
    </section>

    {guide.scoringRubric?.length > 0 && <section className="card">
      <header className="card-head"><div><p className="eyebrow">SCORING RUBRIC</p><h2>阅卷评分标准与避坑</h2><small>论文 45 分及格，先避开一票否决项</small></div></header>
      <div className="table-wrap"><table><thead><tr><th>评分项</th><th>重要性</th><th>及格写法</th><th>常见丢分坑</th></tr></thead><tbody>
        {guide.scoringRubric.map((r) => <tr key={r.item}><td><strong>{r.item}</strong></td><td><span className="tag">{r.weight}</span></td><td>{r.pass}</td><td className="tone-bad">{r.fail}</td></tr>)}
      </tbody></table></div>
    </section>}

    {guide.comparisons?.length > 0 && <section className="card">
      <header className="card-head">
        <div><p className="eyebrow">AI SAMPLE COMPARISON</p><h2>大模型范文横向对比（学怎么写得像真项目）</h2><small>同一考题看不同写法的优缺点，最容易看出“空泛”和“扎实”的差距</small></div>
        <div className="chip-group">{guide.comparisons.map((c, i) => <button key={c.id} type="button" className={i === activeComp ? "active" : ""} onClick={() => setActiveComp(i)}>{c.projectTitle.split("论文")[0]}</button>)}</div>
      </header>
      {comp && <>
        <div className="comp-takeaway"><strong>📌 本组核心启发（{comp.topic}）：</strong>{comp.takeaway}</div>
        <div className="comp-grid">{(comp.samples || []).map((s) => <article className="comp-card" key={s.model}>
          <header><h3>{s.model}</h3></header>
          <div className="comp-pros"><b>✓ 亮点：</b><ul>{(s.pros || []).map((p) => <li key={p}>{p}</li>)}</ul></div>
          <div className="comp-cons"><b>✗ 不足：</b><ul>{(s.cons || []).map((c) => <li key={c}>{c}</li>)}</ul></div>
          <details className="comp-excerpt"><summary>展开范文精选段落</summary><div className="comp-excerpt-body"><RichText text={s.excerpt} /></div></details>
          <p className="comp-verdict"><b>点评：</b>{s.verdict}</p>
        </article>)}</div>
      </>}
    </section>}
  </div>;
}

function EssayDraftWorkshop({ showNotice, onRefresh, openAiTutor }) {
  const [drafts, setDrafts] = useState([]);
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState("正在读取草稿…");
  const queue = useRef(Promise.resolve());
  const writeSequence = useRef(0);
  useEffect(() => { getAll(stores.contentState).then((records) => { const saved = records.filter((item) => item.kind === "essay-draft").sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))); setDrafts(saved); setDraft(saved[0] || blankDraft()); setStatus(saved.length ? "已恢复上次草稿" : "输入后自动保存"); }).catch((error) => { setDraft(blankDraft()); setStatus(`草稿读取失败：${error.message}`); }); }, []);
  const persist = (changes) => {
    const next = { ...draft, ...changes, updatedAt: new Date().toISOString() };
    setDraft(next); setStatus("正在保存…");
    const sequence = ++writeSequence.current;
    queue.current = queue.current.catch(() => {}).then(() => putRecord(stores.contentState, next)).then(() => { setDrafts((rows) => [next, ...rows.filter((item) => item.id !== next.id)]); onRefresh?.(); if (sequence === writeSequence.current) setStatus(`已保存 ${new Date(next.updatedAt).toLocaleTimeString("zh-CN")}`); }).catch((error) => { if (sequence === writeSequence.current) setStatus(`保存失败：${error.message}`); });
  };
  const changeDraft = async (next) => { await queue.current; setDraft(next); setStatus("已恢复草稿"); };
  const newDraft = async () => { await queue.current; setDraft(blankDraft()); setStatus("输入后自动保存"); };
  const deleteDraft = async () => {
    if (!draft || !window.confirm(`确定删除草稿「${draft.title}」吗？`)) return;
    await queue.current;
    await removeRecord(stores.contentState, draft.id);
    const left = drafts.filter((item) => item.id !== draft.id);
    setDrafts(left);
    setDraft(left[0] || blankDraft());
    setStatus("已删除草稿");
    onRefresh?.();
  };
  const topic = essayTopics.find((item) => item.id === draft?.topicId) || essayTopics[0];
  const displayTitle = draft?.customTopic?.trim() || topic.title;
  const outline = draft ? `【题目】${displayTitle}\n【项目背景】${draft.project || "填写真实项目名称"}：${draft.system || "说明业务、规模、约束与职责"}\n【理论说明】${topic.principles.join("、")}\n【项目实践】\n${topic.measures.map((item, index) => `${index + 1}. ${item}：问题—决策—实施—效果`).join("\n")}\n【效果与复盘】${topic.effects.join("；")}` : "";
  if (!draft) return null;
  return <>
    <div className="draft-toolbar"><label>选择草稿<select value={draft.id} onChange={(event) => changeDraft(drafts.find((item) => item.id === event.target.value))}><option value={draft.id}>{draft.title}</option>{drafts.filter((item) => item.id !== draft.id).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><button type="button" onClick={newDraft}>新建草稿</button>{drafts.some((item) => item.id === draft.id) && <button type="button" onClick={deleteDraft}>删除当前草稿</button>}<span role="status">{status}</span></div>
    <section className="output-layout"><article className="outline-builder"><div className="panel-heading"><div><p className="kicker">ESSAY WORKSHOP</p><h2>论文草稿</h2></div><button type="button" className="btn btn-ai btn-sm" onClick={() => openAiTutor?.(buildEssayReviewPrompt({ title: displayTitle, topic, project: draft.project, system: draft.system, body: draft.body }))}>{draft.body.trim().length >= 40 ? "✨ AI 模拟阅卷" : "✨ AI 定制提纲与摘要"}</button></div><label>草稿名称<input value={draft.title} onChange={(event) => persist({ title: event.target.value })} /></label><div className="essay-topic-tabs">{essayTopics.map((item) => <button className={item.id === topic.id ? "active" : ""} type="button" key={item.id} onClick={() => persist({ topicId: item.id })}>{item.title}</button>)}</div><label>自定义论文题目（可选，留空则使用上方选定论题）<input value={draft.customTopic || ""} onChange={(event) => persist({ customTopic: event.target.value })} placeholder="例如：论高并发电商系统的缓存架构设计与实践" /></label><p>{topic.brief}</p><label>真实项目名称<input value={draft.project} onChange={(event) => persist({ project: event.target.value })} placeholder="填写你实际参与的项目" /></label><label>系统范围与本人职责<textarea value={draft.system} onChange={(event) => persist({ system: event.target.value })} placeholder="业务、用户规模、技术约束、你负责的决策" /></label><label>论文正文<textarea className="essay-body" value={draft.body} onChange={(event) => persist({ body: event.target.value })} placeholder="按问题、决策、实施、效果展开。先写一个完整段落也可以。" /></label><small>{draft.body.length} 字 · 目标 2400–2600 字（含约 300 字摘要），自动保存并同步。</small></article><aside className="outline-preview"><header><span>提纲参考</span><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(outline); showNotice("提纲已复制"); } catch { showNotice("复制失败，请手动选择提纲"); } }}>复制提纲</button></header><pre>{outline}</pre><h3>自查要点</h3><ul><li>摘要是否控制在 300 字左右？</li><li>是否交代本人职责、项目规模和技术约束？</li><li>正文是否紧扣论题三问，有具体实施细节和量化效果？</li></ul></aside></section>
  </>;
}
