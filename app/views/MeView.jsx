import { useState } from "react";
import { EXAM_TOTAL, PASS_LINE, errorReasonStats, localDay } from "../lib/learning-model.js";
import { buildStudyDiagnosisPrompt } from "../lib/ai-prompts.js";
import AiSettingsCard from "../components/AiSettingsCard.jsx";
import { Bar, FreqDots, PageHeader, accuracyTone, pct } from "../components/ui.jsx";

const tabs = [
  { id: "report", label: "学习诊断" },
  { id: "badges", label: "成就" },
  { id: "settings", label: "设置与数据" },
];

export default function MeView({ app }) {
  const tab = tabs.some((item) => item.id === app.route.tab) ? app.route.tab : "report";
  return <div className="page me-page">
    <PageHeader eyebrow="MY PROGRESS" title="我的">看清自己在哪、差多少、先补什么。{app.auth ? "学习记录已开启云端同步，换设备登录即可继续。" : "当前未登录，统计基于本浏览器记录。"}</PageHeader>
    <div className="tab-bar" role="tablist">{tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "active" : ""} onClick={() => app.navigate({ view: "review", tab: item.id })}>{item.label}</button>)}</div>
    {tab === "report" && <Report app={app} />}
    {tab === "badges" && <Badges app={app} />}
    {tab === "settings" && <Settings app={app} />}
  </div>;
}

