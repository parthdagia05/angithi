"""Photo risk-factor check via Bedrock Converse (docs/06 §1). NEVER measures CO; never raises to the caller.

analyze(image_bytes, fmt) -> dict with is_room, risk, score, hazards, fixes_en, fixes_hi, reasoning.
Provider: env AI_PROVIDER (bedrock default | gemini, contract v1.1). Model ids come from env (CLAUDE.md rule 8)."""
import json
import os
import re

import boto3

DISCLAIMER = "This is a visual risk-factor check. It does not measure carbon monoxide."

SYSTEM_PROMPT = """You are a home-safety assistant for winter carbon-monoxide (CO) risk in Indian homes.
You look at ONE photo of a room and list visible RISK FACTORS for CO build-up.
You do NOT measure CO and must never claim a CO level. You only assess visible risk factors.

Risk factors to look for: a coal/charcoal/wood angithi or sigri burning or unburnt in the room;
gas geyser or gas heater inside a bathroom or small room; LPG stove used for heating;
kerosene/oil heater; generator or vehicle near the room; sealed or blocked windows, vents or
gaps under doors (towels, plastic sheet, taped windows); small room with no visible ventilation;
chimney or flue that looks blocked; multiple sleeping people in a closed room with a heat source.

Scoring: "score" is an integer 0-100.
  0-29 -> risk "low"   (no open combustion source visible, ventilation looks fine)
  30-64 -> risk "medium" (a possible source OR poor ventilation, but not both clearly)
  65-100 -> risk "high"  (a combustion source in a closed/poorly ventilated room)
If the image is not a room or interior (e.g. a face, a document, a landscape), return
"is_room": false, "risk": "low", "score": 0, empty arrays, and say so politely in "reasoning".
Do not guess about things you cannot see. If unsure, lower your confidence in "reasoning".

Respond with ONLY a single JSON object, no markdown fences, no extra text, exactly:
{
  "is_room": true|false,
  "risk": "low"|"medium"|"high",
  "score": <int 0-100>,
  "hazards": [<short English noun phrases, max 6>],
  "fixes_en": [<short imperative English sentences, max 5>],
  "fixes_hi": [<the same fixes in simple spoken Hindi, Devanagari script, max 5>],
  "reasoning": "<1-2 plain English sentences describing what you SAW>"
}
fixes_hi must be simple everyday Hindi a grandmother would understand,
e.g. "खिड़की थोड़ी खोलें", "अंगीठी कमरे के बाहर रखें", "सोने से पहले अंगीठी बुझा दें"."""

USER_TEXT = "Analyse this room photo for CO risk factors. Return the JSON only."
RETRY_TEXT = "Your last answer was not valid JSON. Return ONLY the JSON object."

FALLBACK = {
    "is_room": True, "risk": "medium", "score": 50, "hazards": [],
    "fixes_en": ["Open a window", "Never sleep with a burning angithi in a closed room"],
    "fixes_hi": ["खिड़की खोलें", "बंद कमरे में जलती अंगीठी के साथ कभी न सोएँ"],
    "reasoning": "Automatic analysis was unavailable",
}

_client = None


def _bedrock():
    global _client
    if _client is None:
        _client = boto3.client("bedrock-runtime")
    return _client


def risk_for_score(score: int) -> str:
    return "low" if score < 30 else "medium" if score < 65 else "high"


def _strs(v, n: int, maxlen: int = 160) -> list:
    return [str(x).strip()[:maxlen] for x in v if str(x).strip()][:n] if isinstance(v, list) else []


def parse_answer(text: str):
    """Model text -> validated dict, or None if unusable. Score is trusted over the model's risk label."""
    t = re.sub(r"^```(?:json)?\s*|\s*```$", "", (text or "").strip())
    try:
        d = json.loads(t)
    except (ValueError, TypeError):
        m = re.search(r"\{.*\}", t, re.S)  # tolerate stray prose around the object
        try:
            d = json.loads(m.group(0)) if m else None
        except ValueError:
            d = None
    if not isinstance(d, dict) or not isinstance(d.get("is_room"), bool):
        return None
    if not d["is_room"]:
        return {"is_room": False, "risk": "low", "score": 0, "hazards": [], "fixes_en": [], "fixes_hi": [],
                "reasoning": str(d.get("reasoning") or "This does not look like a room, so no check was done.")[:300]}
    try:
        score = max(0, min(100, int(round(float(d["score"])))))
    except (KeyError, ValueError, TypeError):
        return None
    en, hi = _strs(d.get("fixes_en"), 5), _strs(d.get("fixes_hi"), 5)
    n = min(len(en), len(hi))  # docs/06: same length
    return {"is_room": True, "risk": risk_for_score(score), "score": score, "hazards": _strs(d.get("hazards"), 6),
            "fixes_en": en[:n], "fixes_hi": hi[:n], "reasoning": str(d.get("reasoning") or "")[:300]}


def _ask(image_bytes: bytes, fmt: str, prior=None) -> str:
    """One model call. prior=None -> first try; prior=<previous bad answer> -> the stricter retry."""
    if os.environ.get("AI_PROVIDER", "bedrock") == "gemini":
        from common import gemini
        return gemini.ask(SYSTEM_PROMPT, image_bytes, fmt, USER_TEXT, prior, RETRY_TEXT if prior is not None else None)
    msgs = [{"role": "user", "content": [{"image": {"format": fmt, "source": {"bytes": image_bytes}}}, {"text": USER_TEXT}]}]
    if prior is not None:
        msgs += [{"role": "assistant", "content": [{"text": prior or "(empty)"}]},
                 {"role": "user", "content": [{"text": RETRY_TEXT}]}]
    return _converse(msgs)


def _converse(messages):
    r = _bedrock().converse(modelId=os.environ["BEDROCK_MODEL_ID"], system=[{"text": SYSTEM_PROMPT}],
                            messages=messages, inferenceConfig={"temperature": 0, "maxTokens": 700})
    return r["output"]["message"]["content"][0]["text"]


def analyze(image_bytes: bytes, fmt: str) -> dict:
    """fmt: 'jpeg' or 'png'. Always returns a valid dict (falls back to a safe 'medium' on any failure)."""
    try:
        text = _ask(image_bytes, fmt)
        out = parse_answer(text)
        if out is None:  # retry once with the stricter message
            out = parse_answer(_ask(image_bytes, fmt, prior=text))
        if out is not None:
            return out
    except Exception as e:  # access denied, throttling, timeout...
        print(json.dumps({"error": "ai_failed", "type": type(e).__name__, "msg": str(e)[:200]}))
    return dict(FALLBACK)
