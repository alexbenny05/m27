"""
M27: MISSION 2027 — Shared Backend Core
Works identically on:
1. Vercel Serverless Functions (api/index.py) + Supabase Postgres
2. Local Python HTTP Server (server.py) + SQLite or Supabase
"""
import csv
import hashlib
import hmac
import io
import json
import mimetypes
import re
import sqlite3
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse

import config

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
VALID_YEARS = {"1st Year", "2nd Year", "3rd Year", "4th Year", "PG / Other"}

_rate_lock = threading.Lock()
_rate_buckets: dict[str, list[float]] = {}
RATE_LIMIT_WINDOW = 600
RATE_LIMIT_MAX = 12


# ==============================================================================
# STORAGE ADAPTERS (Supabase PostgREST or Local SQLite)
# ==============================================================================
class SupabaseStore:
    def _request(self, method: str, path: str, body: dict | None = None, extra_headers: dict | None = None):
        url = f"{config.SUPABASE_URL}/rest/v1/{path.lstrip('/')}"
        headers = {
            "apikey": config.SUPABASE_SERVICE_ROLE_KEY,
            "Authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}",
            "Content-Type": "application/json",
        }
        if extra_headers:
            headers.update(extra_headers)
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8")
            try:
                err_json = json.loads(raw)
            except Exception:
                err_json = {"message": raw}
            return e.code, err_json

    def init_db(self) -> None:
        # Schema is initialized via supabase_schema.sql in Supabase SQL Editor
        pass

    def is_recruitment_open(self) -> bool:
        status, data = self._request("GET", "m27_settings?key=eq.recruitment_open&select=value")
        if status == 200 and isinstance(data, list) and len(data) > 0:
            return data[0].get("value") == "1"
        return True

    def set_recruitment_open(self, is_open: bool) -> bool:
        val = "1" if is_open else "0"
        status, _ = self._request(
            "POST",
            "m27_settings?on_conflict=key",
            body={"key": "recruitment_open", "value": val},
            extra_headers={"Prefer": "resolution=merge-duplicates"},
        )
        return status in (200, 201, 204)

    def register_agent(self, full_name: str, email: str, department: str, academic_year: str, codename: str, ip_hash: str):
        status, data = self._request(
            "POST",
            "rpc/register_m27_agent",
            body={
                "p_full_name": full_name,
                "p_email": email,
                "p_department": department,
                "p_academic_year": academic_year,
                "p_codename": codename,
                "p_ip_hash": ip_hash,
            },
        )
        if status == 200 and isinstance(data, dict):
            code = int(data.get("code", 200))
            if data.get("ok"):
                return 201, {
                    "agentId": data["agentId"],
                    "fullName": data["fullName"],
                    "codename": data.get("codename") or "UNASSIGNED",
                    "status": "RECRUIT",
                    "clearance": "LEVEL 01",
                    "commencement": config.EVENT_CONFIG["commencementDate"],
                    "registeredAt": data.get("registeredAt"),
                }
            return code, {"error": data.get("error", "ERROR"), "message": data.get("message", "REGISTRATION FAILED.")}
        return 500, {"error": "SERVER_ERROR", "message": "SUPABASE ARCHIVE ERROR."}

    def list_registrations(self) -> list[dict]:
        status, data = self._request(
            "GET",
            "m27_registrations?select=agent_id,full_name,email,department,academic_year,codename,created_at&order=id.asc",
        )
        if status == 200 and isinstance(data, list):
            return [
                {
                    "agentId": r["agent_id"],
                    "fullName": r["full_name"],
                    "email": r["email"],
                    "department": r["department"],
                    "academicYear": r["academic_year"],
                    "codename": r.get("codename") or "",
                    "createdAt": r["created_at"],
                }
                for r in data
            ]
        return []


