import { useEffect, useRef } from "react";
import { addEvent, putRecord, stores, toggleContentState } from "../study-db";
import { RichText } from "./ui.jsx";

const nowIso = () => new Date().toISOString();

export default function ReaderModal({ item, contentState, refresh, close, showNotice }) {
  const dialogRef = useRef(null);
  const previousFocus = useRef(document.activeElement);
  const saved = contentState.some((record) => record.kind === "material-bookmark" && record.targetId === item.id);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.focus();
    putRecord(stores.contentState, { id: `recent-reading:${item.id}`, kind: "recent-reading", targetId: item.id, chapterId: item.chapterId, topicId: item.topicId, title: item.title, sourceTitle: item.sources?.[0]?.sourceTitle, updatedAt: nowIso() }).catch(() => {});
    const onKey = (event) => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; previousFocus.current?.focus?.(); refresh(); };
  }, [item.id]);
  const completeReading = async () => {
    await putRecord(stores.contentState, { id: `material-read:${item.id}`, kind: "material-read", targetId: item.id, chapterId: item.chapterId, topicId: item.topicId, title: item.title, sourceTitle: item.sources?.[0]?.sourceTitle, updatedAt: nowIso() });
    await addEvent({ type: "reading-complete", chapterId: item.chapterId, topicId: item.topicId, targetId: item.id });
    close();
  };
  const toggleSave = async () => {
    const next = await toggleContentState("material-bookmark", item.id, { chapterId: item.chapterId, topicId: item.topicId, title: item.title, sourceTitle: item.sources?.[0]?.sourceTitle });
    await refresh();
    showNotice(next ? "已收藏资料" : "已取消收藏");
  };
  return <div className="reader-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section className="reader-panel" role="dialog" aria-modal="true" aria-labelledby="reader-title" tabIndex="-1" ref={dialogRef}>
      <header><div><span>{item.learningLayer} · 资料摘录</span><h2 id="reader-title">{item.title}</h2><p>{(item.sources || []).map((source) => `${source.sourceTitle} · 第 ${source.page} 页`).join(" / ")}</p></div><button type="button" className="btn btn-ghost" onClick={close} aria-label="关闭">✕</button></header>
      {item.quality === "low-ocr" && <div className="quality-warning">原文识别质量较低，建议结合来源核对。</div>}
      <div className="reader-content"><RichText text={item.content} /></div>
      <footer><button type="button" className="btn btn-soft" onClick={toggleSave}>{saved ? "★ 已收藏" : "☆ 收藏"}</button><button type="button" className="btn btn-primary" onClick={completeReading}>读完了</button></footer>
    </section>
  </div>;
}
