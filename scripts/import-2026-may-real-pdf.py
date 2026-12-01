import argparse
import json
import re
import unicodedata
from pathlib import Path

import pdfplumber


RADICAL_REPLACEMENTS = str.maketrans({
    "⻛": "风",
    "⻓": "长",
    "⻅": "见",
    "\u2eec": "齐",
    "⻔": "门",
    "⻚": "页",
    "⻥": "鱼",
    "⻆": "角",
})


def normalize_text(value):
    return unicodedata.normalize("NFKC", value or "").translate(RADICAL_REPLACEMENTS).replace("\r", "")


def strip_answer_headers(value):
    kept = []
    for line in value.splitlines():
        line = line.strip()
        if not line:
            continue
        if re.fullmatch(r"·\s*\d+(?:~\d+)?", line):
            continue
        if "第一部分 综合知识(选择题)" in line and "答案与解析" in line:
            continue
        if line == "答案与解析":
            continue
        kept.append(line)
    return "\n".join(kept)


def module_for(tag):
    if "信息安全" in tag:
        return "security"
    if "软件架构" in tag:
        return "architecture"
    if "新技术" in tag:
        return "new_technology"
    if "计算机网络" in tag:
        return "network"
    if "数据库" in tag:
        return "database"
    if "法律法规" in tag or "知识产权" in tag:
        return "legal_ip"
    if "计算机基础" in tag:
        return "computer_foundation"
    if any(label in tag for label in ["软件工程", "软件实现与测试", "系统设计", "系统规划与分析"]):
        return "software_engineering"
    return "other"


def parse_question_page(text, page_number):
    matches = list(re.finditer(r"第\s*(\d+)\s*题\s*【([^】]*)】", text))
    rows = []
    for index, match in enumerate(matches):
        number = int(match.group(1))
        chunk = text[match.end():matches[index + 1].start() if index + 1 < len(matches) else len(text)].strip()
        option_matches = list(re.finditer(r"(?:^|\n)\s*([A-D])[.．、]\s*", chunk))
        if len(option_matches) != 4:
            raise ValueError(f"第 {number} 题选项数为 {len(option_matches)}，预期为 4")
        stem = chunk[:option_matches[0].start()].strip()
        options = {}
        for option_index, option_match in enumerate(option_matches):
            end = option_matches[option_index + 1].start() if option_index + 1 < len(option_matches) else len(chunk)
            options[option_match.group(1)] = chunk[option_match.end():end].strip()
        rows.append({
            "number": number,
            "tag": match.group(2).strip(),
            "stem": stem,
            "options": options,
            "sourcePage": page_number,
        })
    return rows


def parse_answer_pages(text, page_numbers):
    text = strip_answer_headers(text)
    matches = list(re.finditer(r"第\s*(\d+)\s*题\s*【答案】\s*([A-D])", text))
    rows = {}
    for index, match in enumerate(matches):
        number = int(match.group(1))
        end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
        analysis = text[match.end():end].strip()
        analysis = re.sub(r"^(?:解析|题解)[:：]\s*", "", analysis)
        rows[number] = {
            "answer": match.group(2),
            "analysis": analysis,
            "analysisPages": page_numbers,
        }
    return rows


def extract(pdf_path):
    with pdfplumber.open(pdf_path) as document:
        pages = [{"page": index + 1, "text": normalize_text(page.extract_text(x_tolerance=2, y_tolerance=3))}
                 for index, page in enumerate(document.pages)]

    first_part = []
    for page in pages:
        if "第二部分 综合知识(模拟题)" in page["text"]:
            break
        first_part.append(page)

    question_page_indexes = [
        index for index, page in enumerate(first_part)
        if "答案与解析" not in page["text"] and re.search(r"第\s*\d+\s*题\s*【", page["text"])
    ]
    questions = {}
    answers = {}
    for position, page_index in enumerate(question_page_indexes):
        page = first_part[page_index]
        parsed_questions = parse_question_page(page["text"], page["page"])
        next_index = question_page_indexes[position + 1] if position + 1 < len(question_page_indexes) else len(first_part)
        answer_pages = first_part[page_index + 1:next_index]
        answer_text = "\n".join(item["text"] for item in answer_pages)
        parsed_answers = parse_answer_pages(answer_text, [item["page"] for item in answer_pages])
        for question in parsed_questions:
            questions[question["number"]] = question
        answers.update(parsed_answers)

    expected = set(range(1, 71))
    if set(questions) != expected:
        raise ValueError(f"题目编号不完整：{sorted(expected - set(questions))}")
    if set(answers) != expected:
        raise ValueError(f"答案编号不完整：{sorted(expected - set(answers))}")

    rows = []
    for number in sorted(questions):
        question = questions[number]
        answer = answers[number]
        if not question["stem"] or not answer["analysis"]:
            raise ValueError(f"第 {number} 题题干或解析为空")
        rows.append({
            "id": f"real-2026年上半年-{number:03d}",
            "sourceType": "real",
            "term": "2026年上半年",
            "paper": "2026年5月",
            "questionNo": number,
            "module": module_for(question["tag"]),
            "knowledge": question["tag"].replace(",", " · "),
            "difficulty": "",
            "stem": question["stem"],
            "options": question["options"],
            "answer": answer["answer"],
            "analysis": answer["analysis"],
            "sourceFile": pdf_path.name,
            "sourcePage": question["sourcePage"],
            "analysisPages": answer["analysisPages"],
        })
    return rows, len(pages)


def main():
    parser = argparse.ArgumentParser(description="从 2026 年 5 月系统架构师讲解 PDF 提取真题部分")
    parser.add_argument("pdf", type=Path)
    parser.add_argument("output", type=Path, nargs="?", default=Path("public/practice/data/2026-may-real-choices.json"))
    args = parser.parse_args()
    questions, page_count = extract(args.pdf)
    payload = {
        "schemaVersion": 1,
        "exam": "系统架构设计师",
        "term": "2026年上半年",
        "paper": "2026年5月",
        "sourceFile": args.pdf.name,
        "sourcePageCount": page_count,
        "declaredRealQuestionCount": 75,
        "extractedRealQuestionCount": len(questions),
        "missingQuestionNumbers": [71, 72, 73, 74, 75],
        "note": "PDF 第一部分封面标注共 75 题，但正文仅包含第 1—70 题；第二部分 55 道模拟题未导入。",
        "questions": questions,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Extracted {len(questions)} real questions to {args.output}")


if __name__ == "__main__":
    main()
