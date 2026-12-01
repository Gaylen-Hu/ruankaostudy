import { useMemo, useState } from "react";
import { knowledgeFramework } from "../knowledge-framework.js";
import { COURSE_CATALOG, EXTRA_TOPICS } from "../lib/course-catalog.js";
import { LEARNING_PATH, PATH_ORDER, STATUS_META } from "../lib/learning-model.js";
import { Bar, FreqDots, PageHeader, StatusBadge, accuracyTone, pct } from "../components/ui.jsx";

const filters = [
  { id: "all", label: "全部" },
  { id: "weak", label: "薄弱" },
  { id: "new", label: "未开始" },
  { id: "hot", label: "高频考点" },
  { id: "mastered", label: "已掌握" },
];

export function PathPanel({ app, compact = false }) {
  const { path } = app;
  if (!path) return null;
  return <section className={`path-panel ${compact ? "compact" : ""}`}>
    <div className="path-main">
      <p className="eyebrow">新手学习路线 · 先学会，再刷题</p>
      <h2>{path.next ? `第 ${path.nextIndex} 课：${path.next.name}` : "🎉 全部 52 课已学完！"}</h2>
      <p>{path.next ? `${path.stage.name} — ${path.stage.desc}` : "接下来以刷题、模考和错题复习为主，考前回到讲义查漏补缺。"}</p>
      <div className="path-progress"><Bar value={path.done / path.total} /><small>已学 {path.done}/{path.total} 课</small></div>
      {path.next && <button type="button" className="btn btn-primary btn-lg" onClick={() => app.openTopic(path.next.id)}>{path.done ? "继续学习" : "开始第 1 课"} →</button>}
    </div>
    {!compact && <ol className="path-stages">{path.stages.map((stage) => <li key={stage.id} className={stage.done === stage.total ? "done" : stage.id === path.stage.id ? "current" : ""}>
      <strong>{stage.name}</strong><small>{stage.done}/{stage.total} 课</small><Bar value={stage.done / stage.total} tone={stage.done === stage.total ? "good" : "primary"} />
    </li>)}</ol>}
  </section>;
}

function RouteList({ app }) {
  return <div className="route-list">{LEARNING_PATH.map((stage) => <section className="card" key={stage.id}>
    <header className="card-head"><div><h2>{stage.name}</h2><small>{stage.desc}</small></div></header>
    <ol className="route-items">{stage.topics.map((id) => {
      const row = app.topicStats.get(id);
      const n = PATH_ORDER.indexOf(id) + 1;
      const isNext = app.path?.next?.id === id;
      return <li key={id} className={`${row?.studied ? "done" : ""} ${isNext ? "next" : ""}`}>
        <span className="route-no">{row?.studied ? "✓" : n}</span>
        <button type="button" onClick={() => app.openTopic(id)}><strong>{row?.name}</strong><small>{row?.chapterName}{row?.answered ? ` · 做过 ${row.answered} 题 · ${pct(row.accuracy)}` : ""}</small></button>
        <StatusBadge status={row?.status} />
        {isNext && <button type="button" className="btn btn-primary btn-sm" onClick={() => app.openTopic(id)}>开始学习</button>}
      </li>;
    })}</ol>
  </section>)}</div>;
}

function CatalogList({ app }) {
  const extraMap = new Map(EXTRA_TOPICS.map((t) => [t.id, t]));
  return <div className="catalog-list">{COURSE_CATALOG.map((group) => {
    const uniqueIds = [...new Set(group.chapters.flatMap((c) => c.lessons.map((l) => l.id)))];
    const done = uniqueIds.filter((id) => app.topicStats.get(id)?.studied).length;
    return <section className="card catalog-stage" key={group.stage}>
      <header className="card-head">
        <div><h2>{group.stage}</h2><small>{group.desc}</small></div>
        <span className="stage-stat"><strong>{done}</strong>/{uniqueIds.length} 课</span>
      </header>
      <div className="catalog-chapters">{group.chapters.map((ch) => <div className="catalog-chapter" key={`${ch.no}-${ch.title}`}>
        <div className="catalog-ch-head"><span className="ch-badge">{ch.no}</span><strong>{ch.title}</strong></div>
        <div className="catalog-lessons">{ch.lessons.map((lesson, idx) => {
          const row = app.topicStats.get(lesson.id);
          const extra = extraMap.get(lesson.id);
          const tag = extra?.kind === "case" ? "案例课" : extra?.kind === "guide" ? "导学" : extra?.kind === "specialty" ? "专题强化" : null;
          return <button type="button" key={`${lesson.id}-${idx}`} className={`catalog-lesson ${row?.studied ? "done" : ""}`} onClick={() => app.openTopic(lesson.id)}>
            <span className="lesson-check">{row?.studied ? "✓" : "📖"}</span>
            <span className="lesson-text">
              <strong>{lesson.label}</strong>
              <small>{row?.total ? `${row.answered}/${row.total} 题${row.answered ? ` · ${pct(row.accuracy)}` : ""}` : extra?.kind === "case" ? "含高频题型 + 答题模板 + 案例实战" : "零基础互动讲义"}</small>
            </span>
            {tag ? <span className={`tag tag-${extra.kind}`}>{tag}</span> : <StatusBadge status={row?.status} />}
          </button>;
        })}</div>
      </div>)}</div>
    </section>;
  })}</div>;
}

