#!/usr/bin/env python3
"""Best-effort dependency check for the PDF ingestion script."""

from __future__ import annotations

import importlib.util
import subprocess
import sys
from pathlib import Path


def main() -> None:
    if importlib.util.find_spec("fitz"):
        return

    requirements = Path(__file__).resolve().parents[1] / "requirements.txt"
    print("PyMuPDF is not installed. Installing Python ingestion dependency...")
    commands = [
        [sys.executable, "-m", "pip", "install", "-q", "-r", str(requirements)],
        [sys.executable, "-m", "pip", "install", "--user", "-q", "-r", str(requirements)],
    ]
    for command in commands:
        try:
            subprocess.check_call(command)
            return
        except subprocess.CalledProcessError:
            continue

    raise SystemExit(
        "Could not install PyMuPDF automatically. Run `python3 -m pip install -r requirements.txt`, "
        "then rerun `npm run ingest`."
    )


if __name__ == "__main__":
    main()