function Report({ app }) {
  const { xp, streak, prediction, chapterStats, weakTopics, blindSpots, latest, contentState, days } = app;
  const answered = [...latest.values()];
  const accuracy = answered.length ? answered.filter((a) => a.correct).length / answered.length : null;
  const reasons = errorReasonStats(contentState);
  const rows = chapterStats.map((row) => ({ ...row, gain: row.expected * (1 - (row.correct + 1) / (row.answered + 2)) })).sort((a, b) => b.gain - a.gain);
  const topGain = new Set(rows.slice(0, 3).map((row) => row.chapterId));
  const topReason = reasons.rows.find((row) => row.count > 0);

  return <div className="report-grid">
    <section className="card hero-stats">
      <div className="level-block"><span className="level-badge">Lv.{xp.level}</span><div><strong>{xp.name}</strong><small>{xp.xp} 经验值{xp.next ? ` · 距「${xp.next.name}」还差 ${xp.next.xp - xp.xp}` : ""}</small><Bar value={xp.progress} /></div></div>
      <div className="hero-numbers">
        <div><strong>🔥 {streak.current}</strong><span>连续天数</span></div>
        <div><strong>{streak.best}</strong><span>最长连续</span></div>
        <div><strong>{streak.totalDays}</strong><span>累计学习天数</span></div>
        <div><strong>{answered.length}</strong><span>做过的题</span></div>
        <div><strong className={`tone-${accuracyTone(accuracy)}`}>{pct(accuracy)}</strong><span>总正确率</span></div>
      </div>
    </section>

    <section className="card forecast-block">
      <header className="card-head">
        <div><p className="eyebrow">FORECAST</p><h2>离及格线还有多远</h2><small>综合知识预估分 = Σ 各章正确率 × 历年考频分值</small></div>
        <button type="button" className="btn btn-ai btn-sm" onClick={() => app.openAiTutor?.(buildStudyDiagnosisPrompt({ prediction, chapterStats, weakTopics, blindSpots, reasons, streak, profile: app.profile, currentPlanDay: app.currentPlanDay }))}>✨ AI 7 天提分计划</button>
      </header>
      {prediction.reliable ? <>
        <div className="predict-number big"><strong className={prediction.score >= PASS_LINE ? "good" : "warn"}>{prediction.score}</strong><span>/ {EXAM_TOTAL}</span><small>可能区间 {prediction.low}–{prediction.high} · 样本 {prediction.answered} 题</small></div>
        <div className="score-track"><i style={{ width: `${prediction.score / EXAM_TOTAL * 100}%` }} className={prediction.score >= PASS_LINE ? "good" : "warn"} /><b style={{ left: `${PASS_LINE / EXAM_TOTAL * 100}%` }}><em>及格 {PASS_LINE}</em></b></div>
        <p>{prediction.gap >= 0 ? `预计高出及格线 ${prediction.gap} 分。建议用模考验证，并持续复习防止遗忘。` : `预计还差 ${-prediction.gap} 分。下表中标“优先”的章节提分空间最大。`}</p>
      </> : <p className="muted">至少做 30 道题后显示预估分（当前 {prediction.answered} 题）。可以先做一次 <button type="button" className="link-btn" onClick={() => app.launch("diagnostic")}>快速摸底测试</button>。</p>}
      <p className="hint">预估仅供参考，真实考试还受题目难度与临场状态影响。</p>
    </section>

    <section className="card chapter-table-card">
      <header className="card-head"><div><p className="eyebrow">BY CHAPTER</p><h2>各章能力与提分空间</h2><small>按“考试分值 × 未掌握比例”排序，越靠前越值得投入时间</small></div></header>
      <div className="chapter-table">
        <div className="ct-head"><span>章节</span><span>考试分值</span><span>覆盖</span><span>正确率</span><span>提分空间</span><span /></div>
        {rows.map((row) => <div className="ct-row" key={row.chapterId}>
          <span className="ct-name"><strong>{row.name}</strong>{topGain.has(row.chapterId) && <em className="tag tag-hot">优先</em>}</span>
          <span>≈ {Math.max(1, Math.round(row.expected))} 分</span>
          <span className="ct-bar"><Bar value={row.coverage} /><small>{row.answered}/{row.total}</small></span>
          <span className="ct-bar"><Bar value={row.accuracy ?? 0} tone={accuracyTone(row.accuracy)} /><small>{pct(row.accuracy)}</small></span>
          <span>+{row.gain.toFixed(1)} 分</span>
          <span><button type="button" className="btn btn-soft btn-sm" onClick={() => app.launch("chapter", row.chapterId, row.name, 10)}>练 10 题</button></span>
        </div>)}
      </div>
    </section>

    <section className="card">
      <header className="card-head"><div><p className="eyebrow">WEAK POINTS</p><h2>薄弱知识点</h2><small>做过 ≥3 题且正确率低于 75%，已按考频加权排序</small></div></header>
      {weakTopics.length ? <ul className="weak-list">{weakTopics.map((row, index) => <li key={row.topicId}>
        <em>{index + 1}</em>
        <button type="button" className="focus-name" onClick={() => app.openTopic(row.topicId)}><strong>{row.name}</strong><small>{row.chapterName} · {row.correct}/{row.answered} 正确 · {row.wrong} 道错题</small></button>
        <span className="weak-bar"><Bar value={row.accuracy} tone={accuracyTone(row.accuracy)} /><small>{pct(row.accuracy)}</small></span>
        <span className="btn-row"><button type="button" className="btn btn-soft btn-sm" onClick={() => app.openTopic(row.topicId)}>复习讲解</button><button type="button" className="btn btn-primary btn-sm" onClick={() => app.launch("topic", row.topicId, 8)}>补强 8 题</button></span>
      </li>)}</ul> : <p className="muted">还没有发现明显薄弱的知识点。{answered.length < 30 ? "多做一些题，诊断会更准确。" : "继续保持！"}</p>}
    </section>

    <section className="card">
      <header className="card-head"><div><p className="eyebrow">BLIND SPOTS</p><h2>高频盲区</h2><small>历年常考、你却还没碰过的知识点</small></div></header>
      {blindSpots.length ? <ul className="weak-list">{blindSpots.map((row) => <li key={row.topicId}>
        <em>?</em>
        <button type="button" className="focus-name" onClick={() => app.openTopic(row.topicId)}><strong>{row.name}</strong><small>{row.chapterName} · 题库 {row.total} 题</small></button>
        <FreqDots real={row.real} />
        <span className="btn-row"><button type="button" className="btn btn-primary btn-sm" onClick={() => app.openTopic(row.topicId)}>开始学习</button></span>
      </li>)}</ul> : <p className="muted">所有有题目的主题你都接触过了，很全面！</p>}
    </section>

    <section className="card">
      <header className="card-head"><div><p className="eyebrow">WHY WRONG</p><h2>错因分析</h2><small>答错时点选错因，帮你找到真正的问题</small></div></header>
      {reasons.total ? <>
        <div className="reason-bars">{reasons.rows.map((row) => <div key={row.id}><span>{row.label}</span><Bar value={row.count / reasons.total} tone={row === topReason ? "bad" : "primary"} /><small>{row.count}</small></div>)}</div>
        {topReason && <p className="advice"><b>建议：</b>{topReason.advice}</p>}
      </> : <p className="muted">还没有错因记录。下次答错时，在解析下方点选“错因”即可。</p>}
    </section>

    <section className="card heatmap-card">
      <header className="card-head"><div><p className="eyebrow">CALENDAR</p><h2>学习日历</h2><small>最近 18 周，每个格子是一天</small></div></header>
      <Heatmap days={days} />
    </section>
  </div>;
}

