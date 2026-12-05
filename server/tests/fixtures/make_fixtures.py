"""Creates the sample files used by the upload tests.

Run from app/server:  python tests/fixtures/make_fixtures.py
Needs python-docx, python-pptx and pymupdf (tools/requirements.txt of the workspace).
"""
from pathlib import Path

import pymupdf as fitz
from docx import Document
from pptx import Presentation
from pptx.util import Inches

OUT = Path(__file__).parent

PARAGRAPHS = [
    "Photosynthesis is the process by which green plants use light energy to turn "
    "carbon dioxide and water into glucose and oxygen. It takes place mainly in the "
    "chloroplasts of leaf cells, which contain the green pigment chlorophyll.",
    "The light-dependent reactions happen in the thylakoid membranes. They capture "
    "light energy, split water molecules and release oxygen as a by-product, while "
    "producing ATP and NADPH for the next stage.",
    "The Calvin cycle takes place in the stroma. It uses ATP and NADPH to fix carbon "
    "dioxide into three-carbon sugars, which the plant combines into glucose and "
    "stores as starch.",
]


def make_pdf():
    doc = fitz.open()
    for para in PARAGRAPHS[:2]:
        page = doc.new_page()
        page.insert_textbox(fitz.Rect(72, 72, 540, 760), para * 2, fontsize=12)
    doc.save(OUT / "sample.pdf")


def make_scanned_pdf():
    # Pages with only drawings and no text layer, like a scanned document.
    doc = fitz.open()
    for _ in range(3):
        page = doc.new_page()
        page.draw_rect(fitz.Rect(72, 72, 540, 400), color=(0, 0, 0), fill=(0.8, 0.8, 0.8))
    doc.save(OUT / "scanned.pdf")


def make_docx():
    doc = Document()
    doc.add_heading("Photosynthesis", level=1)
    for para in PARAGRAPHS:
        doc.add_paragraph(para)
    doc.save(OUT / "sample.docx")


def make_pptx():
    prs = Presentation()
    for i, para in enumerate(PARAGRAPHS, start=1):
        slide = prs.slides.add_slide(prs.slide_layouts[1])
        slide.shapes.title.text = f"Photosynthesis part {i} & summary"
        slide.placeholders[1].text = para
    prs.save(OUT / "sample.pptx")


def make_text_files():
    (OUT / "sample.txt").write_text("\n\n".join(PARAGRAPHS), encoding="utf-8")
    (OUT / "sample.md").write_text(
        "# Photosynthesis\n\n" + "\n\n".join(f"- {p}" for p in PARAGRAPHS), encoding="utf-8"
    )
    (OUT / "too-short.txt").write_text("Only one short sentence.", encoding="utf-8")
    # A Windows program renamed to .pdf: starts with "MZ", not "%PDF-".
    (OUT / "fake.pdf").write_bytes(b"MZ" + bytes(500))


if __name__ == "__main__":
    make_pdf()
    make_scanned_pdf()
    make_docx()
    make_pptx()
    make_text_files()
    print("fixtures written to", OUT)
