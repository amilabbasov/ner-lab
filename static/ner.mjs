// API positions count Unicode code points; browser selections use UTF-16 offsets.
export function span(text, from, to, label) {
  const raw = text.slice(from, to);
  const value = raw.trim();
  if (!value) return null;
  const start = Array.from(text.slice(0, from + raw.indexOf(value))).length;
  return { text: value, label, start, end: start + Array.from(value).length };
}

// Each marked phrase is read in order, including repeated names.
function annotate(text, phrases) {
  let offset = 0;
  return phrases.map(([value, label]) => {
    const index = text.indexOf(value, offset);
    if (index < 0) throw new Error(`Nümunədə ifadə tapılmadı: ${value}`);
    offset = index + value.length;
    return span(text, index, offset, label);
  });
}

export const testText = [
  "Araz dərsə gecikdi.",
  "Araz iki ölkə arasından axan çaydır.",
  "15 may 2025 tarixində Leyla Məmmədova iPhone 16 aldı.",
  "Kapital Bank 500 manat məbləğində alışa 12 faiz endirim verdi.",
  "Bakı COP29 tədbirinə ev sahibliyi etdi.",
].join("\n");

export const gold = annotate(testText, [
  ["Araz", "PERSON"], ["Araz", "LOCATION"],
  ["15 may 2025", "DATE"], ["Leyla Məmmədova", "PERSON"], ["iPhone 16", "PRODUCT"],
  ["Kapital Bank", "ORG"], ["500 manat", "MONEY"], ["12 faiz", "PERCENT"],
  ["Bakı", "LOCATION"], ["COP29", "EVENT"],
]);

// Recorded classroom run, not a reference annotation or a fresh prediction.
export function savedNews(text) {
  return annotate(text, [
    ["18 dekabr 2026-cı ildə", "DATE"], ["Bakıda", "LOCATION"], ["SOCAR-ın", "ORG"],
    ["Rövşən Nəcəf", "PERSON"], ["bu il", "DATE"], ["5 faiz", "PERCENT"],
    ["2 milyard manat", "MONEY"],
  ]);
}

const rules = [
  ["DATE", /\d{1,2}\s+(?:yanvar|fevral|mart|aprel|may|iyun|iyul|avqust|sentyabr|oktyabr|noyabr|dekabr)\s+\d{4}(?:-c[ıiuü]\s+ildə)?/giu],
  ["DATE", /\d{1,2}[./-]\d{1,2}[./-]\d{4}/gu],
  ["MONEY", /\d+(?:[.,]\d+)?(?:\s+(?:min|milyon|milyard))?\s*(?:manat|AZN|dollar|avro|₼)/giu],
  ["PERCENT", /\d+(?:[.,]\d+)?\s*(?:faiz|%)/giu],
];

export function regexEntities(text) {
  const hits = [];
  for (const [label, rule] of rules) {
    for (const match of text.matchAll(rule)) {
      const end = match.index + match[0].length;
      if (/[\p{L}\d]$/u.test(text.slice(0, match.index)) || /^[\p{L}\d]/u.test(text.slice(end))) continue;
      const hit = span(text, match.index, end, label);
      if (!hits.some(e => overlaps(e, hit))) hits.push(hit);
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

export function overlaps(a, b) {
  return a.start < b.end && b.start < a.end;
}

// Pair only identical boundaries, never just the same surface word.
export function compare(reference, predictions) {
  const rows = new Map();
  for (const [side, items] of [["reference", reference], ["prediction", predictions]]) {
    for (const item of items) {
      const key = `${item.start}:${item.end}`;
      if (!rows.has(key)) rows.set(key, { item });
      rows.get(key)[side] = item.label;
    }
  }
  return [...rows.values()].sort((a, b) => a.item.start - b.item.start);
}

export function scores(reference, predictions) {
  const tp = compare(reference, predictions).filter(r => r.reference === r.prediction).length;
  const fp = predictions.length - tp;
  const fn = reference.length - tp;
  const ratio = (a, b) => b ? a / b : null;
  return {
    tp, fp, fn,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    f1: ratio(2 * tp, 2 * tp + fp + fn),
  };
}

export function mask(text, entities) {
  const chars = Array.from(text);
  let result = "";
  let cursor = 0;
  for (const e of entities) {
    result += chars.slice(cursor, e.start).join("") + `[${e.label}]`;
    cursor = e.end;
  }
  return result + chars.slice(cursor).join("");
}