function Heatmap({ days }) {
  const weeks = 18;
  const today = new Date();
  const start = new Date(today); start.setDate(today.getDate() - today.getDay() - (weeks - 1) * 7);
  const cells = [];
  for (let i = 0; i < weeks * 7; i += 1) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const key = localDay(d);
    const value = days.get(key) || 0;
    const level = d > today ? -1 : value === 0 ? 0 : value < 10 ? 1 : value < 25 ? 2 : value < 50 ? 3 : 4;
    cells.push(<i key={key} className={`heat heat-${level}`} title={`${key}：${value} 次学习活动`} />);
  }
  return <div className="heatmap-wrap"><div className="heatmap" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }}>{cells}</div><div className="heat-legend"><span>少</span>{[0, 1, 2, 3, 4].map((l) => <i key={l} className={`heat heat-${l}`} />)}<span>多</span></div></div>;
}

function Badges({ app }) {
  const unlocked = app.achievements.filter((item) => item.unlocked).length;
  return <section className="card">
    <header className="card-head"><div><p className="eyebrow">ACHIEVEMENTS</p><h2>成就徽章</h2><small>已解锁 {unlocked} / {app.achievements.length}</small></div></header>
    <div className="badge-grid">{app.achievements.map((item) => <div key={item.id} className={`badge ${item.unlocked ? "on" : ""}`}><span>{item.icon}</span><strong>{item.name}</strong><small>{item.desc}</small>{!item.unlocked && <em>未解锁</em>}</div>)}</div>
    <div className="level-path"><h3>等级之路</h3><ol>{[["编码新人", 0], ["软件工程师", 300], ["高级工程师", 1000], ["技术骨干", 2500], ["系统设计师", 5000], ["系统架构师", 9000], ["首席架构师", 15000]].map(([name, xp], index) => <li key={name} className={app.xp.level > index ? "on" : ""}><span>Lv.{index + 1}</span><strong>{name}</strong><small>{xp} XP</small></li>)}</ol>
      <p className="hint">答对 +10 · 答错也 +4（努力本身值得奖励）· 学完主题 +30 · 自测回忆 +5 · 完成模考 +60</p></div>
  </section>;
}

