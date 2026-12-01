// 题目展示辅助：清理 OCR/PDF 抽取带来的多余空格，并判断解析质量。

export function cleanDisplayText(value) {
  let text = String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/^\s*题目[:：]\s*/i, "")
    .replace(/\u3000/g, " ")
    .replace(/\s+([，。；：！？、）])/g, "$1")
    .replace(/([（])\s+/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  let previous = "";
  while (previous !== text) {
    previous = text;
    text = text.replace(/([一-龥])\s+([一-龥])/g, "$1$2");
  }
  return text.replace(/（\s*）/g, "（ ）");
}

export function analysisKind(analysis) {
  const text = cleanDisplayText(analysis);
  if (!text || text === "（解析待补充）") return "missing";
  if (/PDF\s*自动抽取|历史真题 PDF 自动抽取/.test(text)) return "source-only";
  return "available";
}

export function formatQuestion(question) {
  const options = {};
  for (const key of ["A", "B", "C", "D"]) options[key] = cleanDisplayText(question.options?.[key] || "");
  const kind = analysisKind(question.analysis);
  return {
    ...question,
    stem: cleanDisplayText(question.stem),
    options,
    analysisKind: kind,
    analysis: kind === "available" ? cleanDisplayText(question.analysis) : "",
  };
}

export function sourceLabel(question) {
  const source = question.sourceType === "real" ? "真题" : "模拟题";
  return `${source} · ${question.term || "未知批次"}${question.questionNo ? ` · 第 ${question.questionNo} 题` : ""}`;
}
