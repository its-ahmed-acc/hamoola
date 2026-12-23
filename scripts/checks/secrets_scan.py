#!/usr/bin/env python3
"""Secret scan. Finds credentials that must never be committed.

Prints one line per finding as `path:line: rule` and never the secret itself.
Exit 0 when clean, 1 when something is found, 2 when there was nothing to scan.
"""
import os
import re
import sys

SKIP_DIRS = {
    ".git", "node_modules", "dist", "build", "vendor", "__pycache__",
    ".venv", "venv", ".mypy_cache", ".pytest_cache", ".ruff_cache", "coverage",
}
SCAN_EXT = {
    "", ".md", ".txt", ".json", ".yml", ".yaml", ".toml", ".ini", ".cfg",
    ".env", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte",
    ".html", ".css", ".sh", ".py", ".rb", ".go", ".java", ".kt", ".sql", ".xml",
}
MAX_BYTES = 2_000_000

PATTERNS = [
    ("aws-access-key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("github-token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{30,}\b")),
    ("github-fine-grained", re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b")),
    ("openai-key", re.compile(r"\bsk-[A-Za-z0-9_\-]{20,}\b")),
    ("slack-token", re.compile(r"\bxox[baprs]-[A-Za-z0-9\-]{10,}\b")),
    ("google-api-key", re.compile(r"\bAIza[0-9A-Za-z_\-]{35}\b")),
    ("stripe-live-key", re.compile(r"\b(sk|rk)_live_[A-Za-z0-9]{16,}\b")),
    ("private-key", re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----")),
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}")),
    ("assigned-secret", re.compile(
        r"(?i)\b(api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd)\b"
        r"\s*[:=]\s*['\"]([^'\"]{8,})['\"]")),
]
SAFE_VALUES = (
    "process.env", "os.environ", "getenv", "import.meta", "{{", "${", "%s",
    "example", "changeme", "placeholder", "your-", "xxxx", "dummy", "redacted",
    "****", "<", ">", "test", "fake", "none", "null",
)


def is_text_file(path, name):
    if name.startswith(".env"):
        return True
    _, ext = os.path.splitext(name)
    return ext.lower() in SCAN_EXT


def scan_file(path):
    findings = []
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as handle:
            text = handle.read(MAX_BYTES)
    except OSError:
        return findings
    for number, line in enumerate(text.splitlines(), 1):
        if "secrets-scan:ignore" in line:
            continue
        for rule, pattern in PATTERNS:
            match = pattern.search(line)
            if not match:
                continue
            if rule == "assigned-secret":
                value = match.group(2).strip().lower()
                if any(token in value for token in SAFE_VALUES):
                    continue
            findings.append("%s:%d: %s" % (path, number, rule))
    return findings


def main(argv):
    root = argv[1] if len(argv) > 1 else "."
    findings = []
    scanned = 0
    for current, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            path = os.path.join(current, name)
            if name.endswith((".png", ".jpg", ".jpeg", ".gif", ".webp", ".pdf", ".zip", ".apk", ".woff", ".woff2", ".ico", ".lock")):
                continue
            if not is_text_file(path, name):
                continue
            scanned += 1
            findings.extend(scan_file(path))
    if not scanned:
        print("no files to scan")
        return 2
    if findings:
        print("\n".join(findings))
        print("%d secret finding(s) in %d files scanned" % (len(findings), scanned))
        return 1
    print("%d files scanned, 0 secrets" % scanned)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
