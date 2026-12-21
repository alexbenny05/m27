"""
M27: MISSION 2027 — Local Development Server
Uses SQLite locally by default, or Supabase if SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY are set.
"""
from http.server import ThreadingHTTPServer

import config
from backend_core import M27BaseHandler, STORE


def run_server() -> None:
    STORE.init_db()
    server = ThreadingHTTPServer((config.HOST, config.PORT), M27BaseHandler)
    mode = "SUPABASE" if config.USE_SUPABASE else f"SQLite ({config.DB_PATH})"
    print("=" * 64)
    print("  M27: MISSION 2027 — CLASSIFIED RECRUITMENT SERVER")
    print(f"  Portal URL : http://{config.HOST}:{config.PORT}/")
    print(f"  Admin URL  : http://{config.HOST}:{config.PORT}/admin")
    print(f"  Admin Key  : {config.ADMIN_KEY}")
    print(f"  Database   : {mode}")
    print("=" * 64)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[SHUTDOWN] M27 server terminated.")
        server.server_close()


if __name__ == "__main__":
    run_server()
