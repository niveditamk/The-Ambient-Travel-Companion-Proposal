"""Compatibility launcher for the canonical apps/ml-service service.

The project previously had two FastAPI entry points. Keeping the legacy path as
a launcher avoids duplicate simulated ML behavior while preserving old commands.
"""
from __future__ import annotations

import runpy
from pathlib import Path


if __name__ == "__main__":
    canonical = Path(__file__).resolve().parents[1] / "apps" / "ml-service" / "main.py"
    runpy.run_path(str(canonical), run_name="__main__")