class SQLiteStore:
    def _get_db(self) -> sqlite3.Connection:
        conn = sqlite3.connect(config.DB_PATH, timeout=15.0, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def init_db(self) -> None:
        conn = self._get_db()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS registrations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    agent_id TEXT UNIQUE NOT NULL,
                    full_name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    department TEXT NOT NULL,
                    academic_year TEXT NOT NULL,
                    codename TEXT DEFAULT '',
                    agreed INTEGER NOT NULL DEFAULT 1,
                    ip_hash TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_registrations_email_lower ON registrations(LOWER(email));"
            )
            existing = conn.execute(
                "SELECT value FROM settings WHERE key = 'recruitment_open';"
            ).fetchone()
            if existing is None:
                default_val = "1" if config.EVENT_CONFIG["defaultRecruitmentOpen"] else "0"
                conn.execute(
                    "INSERT INTO settings (key, value) VALUES ('recruitment_open', ?);",
                    (default_val,),
                )
        finally:
            conn.close()

    def is_recruitment_open(self) -> bool:
        conn = self._get_db()
        try:
            row = conn.execute("SELECT value FROM settings WHERE key = 'recruitment_open';").fetchone()
            return (row["value"] == "1") if row else True
        finally:
            conn.close()

    def set_recruitment_open(self, is_open: bool) -> bool:
        new_state = "1" if is_open else "0"
        conn = self._get_db()
        try:
            conn.execute(
                "INSERT INTO settings (key, value) VALUES ('recruitment_open', ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value;",
                (new_state,),
            )
            return True
        finally:
            conn.close()

    def register_agent(self, full_name: str, email: str, department: str, academic_year: str, codename: str, ip_hash: str):
        conn = self._get_db()
        try:
            conn.execute("BEGIN IMMEDIATE;")
            row_open = conn.execute("SELECT value FROM settings WHERE key = 'recruitment_open';").fetchone()
            if row_open and row_open["value"] != "1":
                conn.execute("ROLLBACK;")
                return 403, {
                    "error": "RECRUITMENT_CLOSED",
                    "message": "RECRUITMENT WINDOW CLOSED. M27 HAS STOPPED ACCEPTING NEW AGENTS.",
                }

            dup = conn.execute(
                "SELECT agent_id FROM registrations WHERE LOWER(email) = LOWER(?);",
                (email,),
            ).fetchone()
            if dup is not None:
                conn.execute("ROLLBACK;")
                return 409, {
                    "error": "DUPLICATE_EMAIL",
                    "message": "THIS EMAIL IS ALREADY ENROLLED IN THE M27 ARCHIVE.",
                }

            row = conn.execute("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM registrations;").fetchone()
            next_num = int(row["next_id"])
            agent_id = f"M27-AG-{next_num:03d}"
            created_at = datetime.now(timezone.utc).isoformat()

            conn.execute(
                """
                INSERT INTO registrations
                    (agent_id, full_name, email, department, academic_year, codename, agreed, ip_hash, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?);
                """,
                (agent_id, full_name, email, department, academic_year, codename, ip_hash, created_at),
            )
            conn.execute("COMMIT;")
            return 201, {
                "agentId": agent_id,
                "fullName": full_name,
                "codename": codename or "UNASSIGNED",
                "status": "RECRUIT",
                "clearance": "LEVEL 01",
                "commencement": config.EVENT_CONFIG["commencementDate"],
                "registeredAt": created_at,
            }
        except sqlite3.IntegrityError:
            try:
                conn.execute("ROLLBACK;")
            except Exception:
                pass
            return 409, {
                "error": "DUPLICATE_EMAIL",
                "message": "THIS EMAIL IS ALREADY ENROLLED IN THE M27 ARCHIVE.",
            }
        finally:
            conn.close()

    def list_registrations(self) -> list[dict]:
        conn = self._get_db()
        try:
            rows = conn.execute(
                """
                SELECT agent_id, full_name, email, department, academic_year, codename, created_at
                FROM registrations
                ORDER BY id ASC;
                """
            ).fetchall()
            return [
                {
                    "agentId": r["agent_id"],
                    "fullName": r["full_name"],
                    "email": r["email"],
                    "department": r["department"],
                    "academicYear": r["academic_year"],
                    "codename": r["codename"] or "",
                    "createdAt": r["created_at"],
                }
                for r in rows
            ]
        finally:
            conn.close()


STORE = SupabaseStore() if config.USE_SUPABASE else SQLiteStore()


