"""OCR of a scanned public-domain PDF into the CCEL-style text file that library-ccel.ts reads (data/raw/ccel/<name>.txt).
Usage: python3 scripts/ingest/ocr-pdf.py <name> <pdf> "<Title>" "<Creator>"   (needs: pip install rapidocr-onnxruntime; pdftoppm)"""
import os, subprocess, sys, tempfile, glob
from rapidocr_onnxruntime import RapidOCR

name, pdf, title, creator = sys.argv[1:5]
ocr = RapidOCR()
out = []
with tempfile.TemporaryDirectory() as d:
    subprocess.run(["pdftoppm", "-r", "200", "-png", pdf, f"{d}/p"], check=True)
    for f in sorted(glob.glob(f"{d}/p-*.png")):
        r, _ = ocr(f)
        lines = [x[1] for x in (r or [])]
        out.append(" ".join(lines))
text = "\n\n".join(t for t in out if t.strip())
os.makedirs("data/raw/ccel", exist_ok=True)
with open(f"data/raw/ccel/{name}.txt", "w", encoding="utf8") as fh:
    fh.write(f"   Title: {title}\n   Creator(s): {creator}\n   Rights: Public Domain\n\n{title.upper()}\n\n{text}\n")
print(name, len(text.split()), "words")
