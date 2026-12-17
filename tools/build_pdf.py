#!/usr/bin/env python3
"""Build Angithi-Team-Playbook.pdf from README, docs/*.md, CLAUDE.md and prompts/*.md.

Needs: pip install markdown ; Google Chrome (headless print-to-pdf).
Usage: python tools/build_pdf.py
"""
import re, subprocess, sys, pathlib, markdown

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_HTML = ROOT / "build" / "playbook.html"
OUT_PDF = ROOT / "Angithi-Team-Playbook.pdf"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

PARTS = [
    ("Part A · Product and plan", ["docs/01-overview-and-scope.md", "docs/02-architecture.md", "docs/08-plan-3-days.md"]),
    ("Part B · The contract", ["docs/03-contract.md"]),
    ("Part C · Build guides", ["docs/04-hardware-shreya.md", "docs/05-backend-aws.md", "docs/06-ai-bedrock-polly.md", "docs/07-frontend.md"]),
    ("Part D · Deploy, demo, submit", ["docs/09-deploy-and-integration.md", "docs/10-demo-and-writeup.md"]),
    ("Part E · Agent prompts and shared context", ["CLAUDE.md", "prompts/00-how-to-use-prompts.md", "prompts/hardware-agent.md",
                                                  "prompts/backend-agent.md", "prompts/frontend-ai-agent.md", "prompts/integration-review-agent.md"]),
]

CSS = """
@page { size: A4; margin: 16mm 14mm 16mm 14mm; }
body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; font-size: 10.2pt; line-height: 1.45; color: #1b2433; }
h1 { font-size: 21pt; color: #0f1b2d; border-bottom: 3px solid #ff7a1a; padding-bottom: 4px; margin-top: 0; page-break-before: always; }
h2 { font-size: 14pt; color: #0f1b2d; margin-top: 18px; }
h3 { font-size: 11.5pt; color: #b34a00; }
table { border-collapse: collapse; width: 100%; margin: 8px 0; font-size: 9pt; page-break-inside: auto; }
tr { page-break-inside: avoid; }
th { background: #0f1b2d; color: #fff; text-align: left; padding: 4px 6px; }
td { border: 1px solid #d5dbe5; padding: 4px 6px; vertical-align: top; }
tr:nth-child(even) td { background: #faf6ef; }
code { font-family: Menlo, Consolas, monospace; font-size: 8.6pt; background: #f1ece4; padding: 1px 3px; border-radius: 3px; }
pre { background: #0f1b2d; color: #f4efe6; padding: 8px 10px; border-radius: 6px; font-size: 8pt; line-height: 1.35; white-space: pre-wrap; word-wrap: break-word; page-break-inside: avoid; }
pre code { background: none; color: inherit; padding: 0; font-size: 8pt; }
blockquote { border-left: 4px solid #ff7a1a; margin: 8px 0; padding: 4px 12px; background: #fff4e5; }
img { max-width: 100%; }
hr { border: 0; border-top: 1px solid #d5dbe5; }
.cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; }
.cover h1 { font-size: 44pt; border: 0; page-break-before: avoid; margin: 0; }
.cover .sub { font-size: 15pt; color: #b34a00; margin-top: 6px; }
.cover p { font-size: 11.5pt; max-width: 150mm; }
.part { page-break-before: always; height: 230mm; display: flex; align-items: center; }
.part h1 { page-break-before: avoid; border: 0; font-size: 30pt; color: #b34a00; }
.toc li { margin: 3px 0; }
"""

def render(path):
    text = (ROOT / path).read_text(encoding="utf-8")
    # python-markdown needs a blank line before a list that follows a paragraph
    out, fence = [], False
    for line in text.split("\n"):
        if line.startswith("```"):
            fence = not fence
        if (not fence and out and re.match(r"^(\s*[-*] |\s*\d+\. )", line)
                and out[-1].strip() and not re.match(r"^(\s*[-*] |\s*\d+\. |\s{2,})", out[-1])):
            out.append("")
        out.append(line)
    text = "\n".join(out)
    # inline SVG images so Chrome renders them regardless of base path
    def inline(m):
        svg = (ROOT / "docs" / m.group(1)).read_text(encoding="utf-8")
        return svg
    html = markdown.markdown(text, extensions=["tables", "fenced_code", "sane_lists"])
    html = re.sub(r'<img[^>]*src="(diagrams/[^"]+\.svg)"[^>]*/?>', inline, html)
    return html

def main():
    body = []
    toc = []
    for title, files in PARTS:
        toc.append(f"<li><b>{title}</b><ul>" + "".join(f"<li>{f}</li>" for f in files) + "</ul></li>")
        body.append(f'<div class="part"><h1>{title}</h1></div>')
        for f in files:
            body.append(f"<section>{render(f)}</section>")
    cover = f"""
<div class="cover">
  <h1>Angithi · अंगीठी</h1>
  <div class="sub">Team Playbook · WinterHack · 3-day build</div>
  <p>A winter room-safety system: a cheap CO sensor and a phone photo detect dangerous rooms, speak a Hindi warning, and escalate to family if nobody responds.</p>
  <p><b>Team:</b> Shreya (hardware) · Backend/Infra · Frontend/AI/Demo<br>
  <b>Stack:</b> ESP32 · AWS IoT Core · Lambda · DynamoDB · Step Functions · Bedrock · Polly · SNS · Amplify<br>
  <b>Contract version:</b> v1.0</p>
  <p><i>An early-warning aid. Not a replacement for a certified CO alarm.</i></p>
</div>
<h1 style="page-break-before: always">Contents and how to use this playbook</h1>
<p>Everything the team needs so that hardware, backend and frontend, built separately, join up on the first try. <b>Part B (the contract) is the one page everyone must agree on first.</b> Part E holds the prompts each person gives their coding agent; the same files live in the repo as Markdown.</p>
<ol class="toc">{''.join(toc)}</ol>
"""
    html = f"<!doctype html><html><head><meta charset='utf-8'><title>Angithi Team Playbook</title><style>{CSS}</style></head><body>{cover}{''.join(body)}</body></html>"
    OUT_HTML.parent.mkdir(exist_ok=True)
    OUT_HTML.write_text(html, encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                    f"--print-to-pdf={OUT_PDF}", OUT_HTML.as_uri()], check=True, capture_output=True, timeout=180)
    print("wrote", OUT_PDF)

if __name__ == "__main__":
    sys.exit(main())
