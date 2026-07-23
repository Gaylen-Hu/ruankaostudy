"use client";

import { useMemo, useState } from "react";

const modules = [
  { icon: "◎", name: "信息化与信息系统", count: "16 个核心概念", tone: "blue", detail: "信息系统生命周期 · 企业应用 · 数字化转型" },
  { icon: "◇", name: "项目管理", count: "10 大管理领域", tone: "orange", detail: "范围、进度、成本、质量、风险、采购与干系人" },
  { icon: "⌘", name: "系统集成技术", count: "8 个技术专题", tone: "violet", detail: "云计算 · 大数据 · 物联网 · 网络安全" },
  { icon: "↗", name: "法律法规与标准", count: "高频易错", tone: "green", detail: "招投标 · 合同 · 知识产权 · 标准化" }
];

const questions = [
  { q: "挣值管理中，CPI 小于 1 通常说明项目处于什么状态？", options: ["成本节约", "成本超支", "进度提前", "范围扩大"], answer: 1, note: "CPI = EV / AC。CPI < 1 表示已完成工作的价值小于实际成本，即成本超支。" },
  { q: "以下哪项最能体现 WBS 的作用？", options: ["确定团队薪酬", "把项目范围分解为可管理的工作包", "编制采购合同", "记录项目风险"], answer: 1, note: "WBS 是面向可交付成果的层次分解，是范围管理与后续估算、进度计划的基础。" },
  { q: "风险发生后，为减少其不利影响而采取的措施属于？", options: ["风险规避", "风险减轻", "风险转移", "风险接受"], answer: 1, note: "风险减轻是在风险发生前或发生后降低概率或影响；规避则改变计划以消除风险。" }
];

const schedule = [
  ["01", "了解教材框架", "信息化与信息系统", "20 min"],
  ["02", "画出知识地图", "项目管理整体框架", "25 min"],
  ["03", "完成章节自测", "范围与进度管理", "30 min"]
];

export default function Home() {
  const [active, setActive] = useState("overview");
  const [selected, setSelected] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const score = useMemo(() => questions.reduce((n, item, i) => n + (selected[i] === item.answer ? 1 : 0), 0), [selected]);
  const answer = (i, choice) => { if (!submitted) setSelected({ ...selected, [i]: choice }); };

  return <main>
    <nav><a className="brand" href="#top"><span>软</span>考研习社</a><div className="nav-links"><button className={active === "overview" ? "on" : ""} onClick={() => setActive("overview")}>学习概览</button><button onClick={() => document.querySelector("#knowledge").scrollIntoView({behavior:"smooth"})}>知识地图</button><button onClick={() => document.querySelector("#quiz").scrollIntoView({behavior:"smooth"})}>章节测试</button></div><button className="plan" onClick={() => document.querySelector("#plan").scrollIntoView({behavior:"smooth"})}>我的计划 <b>→</b></button></nav>
    <section className="hero" id="top"><div><p className="eyebrow">SOFTWARE EXAMINATION · STUDY HUB</p><h1>把软考知识，<em>学成一张地图。</em></h1><p className="lead">面向系统集成项目管理工程师的学习空间。先建立框架，再用题目校验理解，把零散知识点变成你的解题能力。</p><div className="hero-actions"><button className="primary" onClick={() => document.querySelector("#knowledge").scrollIntoView({behavior:"smooth"})}>开始今日学习 <b>→</b></button><span>建议每日 45 分钟</span></div></div><div className="hero-card"><p>今日进度</p><strong>03 <small>/ 08</small></strong><div className="progress"><i /></div><div className="card-bottom"><span>连续学习 <b>7</b> 天</span><span>完成度 <b>38%</b></span></div></div></section>
    <section className="stats"><div><b>04</b><span>学习模块</span></div><div><b>36</b><span>关键知识点</span></div><div><b>03</b><span>今日任务</span></div><div><b>92%</b><span>上次正确率</span></div></section>
    <section id="knowledge" className="section"><div className="section-title"><div><p className="eyebrow">KNOWLEDGE MAP</p><h2>先搭框架，再填细节</h2></div><p>点击模块，按“概念 → 方法 → 题型”逐层掌握。</p></div><div className="module-grid">{modules.map((m) => <article className="module" key={m.name}><div className={`module-icon ${m.tone}`}>{m.icon}</div><span className="tag">{m.count}</span><h3>{m.name}</h3><p>{m.detail}</p><button onClick={() => alert(`${m.name}\n\n建议：先阅读核心概念，再整理成 3～5 个关键词，最后完成对应测试。`)}>进入学习 <b>→</b></button></article>)}</div></section>
    <section className="method"><div><p className="eyebrow">LEARNING METHOD</p><h2>用「一图三问」<br/>记住每一个知识点</h2></div><div className="steps"><p><b>01</b><span><strong>一句话定义</strong>它解决什么问题？</span></p><p><b>02</b><span><strong>关联定位</strong>它属于哪一管理领域？</span></p><p><b>03</b><span><strong>选择题陷阱</strong>最易混淆的概念是什么？</span></p></div></section>
    <section id="quiz" className="section quiz"><div className="section-title"><div><p className="eyebrow">CHAPTER CHECK</p><h2>5 分钟小测</h2></div><p>项目管理基础 · 共 {questions.length} 题</p></div><div className="quiz-layout"><div>{questions.map((item, i) => <article className="question" key={item.q}><div className="question-head"><span>0{i + 1}</span><h3>{item.q}</h3></div><div className="options">{item.options.map((option, choice) => { const picked = selected[i] === choice; const correct = submitted && choice === item.answer; const wrong = submitted && picked && choice !== item.answer; return <button key={option} onClick={() => answer(i, choice)} className={`${picked ? "picked" : ""} ${correct ? "correct" : ""} ${wrong ? "wrong" : ""}`}><i>{String.fromCharCode(65 + choice)}</i>{option}</button>; })}</div>{submitted && <p className="explain">{item.note}</p>}</article>)}<button className="primary submit" onClick={() => { setSubmitted(true); document.querySelector("#result").scrollIntoView({behavior:"smooth"}); }}>{submitted ? "已提交" : "提交答案"} <b>→</b></button></div><aside id="result"><p>本次测试</p><strong>{submitted ? `${score} / ${questions.length}` : "—"}</strong><span>{submitted ? (score === questions.length ? "非常好，知识点掌握扎实。" : "查看解析，把错题加入明日复习。") : "完成后显示得分与建议"}</span><div className="mini-progress"><i style={{width: submitted ? `${score / questions.length * 100}%` : "0%"}} /></div></aside></div></section>
    <section id="plan" className="section plan-section"><div className="section-title"><div><p className="eyebrow">WEEKLY RHYTHM</p><h2>本周学习计划</h2></div><button className="text-button" onClick={() => alert("计划已为你锁定：每天 1 个知识专题 + 1 组小测。")}>调整计划 →</button></div><div className="schedule">{schedule.map(([day, task, topic, time]) => <article key={day}><span className="day">DAY<br/><b>{day}</b></span><div><h3>{task}</h3><p>{topic}</p></div><time>{time}</time><button onClick={(e) => { e.currentTarget.textContent = "已完成 ✓"; e.currentTarget.classList.add("done"); }}>去完成</button></article>)}</div></section>
    <footer><a className="brand" href="#top"><span>软</span>考研习社</a><p>把今天学到的，变成考场上写得出的答案。</p></footer>
  </main>;
}
