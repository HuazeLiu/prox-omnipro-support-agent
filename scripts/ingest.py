#!/usr/bin/env python3
"""Build the local manual index and page visual assets.

The script intentionally uses PyMuPDF because it extracts text, tables, image
blocks, and page renders from the same coordinate system without extra services.
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

try:
    import fitz  # PyMuPDF
except ImportError:
    print(
        "PyMuPDF is required for ingestion. Install it with: python3 -m pip install PyMuPDF",
        file=sys.stderr,
    )
    raise


ROOT = Path(__file__).resolve().parents[1]
FILES_DIR = ROOT / "files"
DATA_DIR = ROOT / "data"
PUBLIC_DIR = ROOT / "public" / "extracted"
INDEX_PATH = DATA_DIR / "index.json"
ANNOTATIONS_PATH = DATA_DIR / "manual-annotations.json"

PDFS = [
    FILES_DIR / "owner-manual.pdf",
    FILES_DIR / "quick-start-guide.pdf",
    FILES_DIR / "selection-chart.pdf",
]


@dataclass
class PageSection:
    start: int
    end: int
    title: str


OWNER_SECTIONS = [
    PageSection(1, 1, "Cover"),
    PageSection(2, 6, "Safety"),
    PageSection(7, 7, "Specifications"),
    PageSection(8, 9, "Controls"),
    PageSection(10, 23, "MIG / Flux-Cored Wire Welding"),
    PageSection(24, 33, "TIG / Stick Welding"),
    PageSection(34, 41, "Welding Tips"),
    PageSection(42, 47, "Maintenance and Troubleshooting"),
    PageSection(48, 48, "Parts List"),
]


def stable_id(*parts: Any) -> str:
    return hashlib.sha1("|".join(map(str, parts)).encode("utf-8")).hexdigest()[:12]


def normalize_text(text: str) -> str:
    text = text.replace("\u00a0", " ").replace("\u200a", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def source_section(source: str, page: int) -> str:
    if source == "owner-manual.pdf":
        for section in OWNER_SECTIONS:
            if section.start <= page <= section.end:
                return section.title
    if source == "quick-start-guide.pdf":
        return "Quick Start Guide"
    if source == "selection-chart.pdf":
        return "Welder Setup Selection Chart"
    return "Manual"


def table_to_markdown(table: Any) -> str:
    rows = table.extract()
    clean_rows = [[normalize_text(cell or "") for cell in row] for row in rows]
    clean_rows = [row for row in clean_rows if any(row)]
    if not clean_rows:
        return ""
    width = max(len(row) for row in clean_rows)
    normalized = [row + [""] * (width - len(row)) for row in clean_rows]
    header = normalized[0]
    body = normalized[1:]
    lines = [
        "| " + " | ".join(header) + " |",
        "| " + " | ".join(["---"] * width) + " |",
    ]
    lines.extend("| " + " | ".join(row) + " |" for row in body)
    return "\n".join(lines)


def chunk_text(text: str, max_chars: int = 1300, overlap: int = 180) -> list[str]:
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        if not current:
            current = paragraph
            continue
        if len(current) + len(paragraph) + 2 <= max_chars:
            current += "\n\n" + paragraph
        else:
            chunks.append(current)
            current = (current[-overlap:] + "\n\n" + paragraph) if len(current) > overlap else paragraph
    if current:
        chunks.append(current)
    return chunks


def render_page(page: fitz.Page, source_slug: str, page_number: int) -> str:
    output = PUBLIC_DIR / f"{source_slug}-p{page_number:02d}.png"
    pix = page.get_pixmap(matrix=fitz.Matrix(1.7, 1.7), alpha=False)
    pix.save(output)
    return f"/extracted/{output.name}"


def extract_image_blocks(page: fitz.Page, source_slug: str, page_number: int) -> list[dict[str, Any]]:
    images: list[dict[str, Any]] = []
    raw = page.get_text("rawdict")
    image_index = 0
    for block in raw.get("blocks", []):
        if block.get("type") != 1:
            continue
        bbox = fitz.Rect(block["bbox"])
        if bbox.width < 80 or bbox.height < 80:
            continue
        image_index += 1
        output = PUBLIC_DIR / f"{source_slug}-p{page_number:02d}-img{image_index:02d}.png"
        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), clip=bbox, alpha=False)
        pix.save(output)
        images.append(
            {
                "id": stable_id(source_slug, page_number, image_index, bbox),
                "kind": "extracted-image",
                "url": f"/extracted/{output.name}",
                "caption": f"{source_slug} page {page_number} image {image_index}",
                "bbox": [round(v, 2) for v in bbox],
            }
        )
    return images


def visual_keywords(source: str, page: int, text: str) -> list[str]:
    haystack = f"{source} {source_section(source, page)} {text}".lower()
    keywords = []
    checks = {
        "front panel controls": ["controls", "front panel", "wire feed", "voltage"],
        "polarity wiring": ["polarity", "torch", "workpiece", "ground clamp", "electrode"],
        "troubleshooting chart": ["troubleshooting", "problem", "possible causes", "likely solutions"],
        "duty cycle": ["duty cycle", "rated output", "amperage"],
        "setup chart": ["selection-chart", "chart", "thickness", "material"],
        "wire feed mechanism": ["wire feed", "spool", "drive", "tension"],
        "stick setup": ["stick", "electrode holder"],
        "tig setup": ["tig", "tig torch"],
    }
    for label, terms in checks.items():
        if any(term in haystack for term in terms):
            keywords.append(label)
    return keywords


def manual_annotations() -> list[dict[str, Any]]:
    """Load source-pinned curated annotations for visual-only pages."""

    if not ANNOTATIONS_PATH.exists():
        return []
    return json.loads(ANNOTATIONS_PATH.read_text(encoding="utf-8"))


def build_index() -> dict[str, Any]:
    DATA_DIR.mkdir(exist_ok=True)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

    pages: list[dict[str, Any]] = []
    chunks: list[dict[str, Any]] = []
    images: list[dict[str, Any]] = []

    for pdf_path in PDFS:
        if not pdf_path.exists():
            continue
        source = pdf_path.name
        source_slug = pdf_path.stem.replace("_", "-")
        doc = fitz.open(pdf_path)
        for page_index, page in enumerate(doc):
            page_number = page_index + 1
            page_text = normalize_text(page.get_text("text"))
            table_markdown: list[str] = []
            try:
                found_tables = page.find_tables()
                for table in found_tables.tables:
                    md = table_to_markdown(table)
                    if md:
                        table_markdown.append(md)
            except Exception:
                table_markdown = []

            full_text = page_text
            if table_markdown:
                full_text += "\n\nTables:\n" + "\n\n".join(table_markdown)

            page_image_url = render_page(page, source_slug, page_number)
            page_images = [
                {
                    "id": stable_id(source, page_number, "page"),
                    "kind": "page-render",
                    "url": page_image_url,
                    "caption": f"{source}, page {page_number}",
                }
            ]
            page_images.extend(extract_image_blocks(page, source_slug, page_number))
            images.extend({**img, "source": source, "page": page_number} for img in page_images)

            section = source_section(source, page_number)
            keywords = visual_keywords(source, page_number, full_text)
            page_record = {
                "source": source,
                "page": page_number,
                "section": section,
                "text": full_text,
                "tables": table_markdown,
                "images": [img["id"] for img in page_images],
                "visual_keywords": keywords,
            }
            pages.append(page_record)

            text_chunks = chunk_text(full_text) if full_text else []
            if not text_chunks:
                text_chunks = [
                    f"Visual-only page for {source}, page {page_number}. Section: {section}."
                ]
            for chunk_index, chunk in enumerate(text_chunks):
                chunks.append(
                    {
                        "id": stable_id(source, page_number, chunk_index),
                        "source": source,
                        "page": page_number,
                        "section": section,
                        "text": chunk,
                        "image_ids": [img["id"] for img in page_images],
                        "visual_keywords": keywords,
                    }
                )

    image_by_source_page = {
        (img["source"], img["page"]): img["id"]
        for img in images
        if img["kind"] == "page-render"
    }
    for annotation in manual_annotations():
        source = annotation["source"]
        page = annotation["page"]
        image_ids = []
        if (source, page) in image_by_source_page:
            image_ids.append(image_by_source_page[(source, page)])
        if source == "product-inside.webp":
            images.append(
                {
                    "id": "product-inside-reference",
                    "source": source,
                    "page": 0,
                    "kind": "product-photo",
                    "url": "/product-inside.webp",
                    "caption": "Vulcan OmniPro 220 inside panel product photo",
                }
            )
            image_ids.append("product-inside-reference")
        chunks.append(
            {
                "id": annotation["id"],
                "source": source,
                "page": page,
                "section": annotation["section"],
                "text": annotation["text"] + "\nKeywords: " + ", ".join(annotation["terms"]),
                "image_ids": image_ids,
                "visual_keywords": ["setup chart", "wire feed mechanism"],
                "annotation": True,
            }
        )

    return {
        "version": 1,
        "generated_by": "scripts/ingest.py",
        "sources": [pdf.name for pdf in PDFS if pdf.exists()],
        "pages": pages,
        "chunks": chunks,
        "images": images,
    }


def main() -> None:
    index = build_index()
    INDEX_PATH.write_text(json.dumps(index, indent=2, ensure_ascii=False), encoding="utf-8")
    print(
        f"Wrote {INDEX_PATH.relative_to(ROOT)} with "
        f"{len(index['pages'])} pages, {len(index['chunks'])} chunks, "
        f"{len(index['images'])} images."
    )


if __name__ == "__main__":
    main()
