import { compare, gold, mask, overlaps, regexEntities, savedNews, scores, span, testText } from "./ner.mjs";

const $ = id => document.getElementById(id);
const { examples, labels } = JSON.parse($("ner-bootstrap").textContent);
const textarea = $("source-text");
const analyzeBtn = $("analyze-btn");
const news = examples.find(example => example.id === "news");

const LABEL_AZ = {
  PERSON: "Şəxs",
  ORG: "Təşkilat",
  LOCATION: "Yer",
  DATE: "Tarix",
  MONEY: "Pul",
  PERCENT: "Faiz",
  EVENT: "Hadisə",
  PRODUCT: "Məhsul",
};

const actions = {
  analysis: "Entity-ləri tap",
  quiz: "AI ilə müqayisə et",
  experiment: "AI ilə sına",
  mask: "AI ilə gizlət",
};
let mode = "analysis";
let useTest = true;
let annotations = [];
let pending;
let lastResult;
let testResult;

const testing = () => mode === "experiment" && useTest;
const source = () => testing() ? testText : textarea.value;
const pressed = (button, value) => button.setAttribute("aria-pressed", String(value));

function element(tag, value, className = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = value;
  return el;
}

function message(text = "") {
  $("message").textContent = text;
  $("message").hidden = !text;
}

function highlight(target, text, entities, { remove, captions = false } = {}) {
  const chars = Array.from(text);
  let cursor = 0;
  target.replaceChildren();
  for (const e of entities) {
    target.append(chars.slice(cursor, e.start).join(""));
    const mark = element(remove ? "button" : "mark", e.text, `ent ${e.label}`);
    mark.title = `${e.label} · ${LABEL_AZ[e.label]}`;
    if (captions) mark.append(element("sup", LABEL_AZ[e.label]));
    if (remove) {
      mark.setAttribute("aria-label", `${e.text} — ${e.label} işarəsini sil`);
      mark.onclick = () => remove(e);
    }
    target.append(mark);
    cursor = e.end;
  }
  target.append(chars.slice(cursor).join(""));
}

function table(headings, rows) {
  $("listing").hidden = rows.length === 0;
  $("headings").replaceChildren(...headings.map(h => element("th", h)));
  $("entity-rows").replaceChildren(...rows.map(cells => {
    const row = document.createElement("tr");
    for (const cell of cells) row.insertCell().append(cell);
    return row;
  }));
}

function panel(title, summary, ...visible) {
  $("result-title").textContent = title;
  $("summary").textContent = summary;
  for (const id of ["legend", "highlighted", "comparison", "listing", "copy", "suffixes"]) {
    $(id).hidden = !visible.includes(id);
  }
  $("result-panel").hidden = false;
}

function analysis(result, filter = "") {
  const { text, entities, origin } = result;
  const count = entities.length;
  panel("Nəticə", `${count ? `${count} varlıq tapıldı` : "Varlıq tapılmadı"} · ${origin}`,
    "legend", "highlighted");
  $("suffixes").hidden = text !== news.text;
  const buttons = ["", ...labels].map(label => {
    const n = label ? entities.filter(e => e.label === label).length : count;
    const title = label ? `${label} · ${LABEL_AZ[label]}` : "Hamısı";
    const button = element("button", `${title} · ${n}`, label);
    button.disabled = !n;
    pressed(button, label === filter);
    button.style.setProperty("--share", `${count ? n / count * 100 : 0}%`);
    button.onclick = () => {
      analysis(result, label);
      $("legend").children[labels.indexOf(label) + 1].focus({ preventScroll: true });
    };
    return button;
  });
  $("legend").replaceChildren(...buttons);
  const shown = entities.filter(e => !filter || e.label === filter);
  highlight($("highlighted"), text, shown);
  table(["#", "Mətn", "Etiket", "Başlanğıc", "Son"], shown.map((e, i) => {
    const link = element("button", e.text, "text-btn");
    const label = element("span", `${e.label} · ${LABEL_AZ[e.label]}`, `tag ${e.label}`);
    return [i + 1, link, label, e.start, e.end];
  }));
  const marks = $("highlighted").querySelectorAll("mark");
  [...$("entity-rows").rows].forEach((row, i) => {
    row.onclick = () => {
      $("highlighted").querySelector(".selected")?.classList.remove("selected");
      marks[i].classList.add("selected");
      marks[i].scrollIntoView({ block: "nearest" });
    };
  });
}

