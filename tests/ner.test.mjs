import test from "node:test";
import assert from "node:assert/strict";
import { compare, gold, mask, overlaps, regexEntities, scores, span, testText } from "../static/ner.mjs";

test("the test passage covers eight labels and distinguishes both occurrences of Araz", () => {
  assert.equal(new Set(gold.map(e => e.label)).size, 8);
  assert.equal(gold.length, 10);
  for (const e of gold) assert.equal(Array.from(testText).slice(e.start, e.end).join(""), e.text);
  assert.deepEqual(gold.slice(0, 2).map(e => e.label), ["PERSON", "LOCATION"]);
  assert.equal(scores(gold, gold).f1, 1);
  assert.deepEqual(scores(gold, regexEntities(testText)), {
    tp: 3, fp: 0, fn: 7, precision: 1, recall: 0.3, f1: 6 / 13,
  });
});

test("an incorrect label and a partial span count as both extra and missing", () => {
  const first = gold[0];
  const wrong = { ...first, label: "LOCATION" };
  const partial = { ...first, text: "Ara", end: 3 };
  for (const candidate of [wrong, partial, gold[1]]) {
    assert.deepEqual(scores([first], [candidate]), {
      tp: 0, fp: 1, fn: 1, precision: 0, recall: 0, f1: 0,
    });
  }
  assert.equal(compare([first], [wrong]).length, 1);
  assert.equal(compare([first], [gold[1]]).length, 2);
  assert.equal(scores(gold, []).precision, null);
  assert.equal(scores([], []).f1, null);
});

test("selection and masking preserve Unicode, whitespace, punctuation and repeated words", () => {
  const text = "📍  Bakı\nBakı!";
  const first = span(text, 2, 9, "LOCATION");
  const second = span(text, 9, 13, "LOCATION");
  assert.deepEqual(first, { text: "Bakı", start: 3, end: 7, label: "LOCATION" });
  assert.equal(span(text, 2, 4, "ORG"), null);
  assert.equal(overlaps(first, second), false);
  assert.equal(overlaps(first, span(text, 4, 6, "ORG")), true);
  assert.equal(mask(text, [first, second]), "📍  [LOCATION]\n[LOCATION]!");
});

test("regex finds dates, money and percentages but not arbitrary names", () => {
  const text = "Araz 18 dekabr 2026-cı ildə 2 milyard manat, 5 faiz, 3,5% və 02.01.2025.";
  assert.equal(mask(text, regexEntities(text)), "Araz [DATE] [MONEY], [PERCENT], [PERCENT] və [DATE].");
});
