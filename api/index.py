"""
M27: MISSION 2027 — Vercel Serverless Function Entrypoint
Routes all /api/* requests through M27BaseHandler.
"""
import sys
from pathlib import Path

# Ensure project root is on sys.path for config & backend_core imports
ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from backend_core import M27BaseHandler  # noqa: E402


class handler(M27BaseHandler):
    pass