# ==============================================================================
# AUTHENTICATION & TOKEN HELPERS
# ==============================================================================
def sign_clearance_token() -> str:
    issued_at = str(int(time.time()))
    sig = hmac.new(
        config.SECRET_KEY.encode("utf-8"),
        f"M27_CLEARANCE:{issued_at}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"{issued_at}.{sig}"


def verify_clearance_token(token: str) -> bool:
    if not token or "." not in token:
        return False
    parts = token.split(".", 1)
    if len(parts) != 2:
        return False
    issued_str, provided_sig = parts
    if not issued_str.isdigit():
        return False
    issued_at = int(issued_str)
    now = int(time.time())
    if issued_at > now + 60 or (now - issued_at) > config.TOKEN_TTL_SECONDS:
        return False
    expected_sig = hmac.new(
        config.SECRET_KEY.encode("utf-8"),
        f"M27_CLEARANCE:{issued_str}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected_sig, provided_sig)


def hash_ip(ip: str) -> str:
    return hmac.new(
        config.SECRET_KEY.encode("utf-8"),
        ip.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:16]


def check_rate_limit(ip_hash: str) -> bool:
    now = time.time()
    with _rate_lock:
        timestamps = _rate_buckets.get(ip_hash, [])
        timestamps = [t for t in timestamps if now - t < RATE_LIMIT_WINDOW]
        if len(timestamps) >= RATE_LIMIT_MAX:
            _rate_buckets[ip_hash] = timestamps
            return False
        timestamps.append(now)
        _rate_buckets[ip_hash] = timestamps
        return True


# ==============================================================================
# BASE REQUEST HANDLER (Shared by Vercel Serverless & Local Server)
# ==============================================================================
class M27BaseHandler(BaseHTTPRequestHandler):
    server_version = "M27-Terminal/2.0"

    def log_message(self, format: str, *args) -> None:
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.address_string()} - {format % args}")

    def _send_security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "no-referrer")

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._send_security_headers()
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None
        if length <= 0 or length > 32768:
            return None
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
            return data if isinstance(data, dict) else None
        except Exception:
            return None

    def _is_admin_authorized(self) -> bool:
        auth = self.headers.get("Authorization", "")
        token = ""
        if auth.startswith("Bearer "):
            token = auth[7:].strip()
        elif self.headers.get("X-Admin-Key"):
            token = self.headers.get("X-Admin-Key", "").strip()
        if not token:
            return False
        return hmac.compare_digest(token, config.ADMIN_KEY)

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/api/status":
            self._handle_status()
            return
        if path == "/api/admin/registrations":
            self._handle_admin_registrations()
            return
        if path == "/api/admin/export.csv":
            self._handle_admin_export_csv()
            return
        self._serve_static(path)

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path == "/api/puzzle/verify":
            self._handle_puzzle_verify()
            return
        if path == "/api/register":
            self._handle_register()
            return
        if path == "/api/admin/recruitment":
            self._handle_admin_recruitment_toggle()
            return
        self._send_json(404, {"error": "ENDPOINT_NOT_FOUND"})

    def _handle_status(self) -> None:
        self._send_json(
            200,
            {
                "recruitmentOpen": STORE.is_recruitment_open(),
                "eventName": config.EVENT_CONFIG["eventName"],
                "organizer": config.EVENT_CONFIG["organizer"],
                "missionPeriod": config.EVENT_CONFIG["missionPeriod"],
                "commencementDate": config.EVENT_CONFIG["commencementDate"],
                "tagline": config.EVENT_CONFIG["tagline"],
                "secondaryTagline": config.EVENT_CONFIG["secondaryTagline"],
                "organizerEmail": config.EVENT_CONFIG["organizerEmail"],
            },
        )

    def _handle_puzzle_verify(self) -> None:
        data = self._read_json_body()
        if not data:
            self._send_json(400, {"valid": False, "message": "INVALID TRANSMISSION PAYLOAD."})
            return
        answer = re.sub(r"\s+", "", str(data.get("answer", "")).strip().upper())
        if answer == config.PUZZLE_ANSWER:
            self._send_json(
                200,
                {
                    "valid": True,
                    "clearanceToken": sign_clearance_token(),
                    "message": "DECRYPTION SUCCESSFUL.",
                },
            )
        else:
            self._send_json(
                401,
                {"valid": False, "message": "SIGNAL MISMATCH. COGNITIVE KEY INVALID."},
            )

    def _handle_register(self) -> None:
        client_ip = self.headers.get("X-Forwarded-For", self.client_address[0]).split(",")[0].strip()
        ip_h = hash_ip(client_ip)
        if not check_rate_limit(ip_h):
            self._send_json(429, {"error": "RATE_LIMITED", "message": "TRANSMISSION THROTTLED. WAIT BEFORE RETRYING."})
            return

        data = self._read_json_body()
        if not data:
            self._send_json(400, {"error": "INVALID_PAYLOAD", "message": "MALFORMED DOSSIER DATA."})
            return

        if str(data.get("website", "")).strip() or str(data.get("fax", "")).strip():
            self._send_json(400, {"error": "REJECTED", "message": "AUTOMATED SUBMISSION REJECTED."})
            return

        clearance_token = str(data.get("clearanceToken", "")).strip()
        if not verify_clearance_token(clearance_token):
            self._send_json(
                403,
                {
                    "error": "UNAUTHORIZED_CLEARANCE",
                    "message": "CLEARANCE TOKEN EXPIRED OR INVALID. COMPLETE DECRYPTION PROTOCOL FIRST.",
                },
            )
            return

        full_name = str(data.get("fullName", "")).strip()
        email = str(data.get("email", "")).strip().lower()
        department = str(data.get("department", "")).strip()
        academic_year = str(data.get("academicYear", "")).strip()
        codename = str(data.get("codename", "")).strip()
        agreed = bool(data.get("agreed", False))

        if len(full_name) < 2 or len(full_name) > 100:
            self._send_json(400, {"error": "VALIDATION_ERROR", "message": "ENTER YOUR FULL LEGAL NAME (2-100 CHARS)."})
            return
        if not EMAIL_REGEX.match(email) or len(email) > 160:
            self._send_json(400, {"error": "VALIDATION_ERROR", "message": "ENTER A VALID EMAIL ADDRESS."})
            return
        if len(department) < 2 or len(department) > 80:
            self._send_json(400, {"error": "VALIDATION_ERROR", "message": "ENTER YOUR DEPARTMENT / BRANCH."})
            return
        if academic_year not in VALID_YEARS:
            self._send_json(400, {"error": "VALIDATION_ERROR", "message": "SELECT A VALID ACADEMIC YEAR."})
            return
        if len(codename) > 32:
            self._send_json(400, {"error": "VALIDATION_ERROR", "message": "CODENAME MUST BE 32 CHARACTERS OR FEWER."})
            return
        if not agreed:
            self._send_json(400, {"error": "VALIDATION_ERROR", "message": "YOU MUST ACKNOWLEDGE THE M27 MISSION DIRECTIVE."})
            return

        status_code, payload = STORE.register_agent(full_name, email, department, academic_year, codename, ip_h)
        self._send_json(status_code, payload)

    def _handle_admin_registrations(self) -> None:
        if not self._is_admin_authorized():
            self._send_json(401, {"error": "UNAUTHORIZED", "message": "INVALID ADMIN CLEARANCE KEY."})
            return
        registrations = STORE.list_registrations()
        self._send_json(
            200,
            {
                "recruitmentOpen": STORE.is_recruitment_open(),
                "count": len(registrations),
                "registrations": registrations,
            },
        )

    def _handle_admin_export_csv(self) -> None:
        if not self._is_admin_authorized():
            self._send_json(401, {"error": "UNAUTHORIZED", "message": "INVALID ADMIN CLEARANCE KEY."})
            return
        registrations = STORE.list_registrations()
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["Agent ID", "Full Name", "Email", "Department", "Academic Year", "Codename", "Registered At (UTC)"])
        for r in registrations:
            writer.writerow(
                [r["agentId"], r["fullName"], r["email"], r["department"], r["academicYear"], r["codename"], r["createdAt"]]
            )
        csv_bytes = buf.getvalue().encode("utf-8-sig")
        self.send_response(200)
        self.send_header("Content-Type", "text/csv; charset=utf-8")
        self.send_header("Content-Disposition", 'attachment; filename="m27-agents-export.csv"')
        self.send_header("Content-Length", str(len(csv_bytes)))
        self.send_header("Cache-Control", "no-store")
        self._send_security_headers()
        self.end_headers()
        self.wfile.write(csv_bytes)

    def _handle_admin_recruitment_toggle(self) -> None:
        if not self._is_admin_authorized():
            self._send_json(401, {"error": "UNAUTHORIZED", "message": "INVALID ADMIN CLEARANCE KEY."})
            return
        data = self._read_json_body()
        if data is None or "open" not in data:
            self._send_json(400, {"error": "INVALID_PAYLOAD", "message": "EXPECTED {\"open\": true|false}."})
            return
        is_open = bool(data["open"])
        STORE.set_recruitment_open(is_open)
        self._send_json(200, {"recruitmentOpen": is_open})

    def _serve_static(self, path: str) -> None:
        if path in ("/", ""):
            rel_path = "index.html"
        elif path == "/admin":
            rel_path = "admin.html"
        else:
            rel_path = path.lstrip("/")

        try:
            target = (config.STATIC_DIR / rel_path).resolve()
            target.relative_to(config.STATIC_DIR.resolve())
        except Exception:
            self._send_json(403, {"error": "FORBIDDEN"})
            return

        if not target.exists() or not target.is_file():
            self._send_json(404, {"error": "NOT_FOUND"})
            return

        mime_type, _ = mimetypes.guess_type(str(target))
        if target.suffix == ".js":
            mime_type = "application/javascript; charset=utf-8"
        elif target.suffix == ".css":
            mime_type = "text/css; charset=utf-8"
        elif target.suffix == ".svg":
            mime_type = "image/svg+xml"
        elif not mime_type:
            mime_type = "application/octet-stream"

        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime_type)
        self.send_header("Content-Length", str(len(data)))
        self._send_security_headers()
        self.end_headers()
        self.wfile.write(data)
