from __future__ import annotations

import os
from typing import Literal

from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from openai import OpenAI
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).resolve().parent / ".env")

app = Flask(__name__)
app.config["TEMPLATES_AUTO_RELOAD"] = True

ENTITY_LABELS = (
    "PERSON",
    "ORG",
    "LOCATION",
    "DATE",
    "MONEY",
    "PERCENT",
    "EVENT",
    "PRODUCT",
)

EntityLabel = Literal[
    "PERSON",
    "ORG",
    "LOCATION",
    "DATE",
    "MONEY",
    "PERCENT",
    "EVENT",
    "PRODUCT",
]

PLACEHOLDER_KEYS = {
    "",
    "sk-your-key-here",
    "your-key-here",
    "changeme",
}

MAX_TEXT_LENGTH = 4000
DEFAULT_MODEL = "gpt-6-luna"


class Entity(BaseModel):
    text: str = Field(description="Mətndə olduğu kimi, dəqiq alt sətir")
    label: EntityLabel


class NERResult(BaseModel):
    entities: list[Entity]


EXAMPLES = [
    {
        "id": "news",
        "title": "Xəbər",
        "text": (
            "18 dekabr 2026-cı ildə Bakıda keçirilən tədbirdə SOCAR-ın prezidenti "
            "Rövşən Nəcəf iştirak etdi. Şirkət bu il hasilatı 5 faiz artırmağı və "
            "2 milyard manat investisiya yatırmağı planlaşdırır."
        ),
    },
    {
        "id": "sport",
        "title": "İdman",
        "text": (
            "Qarabağ FK 12 noyabr 2026-cı ildə Tofiq Bəhramov adına Respublika "
            "stadionunda Qalatasaray ilə oyunda 2:1 hesabı ilə qalib gəldi. Matçı "
            "UEFA Çempionlar Liqası çərçivəsində minlərlə azarkeş izlədi."
        ),
    },
    {
        "id": "tech",
        "title": "Texnologiya",
        "text": (
            "Azərbaycan Respublikasının Prezidenti İlham Əliyev ADA Universitetində "
            "süni intellekt forumunda çıxış etdi. Tədbirdə Azercell və PASHA Holding "
            "nümayəndələri iştirak etdi. Forum 3 gün davam edəcək."
        ),
    },
    {
        "id": "business",
        "title": "Biznes",
        "text": (
            "Kapital Bank 2026-cı ilin üçüncü rübündə xalis mənfəətini 18 faiz "
            "artıraraq 95 milyon manata çatdırdı. Bankın baş icraçı direktoru "
            "Farid Hüseynov nəticələri Bakıdakı mətbuat konfransında açıqladı."
        ),
    },
]

SYSTEM_PROMPT = """Sən Named Entity Recognition (NER) sistemisən.
Verilmiş Azərbaycan dilində mətndən adlı varlıqları çıxar.

Yalnız bu 8 etiketi istifadə et:
- PERSON: insan adları
- ORG: şirkət, təşkilat, klub, dövlət qurumu, universitet
- LOCATION: şəhər, ölkə, stadion, ünvan, coğrafi yer
- DATE: tarix, il, rüb, müddət ifadələri
- MONEY: pul məbləği
- PERCENT: faiz
- EVENT: tədbir, turnir, forum, liqa, konfrans
- PRODUCT: məhsul, xidmət, brend məhsulu

Qaydalar:
- Yalnız yuxarıdakı etiketləri istifadə et. Başqa etiket qaytarma.
- entity.text mətndə olduğu kimi, hərfi-hərfinə kopyalanmalıdır. Hərf, boşluq və durğu işarələri dəyişməsin.
- Eyni varlıq mətndə bir neçə dəfə keçirsə, hər görünüşü ayrıca qaytar.
- Ümumi sözləri entity sayma. Məsələn "şirkət", "bank", "tədbir", "oyunu", "nümayəndələri" adlı varlıq deyil.
- Əmin olmadığın halları burax.
- entities siyahısını mətndə görünmə sırası ilə qaytar.
"""


def current_model() -> str:
    return os.getenv("OPENAI_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL


def api_key_status() -> str | None:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key or api_key in PLACEHOLDER_KEYS or api_key.startswith("sk-your-key"):
        return None
    return api_key


def get_client() -> OpenAI | None:
    api_key = api_key_status()
    if api_key is None:
        return None
    return OpenAI(api_key=api_key)


def locate_entities(text: str, entities: list[Entity]) -> list[dict]:
    used_spans: list[tuple[int, int]] = []
    located: list[dict] = []

    def overlaps(start: int, end: int) -> bool:
        return any(not (end <= used_start or start >= used_end) for used_start, used_end in used_spans)

    for entity in entities:
        candidates = []
        exact = entity.text
        stripped = entity.text.strip()
        if exact:
            candidates.append(exact)
        if stripped and stripped not in candidates:
            candidates.append(stripped)

        found_span: tuple[int, int] | None = None
        for needle in candidates:
            search_from = 0
            while True:
                start = text.find(needle, search_from)
                if start < 0:
                    break
                end = start + len(needle)
                if not overlaps(start, end):
                    found_span = (start, end)
                    break
                search_from = start + 1
            if found_span is not None:
                break

        if found_span is None:
            continue

        start, end = found_span
        used_spans.append((start, end))
        located.append(
            {
                "text": text[start:end],
                "label": entity.label,
                "start": start,
                "end": end,
            }
        )

    located.sort(key=lambda item: item["start"])
    return located


@app.get("/")
def index():
    return render_template(
        "index.html",
        examples=EXAMPLES,
        labels=ENTITY_LABELS,
        has_api_key=get_client() is not None,
        model=current_model(),
    )


@app.get("/api/health")
def health():
    return jsonify(
        {
            "ok": True,
            "has_api_key": get_client() is not None,
            "model": current_model(),
        }
    )


@app.post("/api/ner")
def extract_entities():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Sorğu JSON formatında olmalıdır."}), 400

    raw_text = payload.get("text", "")
    if raw_text is None:
        raw_text = ""
    if not isinstance(raw_text, str):
        return jsonify({"error": "Mətn sahəsi sətir olmalıdır."}), 400

    text = raw_text.strip()
    if not text:
        return jsonify({"error": "Zəhmət olmasa mətn daxil edin."}), 400
    if len(text) > MAX_TEXT_LENGTH:
        return jsonify({"error": "Mətn 4000 simvoldan uzun olmamalıdır."}), 400

    client = get_client()
    if client is None:
        return (
            jsonify(
                {
                    "error": (
                        "OpenAI açarı tapılmadı. .env faylına OPENAI_API_KEY əlavə edib "
                        "serveri yenidən başladın."
                    )
                }
            ),
            503,
        )

    model = current_model()

    try:
        response = client.responses.parse(
            model=model,
            reasoning={"effort": "low"},
            input=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": text},
            ],
            text_format=NERResult,
        )
    except Exception:
        return jsonify({"error": "OpenAI sorğusu alınmadı. Açar, model və internet bağlantısını yoxlayın."}), 502

    parsed = response.output_parsed
    if parsed is None:
        return jsonify({"error": "Model strukturlaşdırılmış cavab qaytarmadı."}), 502

    entities = locate_entities(text, parsed.entities)
    counts: dict[str, int] = {}
    for entity in entities:
        counts[entity["label"]] = counts.get(entity["label"], 0) + 1

    return jsonify(
        {
            "text": text,
            "entities": entities,
            "counts": counts,
            "model": model,
        }
    )


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5050, debug=False)
