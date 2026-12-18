import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.update(TH_WARN="35", TH_DANGER="100", TH_CRITICAL="200", BEDROCK_MODEL_ID="test-model", NOTIFY_ENABLED="false")

from common import bedrock, notify  # noqa: E402
import photo_handler  # noqa: E402

GOOD = {"is_room": True, "risk": "high", "score": 82, "hazards": ["coal angithi", "sealed window"],
        "fixes_en": ["Open a window slightly", "Keep the angithi outside"],
        "fixes_hi": ["खिड़की थोड़ी खोलें", "अंगीठी कमरे के बाहर रखें"], "reasoning": "A coal angithi burns in a small closed room."}


class FakeClient:
    def __init__(self, *answers):
        self.answers, self.calls = list(answers), []

    def converse(self, **kw):
        self.calls.append(kw)
        a = self.answers.pop(0)
        if isinstance(a, Exception):
            raise a
        return {"output": {"message": {"content": [{"text": a if isinstance(a, str) else json.dumps(a)}]}}}


class Parse(unittest.TestCase):
    def test_good_and_fenced(self):
        self.assertEqual(bedrock.parse_answer(json.dumps(GOOD))["score"], 82)
        self.assertEqual(bedrock.parse_answer("```json\n" + json.dumps(GOOD) + "\n```")["risk"], "high")
        self.assertEqual(bedrock.parse_answer("Sure! " + json.dumps(GOOD))["score"], 82)

    def test_score_wins_over_model_risk_label(self):
        d = dict(GOOD, risk="low", score=90)
        self.assertEqual(bedrock.parse_answer(json.dumps(d))["risk"], "high")
        self.assertEqual(bedrock.parse_answer(json.dumps(dict(GOOD, risk="high", score=10)))["risk"], "low")
        for score, risk in ((29, "low"), (30, "medium"), (64, "medium"), (65, "high")):
            self.assertEqual(bedrock.risk_for_score(score), risk)

    def test_clamps_truncates_and_equalises(self):
        d = dict(GOOD, score=250, hazards=list("abcdefghij"), fixes_en=["a", "b", "c"], fixes_hi=["x"])
        o = bedrock.parse_answer(json.dumps(d))
        self.assertEqual((o["score"], len(o["hazards"]), len(o["fixes_en"]), len(o["fixes_hi"])), (100, 6, 1, 1))

    def test_not_a_room(self):
        o = bedrock.parse_answer(json.dumps({"is_room": False, "risk": "high", "score": 99, "hazards": ["x"]}))
        self.assertEqual((o["is_room"], o["risk"], o["score"], o["hazards"]), (False, "low", 0, []))

    def test_garbage_is_none(self):
        for bad in ("", "nope", "{}", '{"is_room": true}', '{"is_room":"yes"}', None):
            self.assertIsNone(bedrock.parse_answer(bad))


class Analyze(unittest.TestCase):
    def run_with(self, *answers):
        bedrock._client = FakeClient(*answers)
        return bedrock.analyze(b"img", "jpeg"), bedrock._client

    def test_happy_path_uses_env_model_and_prompt(self):
        out, c = self.run_with(GOOD)
        self.assertEqual(out["risk"], "high")
        self.assertEqual(c.calls[0]["modelId"], "test-model")
        self.assertEqual(c.calls[0]["system"][0]["text"], bedrock.SYSTEM_PROMPT)
        self.assertEqual(c.calls[0]["inferenceConfig"], {"temperature": 0, "maxTokens": 700})

    def test_retries_once_on_bad_json(self):
        out, c = self.run_with("not json", GOOD)
        self.assertEqual((out["score"], len(c.calls)), (82, 2))
        self.assertIn("not valid JSON", c.calls[1]["messages"][-1]["content"][0]["text"])

    def test_two_bad_answers_give_safe_fallback(self):
        out, c = self.run_with("bad", "worse")
        self.assertEqual((out["risk"], out["reasoning"], len(c.calls)), ("medium", "Automatic analysis was unavailable", 2))

    def test_bedrock_error_gives_fallback_not_exception(self):
        out, _ = self.run_with(RuntimeError("AccessDenied"))
        self.assertEqual(out["risk"], "medium")
        self.assertEqual(len(out["fixes_en"]), len(out["fixes_hi"]))


class Speech(unittest.TestCase):
    def test_text(self):
        t = photo_handler.speech_text("high", ["खिड़की खोलें", "अंगीठी बाहर रखें।"])
        self.assertTrue(t.startswith("आपके कमरे का जोखिम ऊँचा है।"))
        self.assertIn("कार्बन मोनोऑक्साइड का माप नहीं", t)
        self.assertNotIn("।।", t)


class Photo(unittest.TestCase):
    def test_upload_url_rejects_other_types(self):
        r = photo_handler.upload_url({"contentType": "application/pdf"})
        self.assertEqual(r["statusCode"], 400)

    def test_analyze_rejects_bad_keys(self):
        for k in (None, "other/x.jpg", "photos/../x.jpg", "photos/a.gif"):
            self.assertEqual(photo_handler.analyze_photo({"key": k})["statusCode"], 400)

    def test_photo_message_never_invents_ppm(self):
        m = notify.build_message("Bedroom", None, "ID1")
        self.assertIn("risk factors", m)
        self.assertNotIn("ppm", m)


if __name__ == "__main__":
    unittest.main()


class GeminiProvider(unittest.TestCase):
    def setUp(self):
        from common import gemini
        self.g = gemini
        self.posted = []
        os.environ.update(AI_PROVIDER="gemini", GEMINI_MODEL="g-test")
        self._orig = gemini._post
        gemini._post = lambda model, body: (self.posted.append((model, body)), self.reply.pop(0))[1]

    def tearDown(self):
        self.g._post = self._orig
        os.environ["AI_PROVIDER"] = "bedrock"

    @staticmethod
    def wrap(text):
        return {"candidates": [{"content": {"parts": [{"text": text}]}}]}

    def test_request_shape_and_no_key_in_body(self):
        b = self.g.build_request("SYS", b"\x89PNG", "png", "hello")
        self.assertEqual(b["system_instruction"]["parts"][0]["text"], "SYS")
        self.assertEqual(b["contents"][0]["parts"][0]["inline_data"]["mime_type"], "image/png")
        self.assertEqual(b["generationConfig"]["temperature"], 0)
        self.assertNotIn("key", json.dumps(b).lower().replace("responsemimetype", ""))

    def test_analyze_uses_gemini_model_and_prompt(self):
        self.reply = [self.wrap(json.dumps(GOOD))]
        out = bedrock.analyze(b"img", "jpeg")
        self.assertEqual((out["risk"], self.posted[0][0]), ("high", "g-test"))
        self.assertEqual(self.posted[0][1]["system_instruction"]["parts"][0]["text"], bedrock.SYSTEM_PROMPT)

    def test_retry_then_fallback(self):
        self.reply = [self.wrap("nope"), self.wrap("still nope")]
        out = bedrock.analyze(b"img", "jpeg")
        self.assertEqual((out["reasoning"], len(self.posted)), ("Automatic analysis was unavailable", 2))
        self.assertEqual(self.posted[1][1]["contents"][-1]["parts"][0]["text"], bedrock.RETRY_TEXT)

    def test_provider_error_gives_fallback(self):
        self.reply = []  # pop from empty -> IndexError inside _post stub
        self.assertEqual(bedrock.analyze(b"img", "jpeg")["risk"], "medium")
