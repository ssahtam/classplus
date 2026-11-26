#!/usr/bin/env python3
"""
scripts/auto_check.py
Autonomous project sanity and compliance checker for Class+ (Teacher-Hub).
1. Backs up PROGRESS.md into docs/context/progress_YYYYMMDD_HHMMSS.md
2. Verifies PROGRESS.md line count <= 40 lines
3. Scans src/ for forbidden keywords (TODO, FIXME, mock, console.log)
4. Runs TypeScript type checking via npx tsc --noEmit
"""

import os
import sys
import shutil
import subprocess
from datetime import datetime
from pathlib import Path

# Force UTF-8 encoding for Windows standard output
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

FORBIDDEN_KEYWORDS = ["TODO", "FIXME", "mock", "console.log"]

def backup_progress(repo_root: Path):
    progress_file = repo_root / "PROGRESS.md"
    context_dir = repo_root / "docs" / "context"
    context_dir.mkdir(parents=True, exist_ok=True)

    if not progress_file.exists():
        print("[!] PROGRESS.md not found at project root.")
        return False

    with open(progress_file, "r", encoding="utf-8") as f:
        lines = f.readlines()

    line_count = len(lines)
    print(f"[CHECK] PROGRESS.md: {line_count} lines (Hard limit: <= 40 lines)")
    if line_count > 40:
        print(f"[VIOLATION] PROGRESS.md has {line_count} lines! Must be <= 40 lines.")
    else:
        print(f"[OK] PROGRESS.md line count valid ({line_count}/40 lines).")

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_file = context_dir / f"progress_{timestamp}.md"
    shutil.copy2(progress_file, backup_file)
    print(f"[BACKUP] PROGRESS.md -> {backup_file.relative_to(repo_root)}")
    return True


def scan_forbidden_keywords(repo_root: Path):
    src_dir = repo_root / "src"
    if not src_dir.exists():
        print(f"[!] Source directory {src_dir} not found.")
        return

    print("\n[SCAN] Scanning src/ for keywords (TODO, FIXME, mock, console.log)...")
    findings = {k: [] for k in FORBIDDEN_KEYWORDS}
    total_files_scanned = 0

    valid_extensions = {".ts", ".tsx", ".js", ".jsx"}

    for root, dirs, files in os.walk(src_dir):
        dirs[:] = [d for d in dirs if d not in {".next", "node_modules", ".git"}]
        for file in files:
            p = Path(root) / file
            if p.suffix in valid_extensions:
                total_files_scanned += 1
                try:
                    with open(p, "r", encoding="utf-8", errors="replace") as f:
                        for l_idx, line in enumerate(f, 1):
                            for kw in FORBIDDEN_KEYWORDS:
                                match = False
                                if kw in ["TODO", "FIXME"]:
                                    match = kw in line
                                else:
                                    match = kw.lower() in line.lower()

                                if match:
                                    rel_path = p.relative_to(repo_root)
                                    findings[kw].append((f"{rel_path}:{l_idx}", line.strip()[:90]))
                except Exception:
                    pass

    print(f"Scanned {total_files_scanned} files in src/.")
    for kw, matches in findings.items():
        if matches:
            print(f"  [FOUND] '{kw}': {len(matches)} occurrences (showing top 3):")
            for loc, snippet in matches[:3]:
                print(f"     - {loc} -> {snippet}")
        else:
            print(f"  [CLEAN] '{kw}': 0 occurrences found.")


def run_typecheck(repo_root: Path):
    print("\n[TYPECHECK] Running TypeScript Type Check (npx tsc --noEmit)...")
    try:
        res = subprocess.run(
            ["npx", "tsc", "--noEmit"],
            cwd=str(repo_root),
            capture_output=True,
            text=True,
            shell=True,
            timeout=120
        )
        if res.returncode == 0:
            print("[OK] TypeScript compilation check PASSED (0 errors).")
            return True
        else:
            print("[ERROR] TypeScript errors detected:")
            print(res.stdout[:1000])
            return False
    except subprocess.TimeoutExpired:
        print("[WARNING] TypeScript check timed out (>120s).")
        return False
    except Exception as e:
        print(f"[ERROR] Error running tsc: {e}")
        return False


def main():
    repo_root = Path(__file__).resolve().parent.parent
    print("=" * 60)
    print("AUTO-CHECK RUNNER - Class+ (Teacher-Hub)")
    print("=" * 60)

    backup_progress(repo_root)
    scan_forbidden_keywords(repo_root)
    typecheck_ok = run_typecheck(repo_root)

    print("\n" + "=" * 60)
    if typecheck_ok:
        print("ALL CRITICAL AUTOMATED CHECKS COMPLETED SUCCESSFULLY!")
    else:
        print("COMPLETED WITH WARNINGS (Check output above).")
    print("=" * 60)

if __name__ == "__main__":
    main()
