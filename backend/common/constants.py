"""Shared constants. Thresholds come from env (contract §0, §6), never literals."""
import os


def thresholds() -> dict:
    return {
        "warn": float(os.environ["TH_WARN"]),
        "danger": float(os.environ["TH_DANGER"]),
        "critical": float(os.environ["TH_CRITICAL"]),
    }


OFFLINE_AFTER_SEC = 60
MAX_CO_PPM = 5000
MAX_READING_POINTS = 500
TS_SANE_WINDOW_SEC = 24 * 3600
READING_TTL_SEC = 7 * 24 * 3600


def status_for(co_ppm: float) -> str:
    t = thresholds()
    if co_ppm >= t["critical"]:
        return "critical"
    if co_ppm >= t["danger"]:
        return "danger"
    if co_ppm >= t["warn"]:
        return "warn"
    return "safe"