function quizResult({ text, entities, origin }) {
  const rows = compare(annotations, entities);
  const same = rows.filter(r => r.reference === r.prediction).length;
  panel("Siz və model", `${same} uyğunluq · ${rows.length - same} fərq · ${origin}`, "highlighted");
  highlight($("highlighted"), text, entities, { captions: true });
  const tag = label => label ? element("span", label, `tag ${label}`) : "—";
  table(["Mətn", "Siz", "AI", "Müqayisə"], rows.map(({ item, reference, prediction }) => {
    const status = !prediction ? "Yalnız siz" : !reference ? "Yalnız AI"
      : prediction === reference ? "Eyni" : "Fərqli etiket";
    return [`${item.text} [${item.start}, ${item.end})`, tag(reference), tag(prediction), status];
  }));
  $("summary").append(element("small", "Uyğunluq üçün etiket və sərhədlər eyni olmalıdır. Modelin cavabı da səhv ola bilər."));
}

function experiment(result) {
  const text = source();
  panel("Müqayisə", result ? result.origin : "Regex brauzerdə işləyir. Modelin cavabı üçün “AI ilə sına” düyməsinə basın.", "comparison");
  const sides = [["Regex", regexEntities(text)]];
  if (result) sides.push(["AI", result.entities]);
  $("comparison").replaceChildren(...sides.map(([name, entities]) => {
    const side = document.createElement("section");
    side.append(element("h3", `${name} · ${entities.length} varlıq`));
    if (testing()) {
      const { tp, fp, fn, precision, recall, f1 } = scores(gold, entities);
      for (const [label, value] of [["Precision", precision], ["Recall", recall], ["F1", f1]]) {
        const metric = element("div", label, "metric");
        const bar = document.createElement("meter");
        bar.value = value ?? 0;
        bar.setAttribute("aria-label", label);
        metric.append(bar, value === null ? "—" : `${+(value * 100).toFixed(1)}%`);
        side.append(metric);
      }
      side.append(element("small", `TP: ${tp} · FP: ${fp} · FN: ${fn}`));
    }
    const preview = element("div", "", "highlighted");
    highlight(preview, text, entities, { captions: true });
    side.append(preview);
    return side;
  }));
}

function masked({ text, entities, origin }) {
  panel("Gizlədilmiş mətn", `${entities.length} ifadə əvəzləndi · ${origin}`, "highlighted", "copy");
  $("highlighted").textContent = mask(text, entities);
  $("copy").disabled = !entities.length;
  $("copy").textContent = "Kopyala";
  if (!entities.length) message("Heç nə gizlədilmədi. Aşağıda orijinal mətn göstərilir.");
}

function display(result) {
  message();
  ({ analysis, quiz: quizResult, experiment, mask: masked })[mode](result);
  $("result-panel").scrollIntoView({ block: "nearest" });
}

function cancelRequest() {
  pending?.abort();
  pending = null;
  analyzeBtn.disabled = false;
  analyzeBtn.textContent = actions[mode];
}

function refresh() {
  cancelRequest();
  message();
  $("result-panel").hidden = true;
  const isQuiz = mode === "quiz";
  const isExperiment = mode === "experiment";
  $("editor").hidden = testing();
  $("experiment").hidden = !isExperiment;
  $("reference").hidden = !useTest;
  $("custom-note").hidden = useTest;
  $("clear-btn").hidden = testing();
  $("quiz").hidden = $("quiz-help").hidden = !isQuiz;
  $("privacy").hidden = mode !== "mask";
  $("local-mask").hidden = mode !== "mask" || !annotations.length;
  $("saved").hidden = source() !== news.text;
  $("counter").textContent = `${Array.from(textarea.value).length} / 4000`;
  pressed($("test-choice"), useTest);
  pressed($("custom-choice"), !useTest);
  for (const btn of document.querySelectorAll("[data-mode]")) pressed(btn, btn.dataset.mode === mode);
  for (const btn of document.querySelectorAll("[data-example]")) {
    pressed(btn, examples.find(e => e.id === btn.dataset.example).text === textarea.value);
  }
  if (isQuiz) {
    $("annotation-count").textContent = `İşarələrim · ${annotations.length}`;
    $("undo").disabled = !annotations.length;
    $("remove-tip").hidden = !annotations.length;
    highlight($("annotations"), textarea.value, [...annotations].sort((a, b) => a.start - b.start), {
      captions: true,
      remove: e => {
        annotations = annotations.filter(a => a !== e);
        refresh();
      },
    });
    $("annotations").hidden = !annotations.length;
  }
  if (isExperiment && source().trim() && Array.from(source()).length <= 4000) {
    experiment(testing() ? testResult : lastResult);
  }
}

