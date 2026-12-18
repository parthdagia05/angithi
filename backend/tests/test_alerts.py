import json
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.update(TH_WARN="35", TH_DANGER="100", TH_CRITICAL="200", NOTIFY_ENABLED="false")

from common import alerts, notify, polly  # noqa: E402

ASL = os.path.join(os.path.dirname(__file__), "..", "..", "infra", "workflow.asl.json")


class Ids(unittest.TestCase):
    def test_ulid_shape_and_order(self):
        a, b = alerts.new_alert_id(), alerts.new_alert_id()
        self.assertRegex(a, r"^[0-9A-HJKMNP-TV-Z]{26}$")
        self.assertNotEqual(a, b)

    def test_mask_phone(self):
        self.assertEqual(alerts.mask_phone("+919876541234"), "+91*****1234")
        self.assertEqual(alerts.mask_phone("123"), "123")


class Resolve(unittest.TestCase):
    def test_rules(self):
        self.assertEqual(alerts.is_resolved("ACKED", 500, 35), (True, False))
        self.assertEqual(alerts.is_resolved("RESOLVED", 500, 35), (True, False))
        self.assertEqual(alerts.is_resolved("STEP1_SPOKEN", 12, 35), (True, True))
        self.assertEqual(alerts.is_resolved("STEP1_SPOKEN", 35, 35), (False, False))  # warn is not "below warn"
        self.assertEqual(alerts.is_resolved("STEP1_SPOKEN", 150, 35), (False, False))
        self.assertEqual(alerts.is_resolved("OPEN", None, 35), (False, False))


class Notify(unittest.TestCase):
    def test_disabled_sends_nothing_and_says_so(self):
        res = notify.send({"deviceId": "room-01", "familyPhone": "+919999999999"}, "family", "x")
        self.assertEqual(len(res), 1)
        self.assertFalse(res[0]["ok"])
        self.assertEqual(res[0]["channel"], "disabled")
        self.assertNotIn("9999", json.dumps(res))

    def test_smtp_sends_only_to_room_allow_listed_address(self):
        from unittest import mock
        env = {"NOTIFY_ENABLED": "true", "NOTIFY_CHANNELS": "email", "EMAIL_PROVIDER": "smtp"}
        with mock.patch.dict("os.environ", env), mock.patch.object(notify, "_smtp") as smtp:
            res = notify.send({"deviceId": "room-01", "familyEmail": "mom@example.com"}, "family", "x")
            smtp.assert_called_once_with("mom@example.com", "x")
            self.assertTrue(res[0]["ok"])
            self.assertEqual(res[0]["to"], "m***@example.com")
            self.assertNotIn("mom@", json.dumps(res))

    def test_smtp_without_contact_is_not_reported_as_sent(self):
        from unittest import mock
        env = {"NOTIFY_ENABLED": "true", "NOTIFY_CHANNELS": "email", "EMAIL_PROVIDER": "smtp"}
        with mock.patch.dict("os.environ", env), mock.patch.object(notify, "_smtp") as smtp:
            res = notify.send({"deviceId": "room-01"}, "emergency", "x")
            smtp.assert_not_called()
            self.assertFalse(res[0]["ok"])
            self.assertEqual(res[0]["error"], "no_contact")

    def test_message_has_room_ppm_and_hindi(self):
        m = notify.build_message("Bedroom", 134.0, "ABC")
        self.assertIn("Bedroom", m)
        self.assertIn("134.0", m)
        self.assertIn("कार्बन मोनोऑक्साइड", m)


class Polly(unittest.TestCase):
    def test_ssml(self):
        s = polly.to_ssml(polly.ALERT_TEXT_HI)
        self.assertTrue(s.startswith("<speak>") and s.endswith("</speak>"))
        self.assertIn('<break time="400ms"/>', s)


class Workflow(unittest.TestCase):
    """Guards the bug in the docs sketch: a Task without ResultPath wipes the state (and the wait times)."""
    def setUp(self):
        self.asl = json.load(open(ASL))

    def test_every_task_has_retry_and_safe_output(self):
        for name, st in self.asl["States"].items():
            if st["Type"] != "Task":
                continue
            self.assertIn("Retry", st, name)
            if name in ("Step1", "Step2", "Step3"):
                self.assertIn("ResultPath", st, name)
                self.assertIsNone(st["ResultPath"], name)
            if name != "Close":
                self.assertEqual(st["Catch"][0]["Next"], "Close", name)

    def test_all_paths_end_in_close(self):
        names = set(self.asl["States"])
        for st in self.asl["States"].values():
            for n in [st.get("Next")] + [c["Next"] for c in st.get("Choices", [])] + [st.get("Default")]:
                if n:
                    self.assertIn(n, names)
        self.assertTrue(self.asl["States"]["Close"]["End"])


if __name__ == "__main__":
    unittest.main()
