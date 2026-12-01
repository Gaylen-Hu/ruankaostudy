import { useState } from "react";
import { PATH_ORDER, localDay } from "../lib/learning-model.js";

function suggestExamDate(today = new Date()) {
  // 软考通常在 5 月下旬、11 月上旬举行；这里只做预填，以官方公布为准。
  const year = today.getFullYear();
  const may = new Date(year, 4, 24);
  const nov = new Date(year, 10, 8);
  if (today < may) return localDay(may);
  if (today < nov) return localDay(nov);
  return localDay(new Date(year + 1, 4, 23));
}

const levels = [
  { id: "new", title: "刚开始准备", desc: "对考试范围不熟，想按计划系统学习", icon: "🌱" },
  { id: "some", title: "学过一部分", desc: "有一定基础，想查漏补缺", icon: "📚" },
  { id: "sprint", title: "考前冲刺", desc: "时间紧，想以刷题和模考为主", icon: "🚀" },
];

export default function Onboarding({ app }) {
  const [step, setStep] = useState(0);
  const [targetDate, setTargetDate] = useState(suggestExamDate());
  const [dailyMinutes, setDailyMinutes] = useState(30);
  const [level, setLevel] = useState("new");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async (thenDiagnose) => {
    setSaving(true); setError("");
    try {
      await app.saveProfile({ startDate: localDay(), startDay: 1, dailyMinutes: Number(dailyMinutes), targetDate, level, createdAt: new Date().toISOString() });
      if (thenDiagnose) app.launch("diagnostic");
    } catch (issue) { setError(`保存失败：${issue.message}`); setSaving(false); }
  };

  const daysLeft = targetDate ? Math.round((new Date(`${targetDate}T00:00:00`) - new Date(`${localDay()}T00:00:00`)) / 86400000) : null;

  return <section className="onboarding">
    <div className="onboard-card">
      <div className="onboard-steps">{[0, 1, 2].map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
      {step === 0 && <>
        <p className="eyebrow">欢迎来到架构师研习所</p>
        <h1>用 1 分钟，定制你的备考路线</h1>
        <p className="page-lead">这里会根据你的作答自动找出薄弱点、安排复习，并估算你离及格线还有多远。</p>
        <ul className="onboard-promise">
          <li><b>📅</b><span><strong>每天一份小任务</strong>复习 → 学新 → 练题，15～60 分钟可选</span></li>
          <li><b>🎯</b><span><strong>精准找弱项</strong>按知识点统计正确率和历年考频，告诉你先补哪块</span></li>
          <li><b>🧠</b><span><strong>科学记忆</strong>错题按遗忘曲线自动回来找你</span></li>
          <li><b>📝</b><span><strong>真实模考</strong>19 套历年真题，75 题 150 分钟计时</span></li>
        </ul>
        <button className="btn btn-primary btn-lg" type="button" onClick={() => setStep(1)}>开始定制 →</button>
      </>}
      {step === 1 && <>
        <p className="eyebrow">第 1 步 / 共 2 步</p>
        <h1>你现在处于哪个阶段？</h1>
        <div className="choice-list">{levels.map((item) => <button key={item.id} type="button" className={level === item.id ? "active" : ""} onClick={() => setLevel(item.id)}><span>{item.icon}</span><strong>{item.title}</strong><small>{item.desc}</small></button>)}</div>
        <div className="form-row">
          <label>考试日期<input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} /><small>已按往年时间预填，请以官方公布为准{daysLeft !== null && daysLeft >= 0 ? ` · 还有 ${daysLeft} 天` : ""}</small></label>
          <label>每天能学多久<div className="segmented">{[15, 30, 45, 60].map((m) => <button key={m} type="button" className={Number(dailyMinutes) === m ? "active" : ""} onClick={() => setDailyMinutes(m)}>{m} 分钟</button>)}</div></label>
        </div>
        <div className="onboard-actions"><button className="btn btn-ghost" type="button" onClick={() => setStep(0)}>上一步</button><button className="btn btn-primary btn-lg" type="button" onClick={() => setStep(2)}>下一步 →</button></div>
      </>}
      {step === 2 && level === "new" && <>
        <p className="eyebrow">第 2 步 / 共 2 步</p>
        <h1>从第 1 课开始，先学会再做题</h1>
        <p className="page-lead">我们把考试内容整理成 <strong>52 节新手讲义</strong>，按“基础 → 架构核心 → 新技术 → 记忆计算”排好顺序。每节课 15～30 分钟，<strong>边读边做小测验</strong>，学完马上用真题检验。</p>
        <div className="diag-preview">
          <div><strong>52</strong><span>节讲义</span></div><div><strong>4</strong><span>个阶段</span></div><div><strong>1800+</strong><span>道配套真题</span></div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="onboard-actions">
          <button className="btn btn-ghost" type="button" onClick={() => setStep(1)}>上一步</button>
          <button className="btn btn-soft" type="button" disabled={saving} onClick={() => save(true)}>先做个摸底测试</button>
          <button className="btn btn-primary btn-lg" type="button" disabled={saving} onClick={async () => { await save(false); app.openTopic(PATH_ORDER[0]); }}>{saving ? "准备中…" : "开始第 1 课 →"}</button>
        </div>
      </>}
      {step === 2 && level !== "new" && <>
        <p className="eyebrow">第 2 步 / 共 2 步</p>
        <h1>先做个快速摸底吗？</h1>
        <p className="page-lead">覆盖全部 13 章、约 19 道题，10 分钟左右。交卷后立刻得到你的<strong>强弱项地图</strong>和<strong>预估分</strong>，后面的每日任务会更准。</p>
        <div className="diag-preview">
          <div><strong>19</strong><span>道题</span></div><div><strong>13</strong><span>个章节</span></div><div><strong>≈10</strong><span>分钟</span></div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="onboard-actions">
          <button className="btn btn-ghost" type="button" onClick={() => setStep(1)}>上一步</button>
          <button className="btn btn-soft" type="button" disabled={saving} onClick={() => save(false)}>跳过，直接开始学习</button>
          <button className="btn btn-primary btn-lg" type="button" disabled={saving} onClick={() => save(true)}>{saving ? "准备中…" : "开始摸底测试 →"}</button>
        </div>
      </>}
    </div>
  </section>;
}
