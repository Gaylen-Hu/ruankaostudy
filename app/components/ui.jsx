import { STATUS_META } from "../lib/learning-model.js";

function Inline({ text = "", query = "" }) {
  const parts = String(text).split(/(\*\*[^*]+?\*\*|`[^`]+?`)/g);
  return <>{parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}><Highlight text={part.slice(2, -2)} query={query} /></strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={i}><Highlight text={part.slice(1, -1)} query={query} /></code>;
    return <Highlight key={i} text={part} query={query} />;
  })}</>;
}

export function RichText({ text = "", query = "" }) {
  const blocks = String(text).split(/\n{2,}/).filter((block) => block.trim() && !/^\s*[-*_]{3,}\s*$/.test(block));
  return <>{blocks.map((block, index) => {
    const lines = block.split("\n").map((line) => line.trimEnd().replace(/^\s*>\s?/, "")).filter((line) => line.trim() && !/^\s*[-*_]{3,}\s*$/.test(line));
    if (!lines.length) return null;
    if (lines.length >= 2 && lines[0].includes("|") && /^\|?\s*:?-{2,}/.test(lines[1].trim())) {
      const rows = lines.filter((_, i) => i !== 1).map((line) => line.split("|").map((cell) => cell.trim()).filter((cell, i, arr) => cell || (i > 0 && i < arr.length - 1)));
      return <div className="table-wrap" key={index}><table><thead><tr>{rows[0].map((cell, i) => <th key={i}><Inline text={cell} query={query} /></th>)}</tr></thead><tbody>{rows.slice(1).map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}><Inline text={cell} query={query} /></td>)}</tr>)}</tbody></table></div>;
    }
    if (lines.every((line) => /^\s*[-*•]\s+/.test(line))) return <ul key={index}>{lines.map((line, i) => <li key={i}><Inline text={line.replace(/^\s*[-*•]\s+/, "")} query={query} /></li>)}</ul>;
    if (lines.every((line) => /^\s*\d+[.、]\s+/.test(line))) return <ol key={index}>{lines.map((line, i) => <li key={i}><Inline text={line.replace(/^\s*\d+[.、]\s+/, "")} query={query} /></li>)}</ol>;
    if (/^```/.test(block)) return <pre key={index}><code>{block.replace(/^```\w*|```$/g, "")}</code></pre>;
    // 混合段落 + 列表（如“简介：\n- 条目1\n- 条目2”）
    if (lines.some((line) => /^\s*[-*•]\s+/.test(line))) {
      const head = []; const list = [];
      for (const line of lines) { if (/^\s*[-*•]\s+/.test(line)) list.push(line.replace(/^\s*[-*•]\s+/, "")); else if (!list.length) head.push(line); else list[list.length - 1] += " " + line.trim(); }
      return <div key={index}>{head.length > 0 && <p>{head.map((line, i) => <span key={i}>{i > 0 && <br />}<Inline text={line.replace(/^#{1,6}\s+/, "")} query={query} /></span>)}</p>}<ul>{list.map((item, i) => <li key={i}><Inline text={item} query={query} /></li>)}</ul></div>;
    }
    return <p key={index}>{lines.map((line, i) => <span key={i}>{i > 0 && <br />}<Inline text={line.replace(/^#{1,6}\s+/, "")} query={query} /></span>)}</p>;
  })}</>;
}

export function Highlight({ text = "", query = "" }) {
  if (!query.trim()) return text;
  const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return String(text).split(new RegExp(`(${escaped})`, "ig")).map((part, index) => part.toLowerCase() === query.trim().toLowerCase() ? <mark key={index}>{part}</mark> : part);
}

export function Ring({ value = 0, size = 112, stroke = 10, label, sub, tone = "primary" }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, value));
  return <div className={`ring ring-${tone}`} style={{ width: size, height: size }}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle className="ring-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} fill="none" />
      <circle className="ring-value" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} fill="none" strokeLinecap="round"
        strokeDasharray={circumference} strokeDashoffset={circumference * (1 - clamped)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
    <div className="ring-label"><strong>{label}</strong>{sub && <small>{sub}</small>}</div>
  </div>;
}

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.new;
  return <span className={`status-badge tone-${meta.tone}`}>{meta.label}</span>;
}

export function Bar({ value = 0, tone = "primary", label }) {
  return <span className={`bar bar-${tone}`} role="img" aria-label={label || `${Math.round(value * 100)}%`}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></span>;
}

export function FreqDots({ real = 0 }) {
  const level = real >= 40 ? 3 : real >= 12 ? 2 : real >= 3 ? 1 : 0;
  const text = ["偶考", "常考", "高频", "必考"][level];
  return <span className={`freq freq-${level}`} title={`历年真题出现 ${real} 次`}>{[0, 1, 2].map((i) => <i key={i} className={i < level ? "on" : ""} />)}<em>{text}</em></span>;
}

export function accuracyTone(accuracy) {
  if (accuracy === null || accuracy === undefined) return "idle";
  if (accuracy >= 0.8) return "good";
  if (accuracy >= 0.6) return "warn";
  return "bad";
}

export const pct = (value) => (value === null || value === undefined ? "—" : `${Math.round(value * 100)}%`);

export function EmptyState({ icon = "🗂️", title, children }) {
  return <div className="empty-state"><span>{icon}</span><strong>{title}</strong>{children && <p>{children}</p>}</div>;
}

export function PageHeader({ eyebrow, title, children, actions }) {
  return <header className="page-header"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{children && <p className="page-lead">{children}</p>}</div>{actions && <div className="page-actions">{actions}</div>}</header>;
}
