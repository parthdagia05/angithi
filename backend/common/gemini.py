"""Gemini vision provider for the photo check (contract v1.1, AI_PROVIDER=gemini).
The API key is read from SSM SecureString at runtime and sent in a header: never in env, git or logs."""
import base64
import json
import os
import time
import urllib.error
import urllib.request

import boto3

_key = None
ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


def _api_key() -> str:
    global _key
    if _key is None:
        name = os.environ.get("GEMINI_KEY_PARAM", "/angithi/gemini_key")
        _key = boto3.client("ssm").get_parameter(Name=name, WithDecryption=True)["Parameter"]["Value"]
    return _key


def build_request(system: str, image_bytes: bytes, fmt: str, user_text: str, prior=None, retry_text=None) -> dict:
    contents = [{"role": "user", "parts": [
        {"inline_data": {"mime_type": f"image/{fmt}", "data": base64.b64encode(image_bytes).decode()}},
        {"text": user_text}]}]
    if prior is not None and retry_text:  # one stricter retry, same conversation (docs/06)
        contents += [{"role": "model", "parts": [{"text": prior or "(empty)"}]},
                     {"role": "user", "parts": [{"text": retry_text}]}]
    return {"system_instruction": {"parts": [{"text": system}]}, "contents": contents,
            "generationConfig": {"temperature": 0, "maxOutputTokens": 2048, "responseMimeType": "application/json"}}


def _post(model: str, body: dict) -> dict:
    req = urllib.request.Request(ENDPOINT.format(model=model), data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", "x-goog-api-key": _api_key()})
    try:
        return json.loads(urllib.request.urlopen(req, timeout=12).read())
    except urllib.error.HTTPError as e:
        if e.code not in (429, 503):
            raise
        time.sleep(1)  # one quick retry on a demand spike; total stays under API Gateway's 29 s cap
        return json.loads(urllib.request.urlopen(req, timeout=12).read())


def extract_text(resp: dict) -> str:
    parts = resp["candidates"][0]["content"]["parts"]
    return "".join(p.get("text", "") for p in parts)


def ask(system, image_bytes, fmt, user_text, prior=None, retry_text=None) -> str:
    body = build_request(system, image_bytes, fmt, user_text, prior, retry_text)
    return extract_text(_post(os.environ["GEMINI_MODEL"], body))
