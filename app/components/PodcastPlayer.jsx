import { useEffect, useRef, useState } from "react";
import { PODCAST_EPISODES } from "../lib/podcasts.js";
import { findTopic } from "../lib/learning-model.js";
import { PageHeader } from "./ui.jsx";

const fmtTime = (sec) => {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

const SPEEDS = [1, 1.25, 1.5, 2];

export function PodcastView({ app, audioManifest, currentEp, playing, onPlay, onPause }) {
  const readyCount = PODCAST_EPISODES.filter((ep) => audioManifest?.[ep.id]).length;

  const downloadScript = async (ep) => {
    try {
      const parts = await Promise.all(ep.topics.map(async (id) => {
        const res = await fetch(`/data/lessons/${encodeURIComponent(id)}.json`);
        if (!res.ok) return "";
        const d = await res.json();
        return `# ${d.title}\n考点地位：${d.hook}\n\n` + (d.sections || []).map((s) => `## ${s.title}\n${s.body}${s.analogy ? `\n类比：${s.analogy}` : ""}`).join("\n\n")
          + (d.examTips?.length ? `\n\n## 考场信号\n${d.examTips.map((t) => `- ${t.signal} → ${t.think}`).join("\n")}` : "");
      }));
      const blob = new Blob([`${ep.title}\n${ep.subtitle}\n\n${parts.filter(Boolean).join("\n\n---\n\n")}`], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `${ep.id}.txt`; a.click();
      URL.revokeObjectURL(url);
      app.showNotice(`已下载「${ep.id}.txt」，可上传到 NotebookLM 生成播客`, "success");
    } catch { app.showNotice("文稿导出失败", "error"); }
  };

  const copyPrompt = async (ep) => {
    try {
      await navigator.clipboard.writeText(ep.prompt);
      app.showNotice("已复制中文播客提示词，粘贴到 NotebookLM 自定义音频即可", "success");
    } catch { app.showNotice("复制失败，请手动复制", "error"); }
  };

  return <div className="page podcast-page">
    <PageHeader eyebrow="AUDIO LEARNING · PODCAST" title="🎧 碎片听学电台" actions={<div className="map-summary"><span>已上线 <strong>{readyCount}</strong>/{PODCAST_EPISODES.length} 期</span><a className="btn btn-soft btn-sm" href="https://notebooklm.google.com/" target="_blank" rel="noreferrer">↗ 打开 NotebookLM</a></div>}>
      专为上班摸鱼、通勤路上挂耳机设计。每期 8–10 分钟双人中文对话，用生活类比把高频考点和易错坑聊透；切换其他页面时底部播放器会持续播放。
    </PageHeader>

    <div className="podcast-list">
      {PODCAST_EPISODES.map((ep) => {
        const src = audioManifest?.[ep.id];
        const isCurrent = currentEp?.id === ep.id;
        return <article key={ep.id} className={`card podcast-card ${isCurrent ? "playing" : ""}`}>
          <div className="podcast-left">
            <button type="button" className={`play-circle ${src ? "ready" : "pending"}`} disabled={!src} onClick={() => isCurrent && playing ? onPause() : onPlay(ep)} aria-label={isCurrent && playing ? "暂停" : "播放"}>
              {isCurrent && playing ? "⏸" : src ? "▶" : "🎧"}
            </button>
            <div className="podcast-info">
              <div className="podcast-meta"><span className="tag">{ep.no}</span><span>约 {ep.minutes} 分钟</span>{src ? <span className="tag tag-good">可收听</span> : <span className="tag">待生成音频</span>}</div>
              <h3>{ep.title}</h3>
              <p className="muted">{ep.subtitle}</p>
              <div className="podcast-topics">
                <span>配套课程：</span>
                {ep.topics.map((tid) => { const t = findTopic(tid); return t ? <button key={tid} type="button" className="link-btn" onClick={() => app.openTopic(tid)}>{t.name}</button> : null; })}
              </div>
            </div>
          </div>
          <div className="podcast-actions">
            {src && <button type="button" className="btn btn-primary btn-sm" onClick={() => isCurrent && playing ? onPause() : onPlay(ep)}>{isCurrent && playing ? "暂停播放" : "▶ 挂耳机听"}</button>}
            <button type="button" className="btn btn-soft btn-sm" onClick={() => downloadScript(ep)}>📄 下载播客文稿</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyPrompt(ep)}>📋 复制中文提示词</button>
          </div>
        </article>;
      })}
    </div>
  </div>;
}

/** 全局底部悬浮音频播放器：切换页面不中断播放，支持倍速、快进退与进度记忆。 */
export function FloatingAudioBar({ ep, src, playing, onPlayState, onNext, onClose }) {
  const audioRef = useRef(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1.25);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !src) return;
    el.src = src;
    el.playbackRate = speed;
    const saved = Number(localStorage.getItem(`podcast-pos:${ep.id}`) || 0);
    el.onloadedmetadata = () => {
      setDuration(el.duration || 0);
      if (saved > 5 && saved < (el.duration || 0) - 10) el.currentTime = saved;
      el.play().then(() => onPlayState(true)).catch(() => onPlayState(false));
    };
  }, [ep?.id, src]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (playing && el.paused) el.play().catch(() => {});
    if (!playing && !el.paused) el.pause();
  }, [playing]);

  useEffect(() => { if (audioRef.current) audioRef.current.playbackRate = speed; }, [speed]);

  if (!ep || !src) return null;

  const seek = (nextTime) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(duration || 0, nextTime));
    setTime(el.currentTime);
  };
  const cycleSpeed = () => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]);

  return <div className="floating-audio" role="region" aria-label="播客播放器">
    <audio ref={audioRef} onTimeUpdate={(e) => { const t = e.currentTarget.currentTime; setTime(t); if (Math.floor(t) % 5 === 0) localStorage.setItem(`podcast-pos:${ep.id}`, String(Math.floor(t))); }} onEnded={() => { localStorage.removeItem(`podcast-pos:${ep.id}`); onPlayState(false); onNext?.(); }} onPlay={() => onPlayState(true)} onPause={() => onPlayState(false)} />
    <div className="fa-info"><strong>🎧 {ep.no} · {ep.title}</strong><small>{fmtTime(time)} / {fmtTime(duration)}</small></div>
    <div className="fa-controls">
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => seek(time - 15)}>-15s</button>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => onPlayState(!playing)}>{playing ? "⏸ 暂停" : "▶ 播放"}</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => seek(time + 15)}>+15s</button>
      <button type="button" className="btn btn-soft btn-sm" onClick={cycleSpeed}>{speed}x</button>
    </div>
    <input className="fa-range" type="range" min={0} max={duration || 100} value={time} onChange={(e) => seek(Number(e.target.value))} aria-label="播放进度" />
    <button type="button" className="btn btn-ghost btn-sm fa-close" onClick={onClose} aria-label="关闭播放器">✕</button>
  </div>;
}