export default function MapView({ app }) {
  const [filter, setFilter] = useState("all");
  const [layout, setLayout] = useState("catalog");
  const [query, setQuery] = useState("");
  const { chapterStats, topicStats, summary } = app;
  const learnable = [...topicStats.values()].filter((row) => !row.review && !row.extra);
  const counts = {
    studied: learnable.filter((row) => row.studied).length,
    mastered: learnable.filter((row) => row.status === "mastered").length,
    weak: learnable.filter((row) => row.status === "weak").length,
  };
  const keywordMap = useMemo(() => new Map(knowledgeFramework.flatMap((chapter) => chapter.topics.map((topic) => [topic.id, `${topic.name} ${topic.objective} ${topic.keywords.join(" ")} ${summary?.topicSummaries?.[topic.id]?.definition || ""}`.toLowerCase()]))), [summary]);
  const match = (row) => {
    if (query.trim() && !(keywordMap.get(row.topicId) || row.name).includes(query.trim().toLowerCase())) return false;
    if (filter === "weak") return row.status === "weak";
    if (filter === "new") return row.status === "new";
    if (filter === "hot") return row.real >= 12;
    if (filter === "mastered") return row.status === "mastered";
    return true;
  };

  return <div className="page map-page">
    <PageHeader eyebrow="KNOWLEDGE MAP" title="知识地图" actions={<div className="map-summary"><span><strong>{counts.studied}</strong>/52 已学</span><span className="tone-good"><strong>{counts.mastered}</strong> 掌握</span><span className="tone-bad"><strong>{counts.weak}</strong> 薄弱</span></div>}>
      13 章 52 个知识主题，颜色代表你的掌握程度。新手建议按“学习路线”一课一课学，学完一课再做对应真题。
    </PageHeader>

    <PathPanel app={app} />

    <div className="segmented layout-switch wide">
      <button type="button" className={layout === "catalog" ? "active" : ""} onClick={() => setLayout("catalog")}>📚 23 章系统课程</button>
      <button type="button" className={layout === "route" ? "active" : ""} onClick={() => setLayout("route")}>🧭 52 课速通路线</button>
      <button type="button" className={layout === "chapter" ? "active" : ""} onClick={() => setLayout("chapter")}>🗺️ 13 章知识地图</button>
    </div>

    {layout === "catalog" ? <CatalogList app={app} /> : layout === "route" ? <RouteList app={app} /> : <>
    <div className="map-toolbar">
      <div className="chip-group" role="tablist">{filters.map((item) => <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className={filter === item.id ? "active" : ""} onClick={() => setFilter(item.id)}>{item.label}</button>)}</div>
      <input className="search-input" type="search" placeholder="搜索知识点，如 ATAM、RAID、范式…" value={query} onChange={(event) => setQuery(event.target.value)} />
    </div>
    <div className="legend">{Object.entries(STATUS_META).map(([key, meta]) => <span key={key}><i className={`dot tone-${meta.tone}`} />{meta.label}</span>)}<span className="legend-note">做满 3 题后开始判断强弱</span></div>

    <div className="chapter-list">{chapterStats.map((chapter) => {
      const topics = chapter.topics.filter((row) => !row.review).filter(match);
      const review = chapter.topics.find((row) => row.review);
      if ((filter !== "all" || query.trim()) && !topics.length) return null;
      return <section className="chapter-card" key={chapter.chapterId}>
        <header>
          <span className="chapter-no">{String(chapter.chapterId).padStart(2, "0")}</span>
          <div className="chapter-title"><h2>{chapter.name}</h2><small>{chapter.focus}</small></div>
          <div className="chapter-meta">
            <span className={`priority priority-${chapter.priority}`}>{chapter.priority}</span>
            <span title="按历年真题分布估算">考试约 <strong>{Math.max(1, Math.round(chapter.expected))}</strong> 分</span>
            <span>正确率 <strong className={`tone-${accuracyTone(chapter.accuracy)}`}>{pct(chapter.accuracy)}</strong></span>
          </div>
        </header>
        <div className="chapter-progress"><Bar value={chapter.topicCount ? chapter.studiedTopics / chapter.topicCount : 0} tone="primary" /><small>已学 {chapter.studiedTopics}/{chapter.topicCount} 主题 · 做过 {chapter.answered}/{chapter.total} 题</small></div>
        <div className="topic-grid">
          {topics.map((row) => <button type="button" key={row.topicId} className={`topic-tile status-${row.status}`} onClick={() => app.openTopic(row.topicId)}>
            <span className="tile-top"><StatusBadge status={row.status} />{row.studied && <em title="已学完">📖</em>}</span>
            <strong>{row.name}</strong>
            <span className="tile-bottom"><FreqDots real={row.real} /><small>{row.answered ? `${row.answered}/${row.total} 题 · ${pct(row.accuracy)}` : `${row.total} 题`}</small></span>
          </button>)}
          {filter === "all" && !query.trim() && review && review.total > 0 && <button type="button" className="topic-tile review-tile" onClick={() => app.openTopic(review.topicId)}>
            <span className="tile-top"><span className="status-badge tone-idle">综合</span></span>
            <strong>章节综合题</strong>
            <span className="tile-bottom"><small>{review.answered}/{review.total} 题</small></span>
          </button>}
        </div>
      </section>;
    })}</div>
    </>}
  </div>;
}
