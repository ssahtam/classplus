#!/usr/bin/env python3
"""สร้างสำเนาโค้ดสำหรับเผยแพร่สาธารณะจาก HEAD (ไม่มีประวัติเก่า ไม่มีบันทึกภายใน).

ใช้: python scripts/make_public_snapshot.py <โฟลเดอร์ปลายทางที่ยังไม่มีอยู่>
คัดลอกเฉพาะรายการใน ALLOW (allow-list) แล้วตรวจว่าไม่มีอีเมลส่วนตัว/คีย์ลับหลุดไป — ไม่ push ให้
"""
import fnmatch
import os
import re
import subprocess
import sys

ALLOW = [
    "src/*", "public/*", "lib/*", "supabase/*.sql", "supabase/migrations/*", "supabase/rollback/*", "supabase/tests/*",
    "docs/screenshots/*",
    "scripts/auto_check.py", "scripts/synth_sounds.py", "scripts/make_public_snapshot.py",
    "scripts/audit_pages_smoke.mts", "scripts/render_class_kids.mts", "scripts/verify_*.mts", "scripts/fixtures/*",
    ".env.example", ".gitignore", ".vercelignore", "README.md", "DESIGN_SYSTEM.md",
    "package.json", "package-lock.json", "tsconfig.json", "next.config.ts", "eslint.config.mjs", "schema.sql",
]
# .gitignore ของชุดสาธารณะ (ของ repo หลักมีรายชื่อไฟล์ภายในจึงไม่คัดลอก)
PUBLIC_GITIGNORE = "\n".join([
    "node_modules/", ".next/", ".next-*/", "out/", "build/", "coverage/", ".vercel/", ".data/",
    ".env", ".env.*", "!.env.example", "*.tsbuildinfo", "next-env.d.ts", "*.log", ".DS_Store", "",
]).encode()
SECRETS = re.compile(
    r"[A-Za-z0-9._%+-]+@(gmail|hotmail|yahoo|outlook|icloud)\.com|sb_secret_[A-Za-z0-9_-]{15,}"
    r"|\b(sk|rk)_(live|test)_[A-Za-z0-9]{20,}|\bwhsec_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35}"
    r"|gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----"
)


def git(*args, **kw):
    return subprocess.run(["git", *args], check=True, capture_output=True, **kw).stdout


def main(dest):
    if os.path.exists(dest):
        sys.exit(f"ปลายทางมีอยู่แล้ว: {dest}")
    files = [f for f in git("ls-files", "-z").decode().split("\0") if f]
    picked = [f for f in files if any(fnmatch.fnmatchcase(f, pat) for pat in ALLOW)]
    problems = []
    for rel in picked:
        data = git("show", f"HEAD:{rel}")
        if rel == ".gitignore":
            data = PUBLIC_GITIGNORE
        if rel == "README.md":
            data = data.replace(b"teacher-hub", b"classplus")  # ชื่อ repo สาธารณะ
        try:
            hit = SECRETS.search(data.decode("utf-8"))
            if hit:
                problems.append(f"{rel}: {hit.group(0)[:6]}…")
        except UnicodeDecodeError:
            pass
        out = os.path.join(dest, rel)
        os.makedirs(os.path.dirname(out) or dest, exist_ok=True)
        with open(out, "wb") as fh:
            fh.write(data)
    print(f"คัดลอก {len(picked)} จาก {len(files)} ไฟล์ → {dest}")
    if problems:
        print("พบข้อความที่ไม่ควรเผยแพร่:")
        print("\n".join(problems))
        sys.exit(1)
    print("ไม่พบอีเมลส่วนตัวหรือคีย์ลับ")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(os.path.abspath(sys.argv[1]))