function Settings({ app }) {
  const { profile } = app;
  const [status, setStatus] = useState("");
  const update = async (changes) => { setStatus("正在保存…"); try { await app.saveProfile({ ...profile, ...changes }); setStatus("已保存 ✓"); } catch (error) { setStatus(`保存失败：${error.message}`); } };
  const bookmarks = app.contentState.filter((item) => item.kind === "material-bookmark").sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const recent = app.contentState.filter((item) => item.kind === "recent-reading").sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 8);
  return <div className="settings-grid">
    <section className="card account-card">
      <header className="card-head"><div><p className="eyebrow">ACCOUNT</p><h2>账号与同步</h2></div></header>
      {app.auth ? <div className="account-row">
        <span className="avatar">{(app.auth.user.nickname || app.auth.user.username).slice(0, 1)}</span>
        <div><strong>{app.auth.user.nickname}</strong><small>用户名 {app.auth.user.username} · {app.syncStatus.state === "ok" ? `上次同步 ${new Date(app.syncStatus.lastSyncAt).toLocaleString("zh-CN")}` : app.syncStatus.state === "offline" ? "当前离线，记录保存在本机，联网后自动同步" : app.syncStatus.message || "等待同步"}</small></div>
        <div className="btn-row"><button type="button" className="btn btn-primary" onClick={() => app.runSync({ quiet: false })}>立即同步</button><button type="button" className="btn btn-ghost" onClick={() => app.logout(false)}>退出登录</button><button type="button" className="btn btn-ghost" onClick={() => app.logout(true)}>退出并清空本机</button></div>
      </div> : <div className="account-row">
        <span className="avatar">?</span>
        <div><strong>未登录</strong><small>学习记录只保存在当前浏览器。登录后自动同步，换设备也能继续。</small></div>
        <div className="btn-row"><button type="button" className="btn btn-primary" onClick={app.openLogin}>登录 / 注册</button></div>
      </div>}
    </section>
    <AiSettingsCard showNotice={app.showNotice} />
    <section className="card">
      <header className="card-head"><div><p className="eyebrow">PLAN</p><h2>学习计划</h2></div><small role="status">{status}</small></header>
      <div className="form-grid">
        <label>考试日期<input type="date" value={profile.targetDate || ""} onChange={(event) => update({ targetDate: event.target.value })} /><small>用于倒计时和阶段建议</small></label>
        <label>每天学习时长<select value={profile.dailyMinutes} onChange={(event) => update({ dailyMinutes: Number(event.target.value) })}>{[15, 30, 45, 60].map((m) => <option key={m} value={m}>{m} 分钟</option>)}</select><small>决定每日任务的题量</small></label>
        <label>60 天计划开始日期<input type="date" value={profile.startDate} onChange={(event) => update({ startDate: event.target.value })} /></label>
        <label>从计划第几天接续<input type="number" min="1" max="60" value={profile.startDay} onChange={(event) => update({ startDay: Math.min(60, Math.max(1, Number(event.target.value || 1))) })} /><small>当前为计划第 {app.currentPlanDay} 天</small></label>
      </div>
    </section>
    <section className="card">
      <header className="card-head"><div><p className="eyebrow">DATA</p><h2>数据备份</h2><small>{app.auth ? "已开启账号云端同步；这里也可以导出本地 JSON 备份或 AI 诊断文件" : "未登录时记录只保存在当前浏览器，清理缓存或换设备前请先导出"}</small></div></header>
      <div className="btn-row"><a className="btn btn-primary" href="/practice/index.html?view=data">导出 / 导入备份</a><a className="btn btn-soft" href="/practice/index.html?view=data">导出 AI 诊断 JSON</a></div>
    </section>
    <section className="card">
      <header className="card-head"><div><p className="eyebrow">SAVED</p><h2>收藏的资料</h2></div><small>{bookmarks.length} 条</small></header>
      <div className="link-list">{bookmarks.length ? bookmarks.map((item) => <button type="button" key={item.id} disabled={!item.topicId} onClick={() => app.openReader(item)}><strong>{item.title || item.targetId}</strong><small>{item.sourceTitle || ""}</small></button>) : <p className="muted">在知识主题的“原始资料”中可以收藏。</p>}</div>
    </section>
    <section className="card">
      <header className="card-head"><div><p className="eyebrow">RECENT</p><h2>最近阅读</h2></div></header>
      <div className="link-list">{recent.length ? recent.map((item) => <button type="button" key={item.id} disabled={!item.topicId} onClick={() => item.isLesson ? app.openTopic(item.topicId) : app.openReader(item)}><strong>{item.isLesson ? "📖 " : ""}{item.title || item.targetId}</strong><small>{item.sourceTitle || ""}</small></button>) : <p className="muted">还没有阅读记录。</p>}</div>
    </section>
  </div>;
}
