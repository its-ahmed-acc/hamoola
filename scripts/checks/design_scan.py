#!/usr/bin/env python3
"""Design gate: keeps the UI on the design system.

Blocks, outside the token file:
  colour literals      #hex, rgb(), rgba(), hsl(), hsla()
  gradients            linear/radial/conic-gradient()
  emoji                pictographs in UI text
  physical sides       margin-left, padding-right, left:, text-align:left, border-left, float
  off-grid spacing     px values that are not 0, 1, 2, 44 or a multiple of 4
  money without tabular figures   a selector that names money but omits tabular-nums

Prints `path:line: rule: detail`. Exit 0 clean, 1 findings, 2 nothing to scan.
A line carrying `design-scan:ignore` is skipped; use it only with a reason.
"""
import os
import re
import sys

SKIP_DIRS = {
    ".git", "node_modules", "dist", "build", "vendor", "__pycache__",
    ".venv", "venv", "coverage", ".next", ".nuxt",
}
MARKUP_EXT = {".html", ".htm", ".css", ".vue", ".svelte"}
CODE_EXT = {".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx"}
TOKEN_FILES = ("tokens.css",)

COLOUR = re.compile(r"#[0-9a-fA-F]{3,8}\b")
RGB = re.compile(r"\b(rgba?|hsla?)\s*\(")
GRADIENT = re.compile(r"\b(linear|radial|conic)-gradient\s*\(")
EMOJI = re.compile("[\U0001F000-\U0001FAFF\uFE0F\u2B50\u2705\u274C\u26A0]")
PHYSICAL = [
    re.compile(r"\b(margin|padding)-(left|right)\s*:"),
    re.compile(r"(?:^|[;{\s])(left|right)\s*:\s*[-0-9]"),
    re.compile(r"\btext-align\s*:\s*(left|right)\b"),
    re.compile(r"\bborder-(left|right)\b"),
    re.compile(r"\bfloat\s*:\s*(left|right)\b"),
]
SPACING = re.compile(
    r"(?:\b(?:margin|padding)(?:-(?:top|bottom|left|right|inline|block)(?:-(?:start|end))?)?"
    r"|\bgap|\brow-gap|\bcolumn-gap"
    r"|\binset(?:-(?:inline|block)(?:-(?:start|end))?)?"
    r"|\btop|\bbottom|\bleft|\bright)\s*:\s*(-?\d+(?:\.\d+)?)px"
)
GRID_ALLOWED = {0.0, 1.0, 2.0, 44.0}
MONEY_SELECTOR = re.compile(r"(?i)(money|amount|balance|total|price|cost|fee|sum)\b")
RULE_BLOCK = re.compile(r"([^{}]+)\{([^{}]*)\}")


def scan(path, ext, text):
    findings = []
    for number, line in enumerate(text.splitlines(), 1):
        if "design-scan:ignore" in line:
            continue
        where = "%s:%d" % (path, number)
        if COLOUR.search(line):
            findings.append("%s: colour-outside-tokens: %s" % (where, COLOUR.search(line).group(0)))
        if RGB.search(line):
            findings.append("%s: colour-outside-tokens: %s()" % (where, RGB.search(line).group(1)))
        if GRADIENT.search(line):
            findings.append("%s: random-gradient: %s()" % (where, GRADIENT.search(line).group(0).rstrip("(")))
        if EMOJI.search(line):
            findings.append("%s: emoji-in-ui" % where)
        if ext in MARKUP_EXT:
            for pattern in PHYSICAL:
                match = pattern.search(line)
                if match:
                    findings.append("%s: physical-side: %s" % (where, match.group(0).strip()))
                    break
            match = SPACING.search(line)
            if match:
                value = float(match.group(1))
                if value not in GRID_ALLOWED and value % 4 != 0:
                    findings.append("%s: off-grid-spacing: %spx" % (where, match.group(1)))
    if ext == ".css":
        for match in RULE_BLOCK.finditer(text):
            selector, body = match.group(1), match.group(2)
            if MONEY_SELECTOR.search(selector) and "tabular-nums" not in body:
                line = text[: match.start()].count("\n") + 1
                findings.append("%s:%d: money-not-tabular: %s" % (path, line, " ".join(selector.split())[:60]))
    return findings


def main(argv):
    root = argv[1] if len(argv) > 1 else "."
    findings = []
    scanned = 0
    for current, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            ext = os.path.splitext(name)[1].lower()
            if ext not in MARKUP_EXT | CODE_EXT:
                continue
            if name in TOKEN_FILES or name.endswith(".tokens.css"):
                continue
            path = os.path.join(current, name)
            try:
                with open(path, "r", encoding="utf-8", errors="replace") as handle:
                    text = handle.read(2_000_000)
            except OSError:
                continue
            scanned += 1
            findings.extend(scan(path, ext, text))
    if not scanned:
        print("no ui files to scan")
        return 2
    if findings:
        print("\n".join(findings))
        print("%d design finding(s) in %d files scanned" % (len(findings), scanned))
        return 1
    print("%d files scanned, 0 design findings" % scanned)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
