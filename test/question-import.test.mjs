import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = JSON.parse(await readFile(new URL("../public/practice/data/2026-may-real-choices.json", import.meta.url), "utf8"));
const bank = JSON.parse(await readFile(new URL("../public/practice/data/bank.json", import.meta.url), "utf8"));

test("2026 May real-question JSON contains the complete available PDF range", () => {
  assert.equal(source.extractedRealQuestionCount, 70);
  assert.deepEqual(source.missingQuestionNumbers, [71, 72, 73, 74, 75]);
  assert.deepEqual(source.questions.map((item) => item.questionNo), Array.from({ length: 70 }, (_, index) => index + 1));
  for (const question of source.questions) {
    assert.deepEqual(Object.keys(question.options), ["A", "B", "C", "D"]);
    assert.ok(question.options[question.answer]);
    assert.ok(question.stem.length > 5);
    assert.ok(question.analysis.length > 20);
  }
});

test("all extracted 2026 May questions are active in the practice bank", () => {
  const imported = bank.choices.filter((item) => item.sourceType === "real" && item.term === "2026年上半年");
  assert.equal(imported.length, 70);
  const byId = new Map(imported.map((item) => [item.id, item]));
  for (const question of source.questions) {
    assert.equal(byId.get(question.id)?.stem, question.stem);
    assert.equal(byId.get(question.id)?.answer, question.answer);
  }
});
