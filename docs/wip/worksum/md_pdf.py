"""One markdown page as a PDF in the summary's style: python3 md_pdf.py <root> <in.md> <out.pdf> <title> [font pt]"""
import os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "py"))
import markdown
root, src, out, title = sys.argv[1:5]; pt = float(sys.argv[5]) if len(sys.argv) > 5 else 10
css = re.search(r'css = """(.*?)"""', open(os.path.join(HERE, "make.py")).read(), re.S).group(1).replace("10.5pt/1.42", "%gpt/1.36" % pt).replace("font-size: 9.5pt", "font-size: %gpt" % (pt - 0.6))
md = open(src).read().replace("](wip/", "](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/wip/")
h = markdown.markdown(md, extensions=["tables", "sane_lists"])
tmp = os.path.join(HERE, "one.html"); open(tmp, "w").write("<!doctype html><html><head><meta charset='utf-8'><title>" + title + "</title><style>" + css + " th:first-child:nth-last-child(4) { width: 14pt; }</style></head><body>" + h + "</body></html>")
subprocess.run(["node", os.path.join(root, "tools", "guide", "pdf.js"), tmp, out], check=True)
