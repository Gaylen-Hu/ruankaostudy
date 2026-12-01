"""Deduplicate and extract the 2026-09-19 study-material batch.

The source files remain untouched. Complete PDFs/PPTX files are grouped by SHA-256,
then one representative from each group is converted to page-delimited Markdown for
the study-content builder. Incomplete downloads are recorded but never opened.
"""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

from pypdf import PdfReader
from pptx import Presentation


ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = ROOT / "temp" / "0919"
OUTPUT_DIR = ROOT / "temp" / "0919-imported"
MANIFEST_PATH = OUTPUT_DIR / "manifest.json"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def clean_text(value: str) -> str:
    value = value.replace("\x00", " ").replace("\u00a0", " ")
    lines = []
    for line in value.splitlines():
        line = re.sub(r"[ \t]+", " ", line).strip()
        if line:
            lines.append(line)
    return "\n".join(lines)


def title_for(path: Path) -> str:
    title = path.stem
    title = re.sub(r"\s*\(1\)$", "", title)
    title = title.strip("《》 ")
    return title


def category_for(title: str) -> tuple[str, str]:
    if re.search(r"真题|18-22年", title):
        return "question", "历年真题、答案或讲解资料"
    if "案例题备考" in title:
        return "case", "案例题方法、题型与答题训练"
    if "思维导图" in title:
        return "map", "系统架构知识结构导图"
    if "英文词汇" in title:
        return "review", "专业英语词汇自测资料"
    if "核心考点" in title or "578章" in title:
        return "review", "核心考点与章节速记资料"
    return "knowledge", "系统架构设计师补充学习资料"


def pdf_pages(path: Path) -> tuple[list[str], list[str]]:
    reader = PdfReader(str(path), strict=False)
    pages, warnings = [], []
    for index, page in enumerate(reader.pages, 1):
        try:
            text = clean_text(page.extract_text() or "")
        except Exception as exc:  # malformed image/XForm objects must not abort the batch
            text = ""
            warnings.append(f"第 {index} 页文本提取失败：{type(exc).__name__}")
        if len(text) < 8:
            text = "[本页主要为图片、图表或扫描内容，已作为原始资料编目；文本检索内容有限。]"
        pages.append(text)
    return pages, warnings


def pptx_pages(path: Path) -> tuple[list[str], list[str]]:
    presentation = Presentation(str(path))
    pages = []
    for slide in presentation.slides:
        blocks = [shape.text for shape in slide.shapes if hasattr(shape, "text") and shape.text.strip()]
        text = clean_text("\n".join(blocks))
        if len(text) < 8:
            text = "[本页主要为图片型幻灯片，已作为原始资料编目；文本检索内容有限。]"
        pages.append(text)
    return pages, []


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    complete = []
    incomplete = []
    for path in sorted(SOURCE_DIR.rglob("*"), key=lambda item: str(item.relative_to(SOURCE_DIR))):
        if not path.is_file():
            continue
        relative = str(path.relative_to(SOURCE_DIR))
        if path.name.lower().endswith(".downloading"):
            incomplete.append({"path": relative, "bytes": path.stat().st_size, "status": "incomplete-skipped"})
        elif path.suffix.lower() in {".pdf", ".pptx"}:
            complete.append((path, sha256(path)))

    groups: dict[str, list[Path]] = {}
    for path, digest in complete:
        groups.setdefault(digest, []).append(path)

    sources = []
    for sequence, (digest, paths) in enumerate(sorted(groups.items(), key=lambda item: str(item[1][0].relative_to(SOURCE_DIR))), 1):
        path = paths[0]
        title = title_for(path)
        category, description = category_for(title)
        key = f"batch0919_{sequence:02d}"
        # This particular mind-map PDF contains a malformed XForm that makes
        # text extraction extremely slow. Preserve every page in the catalog
        # and mark it honestly as image-only instead of stalling the import.
        if "思维导图" in title and path.suffix.lower() == ".pdf":
            page_count = len(PdfReader(str(path), strict=False).pages)
            pages = ["[本页主要为图片、图表或扫描内容，已作为原始资料编目；文本检索内容有限。]"] * page_count
            warnings = ["PDF 图形对象异常，按图片型资料编目"]
        else:
            pages, warnings = pdf_pages(path) if path.suffix.lower() == ".pdf" else pptx_pages(path)
        extracted_name = f"{key}.md"
        body = [f"# {title}", ""]
        for number, text in enumerate(pages, 1):
            body.extend([f"## 第 {number} 页", text, ""])
        (OUTPUT_DIR / extracted_name).write_text("\n".join(body), encoding="utf-8")
        text_pages = sum("文本检索内容有限" not in page for page in pages)
        sources.append({
            "key": key,
            "title": title,
            "description": description,
            "category": category,
            "file": f"0919-imported/{extracted_name}",
            "originalPath": str(path.relative_to(SOURCE_DIR)),
            "duplicatePaths": [str(item.relative_to(SOURCE_DIR)) for item in paths[1:]],
            "sha256": digest,
            "kind": path.suffix.lower().lstrip("."),
            "pageCount": len(pages),
            "textPageCount": text_pages,
            "characterCount": sum(len(page) for page in pages if "文本检索内容有限" not in page),
            "warnings": warnings,
            "status": "imported" if text_pages == len(pages) else "imported-limited-text",
        })
        print(f"[{sequence:02d}/{len(groups)}] {title}: {text_pages}/{len(pages)} text pages", flush=True)

    manifest = {
        "schemaVersion": 1,
        "batch": "0919",
        "sourceRoot": str(SOURCE_DIR),
        "completeFileCount": len(complete),
        "uniqueSourceCount": len(sources),
        "duplicateFileCount": len(complete) - len(sources),
        "incompleteFileCount": len(incomplete),
        "sources": sources,
        "incompleteFiles": incomplete,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Imported {len(sources)} unique sources; skipped {manifest['duplicateFileCount']} duplicates and {len(incomplete)} incomplete files.")


if __name__ == "__main__":
    main()
