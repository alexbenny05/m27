"""
M27: MISSION 2027 — Central Configuration
Supports both Local Development (SQLite) and Production (Vercel + Supabase).
"""
import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "public"
DB_PATH = Path(os.environ.get("M27_DB_PATH", str(BASE_DIR / "m27_data.db")))
PORT = int(os.environ.get("M27_PORT", os.environ.get("PORT", "8080")))
HOST = os.environ.get("M27_HOST", "127.0.0.1")

# ==============================================================================
# SUPABASE CONFIGURATION (Set in Vercel Environment Variables)
# ==============================================================================
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
USE_SUPABASE = bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)

# ==============================================================================
# EVENT CONFIGURATION (Easy to edit)
# ==============================================================================
EVENT_CONFIG = {
    "eventName": "M27 – MISSION 2027",
    "organizer": "μLEARN VISAT",
    "missionPeriod": "25.12.2026 – 31.12.2026",
    "commencementDate": "25 DECEMBER 2026",
    "tagline": "DON'T JUST ENTER 2027. BECOME SOMEONE NEW.",
    "secondaryTagline": "Seven Days. Seven Missions. A New Beginning.",
    # CONFIGURE_OFFICIAL_ORGANIZER_EMAIL: Replace placeholder with official μLEARN VISAT email before launch
    "organizerEmail": os.environ.get(
        "M27_ORGANIZER_EMAIL",
        "[OFFICIAL_M27_EMAIL_NOT_YET_CONFIGURED]"
    ),
    "defaultRecruitmentOpen": os.environ.get("M27_RECRUITMENT_OPEN", "true").lower() in ("1", "true", "yes"),
}


# ==============================================================================
# SECURITY KEYS (Always set M27_SECRET_KEY & M27_ADMIN_KEY in Vercel env vars!)
# ==============================================================================
def _load_or_create_key(env_name: str, filename: str, nbytes: int = 32) -> str:
    env_val = os.environ.get(env_name, "").strip()
    if env_val:
        return env_val
    key_file = BASE_DIR / filename
    if key_file.exists():
        return key_file.read_text(encoding="utf-8").strip()
    generated = secrets.token_urlsafe(nbytes)
    try:
        key_file.write_text(generated, encoding="utf-8")
    except OSError:
        # Read-only filesystem (e.g., Vercel serverless without env var configured)
        pass
    return generated


SECRET_KEY = _load_or_create_key("M27_SECRET_KEY", ".m27_secret")
ADMIN_KEY = _load_or_create_key("M27_ADMIN_KEY", ".m27_admin_key", nbytes=24)

PUZZLE_ANSWER = "CURIOSITY"
TOKEN_TTL_SECONDS = 7200  # 2 hours clearance window after solving puzzle
