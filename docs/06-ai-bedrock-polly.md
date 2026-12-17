# 06 · AI: Bedrock vision + Polly Hindi voice

## 1. Photo analysis (Bedrock)

**Framing:** a *risk-factor check*, never a CO measurement. The disclaimer is part of every response.

### Call pattern
Use the **Bedrock Converse API** (`bedrock-runtime`, `converse`) with `modelId = $BEDROCK_MODEL_ID`, one user message containing an `image` block (bytes read from S3, `format` = `jpeg`/`png`) and a `text` block, `inferenceConfig = {temperature: 0, maxTokens: 700}`. Use the system prompt below. Do **not** hard-code a model ID. Read it from env, and confirm access on Day 0.

### System prompt (copy verbatim into `backend/common/bedrock.py`)
```
You are a home-safety assistant for winter carbon-monoxide (CO) risk in Indian homes.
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
e.g. "खिड़की थोड़ी खोलें", "अंगीठी कमरे के बाहर रखें", "सोने से पहले अंगीठी बुझा दें".
```

User text block: `"Analyse this room photo for CO risk factors. Return the JSON only."`

### Parsing and safety net (required)
1. Strip code fences if present, `json.loads`.
2. Validate: `risk ∈ {low,medium,high}`, `score` int 0–100, arrays of strings (truncate), `fixes_hi` and `fixes_en` same length (pad/truncate).
3. **Reconcile** `risk` with `score` using the bands above (trust score).
4. On parse failure: retry once with a stricter user message ("Your last answer was not valid JSON. Return ONLY the JSON object."). Still failing → return a safe fallback: `risk:"medium"`, generic fixes ("Open a window", "Never sleep with a burning angithi in a closed room"), `reasoning:"Automatic analysis was unavailable"`. **The UI must never crash on a bad model answer.**
5. Add the `disclaimer` string server-side, not from the model.

### Test set (do this on Day 2)
Collect **12–15 photos** into `backend/tests/photos/` with a `labels.csv` (`file,expected_risk`):
- 4× clearly high (coal angithi in small closed room, geyser in tiny bathroom, taped windows + heater)
- 4× clearly low (open airy room, window open, no heat source)
- 3× ambiguous (heater on, window ajar; kitchen)
- 2× non-room (selfie, document) → `is_room:false`
Write `backend/tests/run_photo_eval.py` to run them through `analyze()` and print a table (expected vs got, score). **Goal: ≥ 80 % correct on the clear ones, 100 % valid JSON.** Tune the prompt (wording only), then freeze it. Put the results in the write-up.

Good photo sources: your own staged photos (safe, e.g. an unlit angithi, a geyser), royalty-free images. Don't use photos of identifiable people.

## 2. Polly (Hindi voice)

- `polly.synthesize_speech(Text=ssml, TextType='ssml', VoiceId='Kajal', Engine='neural', LanguageCode='hi-IN', OutputFormat='mp3')`
- Store at `S3 audio/<sha1(text+voice)>.mp3` (**cache by hash**, so the same fixed warning is synthesised once). Return a presigned GET URL (1 h).
- Wrap text in `<speak>…</speak>` and use `<break time="400ms"/>` between sentences. Keep each audio under ~20 s.
- If Polly errors → return `audioUrl:null`. The UI falls back to the browser's `speechSynthesis` with `lang="hi-IN"` (works offline from AWS and on most phones). **Build this fallback**, since it also covers a Polly access problem on demo day.

### Fixed texts
**Alert warning (Step 1), Hindi:**
> सावधान! आपके कमरे में कार्बन मोनोऑक्साइड का स्तर ख़तरनाक है। कृपया तुरंत खिड़की और दरवाज़ा खोलें, अंगीठी या हीटर बंद करें, और ताज़ी हवा में बाहर जाएँ।

**Photo result speech** = "आपके कमरे का जोखिम {ऊँचा/मध्यम/कम} है।" + the `fixes_hi` joined with pauses + "यह केवल एक जाँच है, कार्बन मोनोऑक्साइड का माप नहीं।"
Map: `high→ऊँचा`, `medium→मध्यम`, `low→कम`.

**Family SMS/Telegram:** per contract §5.

### Quality check
Have a Hindi speaker listen to the three texts on Day 2 (tone, pronunciation of "कार्बन मोनोऑक्साइड"). Adjust spelling/SSML `<phoneme>`/`<sub alias>` if mispronounced. Short, simple sentences sound best.

## 3. Definition of done
- [ ] `/analyze-photo` returns the contract JSON for 15/15 test images (incl. non-room).
- [ ] ≥ 80 % correct on the clear cases; results table saved for the write-up.
- [ ] Hindi audio plays in Chrome desktop and mobile Safari/Chrome; browser-TTS fallback verified by forcing `audioUrl:null`.
- [ ] Latency under ~8 s end-to-end (resize the image client-side; `maxTokens` small).