function changedText() {
  annotations = [];
  lastResult = null;
  for (const id of ["legend", "highlighted", "entity-rows", "comparison", "annotations", "summary"]) {
    $(id).replaceChildren();
  }
  refresh();
}

textarea.oninput = changedText;
$("clear-btn").onclick = () => {
  textarea.value = "";
  changedText();
  textarea.focus();
};
for (const button of document.querySelectorAll("[data-example]")) {
  button.onclick = () => {
    textarea.value = examples.find(e => e.id === button.dataset.example).text;
    changedText();
  };
}
for (const button of document.querySelectorAll("[data-mode]")) {
  button.onclick = () => {
    if (mode === button.dataset.mode) return;
    mode = button.dataset.mode;
    refresh();
    if (lastResult && mode === "analysis") analysis(lastResult);
  };
}
for (const choice of ["test-choice", "custom-choice"]) {
  $(choice).onclick = () => {
    useTest = choice === "test-choice";
    refresh();
  };
}

for (const label of labels) {
  const button = element("button", `${label} · ${LABEL_AZ[label]}`, label);
  button.onclick = () => {
    const e = span(textarea.value, textarea.selectionStart, textarea.selectionEnd, label);
    if (!e) return message("Əvvəlcə mətn sahəsində bir ifadə seçin.");
    if (annotations.some(a => overlaps(a, e))) return message("Bu hissə artıq işarələnib. Əvvəlki işarəni silin.");
    annotations.push(e);
    textarea.selectionStart = textarea.selectionEnd;
    refresh();
  };
  $("palette").append(button);
}
$("undo").onclick = () => {
  annotations.pop();
  refresh();
};

$("local-mask").onclick = () => {
  cancelRequest();
  display({ text: source(), entities: [...annotations].sort((a, b) => a.start - b.start), origin: "Öz işarələriniz · yerli" });
};
$("saved").onclick = () => {
  if (mode === "quiz" && !annotations.length) return message("Əvvəlcə ən azı bir ifadəni işarələyin.");
  cancelRequest();
  display({ text: news.text, entities: savedNews(news.text), origin: "Saxlanmış nümunə · canlı sorğu deyil" });
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("highlighted").textContent);
    $("copy").textContent = "Kopyalandı";
  } catch {
    message("Brauzer kopyalamağa icazə vermədi. Mətni seçib əl ilə kopyalayın.");
  }
};

analyzeBtn.onclick = async () => {
  const text = source();
  if (!text.trim()) return message("Zəhmət olmasa mətn daxil edin.");
  if (Array.from(text).length > 4000) return message("Mətn 4000 simvoldan uzun olmamalıdır.");
  if (mode === "quiz" && !annotations.length) return message("Əvvəlcə ən azı bir ifadəni işarələyin.");
  if (lastResult && (mode === "mask" || mode === "quiz")) {
    return display({ ...lastResult, origin: `Əvvəlki analiz · ${lastResult.origin}` });
  }

  message();
  if (mode === "experiment") experiment();
  else $("result-panel").hidden = true;
  const controller = new AbortController();
  pending = controller;
  analyzeBtn.disabled = true;
  analyzeBtn.textContent = "Analiz edilir…";
  const started = performance.now();
  try {
    const response = await fetch("/api/ner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });
    const data = await response.json();
    if (pending !== controller) return;
    if (!response.ok) return message(data.error || "Sorğu alınmadı.");
    // Flask trims outer whitespace; preserve the original for selections and masking.
    const offset = Array.from(text.slice(0, text.indexOf(data.text))).length;
    const entities = data.entities.map(e => ({ ...e, start: e.start + offset, end: e.end + offset }));
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    const result = { text, entities, origin: `${data.model} · ${seconds} san.` };
    if (testing()) testResult = result;
    else lastResult = result;
    display(result);
  } catch {
    if (pending === controller) message("Nəticə alınmadı. Serveri və internet bağlantısını yoxlayın.");
  } finally {
    if (pending === controller) cancelRequest();
  }
};

if (document.fullscreenEnabled) {
  $("fullscreen").hidden = false;
  $("fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      message("Tam ekran rejimi əlçatan deyil.");
    }
  };
  document.onfullscreenchange = () => {
    $("fullscreen").textContent = document.fullscreenElement ? "Tam ekrandan çıx" : "Tam ekran";
  };
}
highlight($("gold-text"), testText, gold, { captions: true });
refresh();
