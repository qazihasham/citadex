"""Convert local Sources using Docling, retaining tables and provenance."""

import json
import os
import re
import shutil
from collections.abc import Callable
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory

# Hugging Face reads this setting when imported by Docling.
os.environ["HF_HUB_OFFLINE"] = "1"

from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
from docling.datamodel.base_models import ConversionStatus, InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions
from docling.document_converter import DocumentConverter, PdfFormatOption
from docling_core.types.doc import DocItemLabel, DoclingDocument, FormulaItem, PictureItem, TableItem, TextItem


FORMATS = {
    ".pdf": InputFormat.PDF,
    ".docx": InputFormat.DOCX,
    ".pptx": InputFormat.PPTX,
    ".xlsx": InputFormat.XLSX,
}
LOCATION_TYPES = {".pdf": "page", ".docx": "document", ".pptx": "slide", ".xlsx": "sheet"}


def document_blocks(document: DoclingDocument, suffix: str) -> list[dict]:
    """Expose content blocks with one-based locations and structured table cells.

    DOCX has no stable page layout; its location denotes the whole document.
    Cross-page text is split using Docling's character spans. Tables retain
    their full cell structure and all provenance numbers on each page block.
    """
    blocks = []
    for item, _ in document.iterate_items():
        if not isinstance(item, (TextItem, TableItem)):
            continue
        numbers = sorted({prov.page_no for prov in item.prov})
        if suffix == ".docx":
            numbers = [1]
        if not numbers:
            raise ValueError(f"Missing {LOCATION_TYPES[suffix]} provenance for {item.self_ref}")
        for number in numbers:
            if isinstance(item, TableItem):
                text = item.export_to_markdown(doc=document)
            elif suffix == ".docx" or isinstance(item, FormulaItem):
                # Enrichment replaces text with LaTeX; provenance offsets still
                # describe the original PDF text and must not slice the LaTeX.
                text = item.text
            else:
                text = " ".join(
                    item.text[prov.charspan[0]:prov.charspan[1]]
                    for prov in item.prov if prov.page_no == number
                )
            block = {
                "type": "table" if isinstance(item, TableItem) else item.label.value,
                "text": text,
                "location": {
                    "type": LOCATION_TYPES[suffix],
                    "number": number,
                    "numbers": numbers,
                },
            }
            if isinstance(item, TableItem):
                block["table"] = item.data.model_dump(mode="json")
            blocks.append(block)
    return blocks


def _figure_caption(document: DoclingDocument, picture: PictureItem) -> str:
    caption = picture.caption_text(document) or ""
    if caption.strip():
        return caption
    for reference in picture.children:
        child = reference.resolve(document)
        if isinstance(child, TextItem) and child.text.strip() and (
            child.label == DocItemLabel.CAPTION
            or re.match(r"^(figure|fig\.)\s*\d+", child.text.strip(), re.IGNORECASE)
        ):
            return child.text.strip()
    provenance = picture.prov[0]
    page = document.pages.get(provenance.page_no)
    height = page.size.height if page else 0
    picture_box = provenance.bbox.to_top_left_origin(height)
    candidates = []
    for text in document.texts:
        if not text.text.strip() or not (
            text.label == DocItemLabel.CAPTION
            or re.match(r"^(figure|fig\.)\s*\d+", text.text.strip(), re.IGNORECASE)
        ):
            continue
        for prov in text.prov:
            if prov.page_no != provenance.page_no:
                continue
            box = prov.bbox.to_top_left_origin(height)
            if box.t >= picture_box.b:
                direction, gap = 0, box.t - picture_box.b
            elif box.b <= picture_box.t:
                direction, gap = 1, picture_box.t - box.b
            else:
                continue
            horizontal_gap = max(picture_box.l - box.r, box.l - picture_box.r, 0)
            candidates.append((direction, gap ** 2 + horizontal_gap ** 2, text.text.strip()))
    return min(candidates, key=lambda candidate: candidate[:2])[2] if candidates else ""


def parse_directory(
    in_dir: Path,
    out_dir: Path,
    artifacts_path: Path | None = None,
    *,
    formulas: bool = False,
    figures: bool = False,
    on_progress: Callable[[dict], None] | None = None,
) -> int:
    """Write <original filename>.md and .json for each supported Source."""
    if not in_dir.is_dir():
        raise ValueError(f"Input directory does not exist: {in_dir}")
    os.environ["HF_HUB_OFFLINE"] = "1"
    artifacts_path = artifacts_path or Path(
        os.environ.get("DOCLING_ARTIFACTS_PATH", r"C:\Citadex\docling-models")
    )
    options = PdfPipelineOptions(
        artifacts_path=artifacts_path,
        accelerator_options=AcceleratorOptions(device=AcceleratorDevice.CPU),
        do_ocr=False,
        do_code_enrichment=False,
        do_formula_enrichment=formulas,
        do_picture_classification=False,
        do_picture_description=False,
        generate_page_images=False,
        generate_picture_images=figures,
        images_scale=2.0 if figures else 1.0,
    )
    converter = DocumentConverter(
        allowed_formats=list(FORMATS.values()),
        format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options)},
    )
    out_dir.mkdir(parents=True, exist_ok=True)
    count = 0
    for source in sorted(in_dir.iterdir()):
        suffix = source.suffix.lower()
        if not source.is_file() or suffix not in FORMATS:
            continue
        if on_progress:
            on_progress({"step": "equations"})
        result = converter.convert(source)
        if result.status != ConversionStatus.SUCCESS:
            raise RuntimeError(f"Conversion failed for {source.name}: {result.status.value}")
        if on_progress:
            on_progress({"step": "tables"})
        blocks = document_blocks(result.document, suffix)
        payload = {"source": source.name, "blocks": blocks}
        markdown = result.document.export_to_markdown(image_placeholder="")
        if figures and suffix == ".pdf":
            figure_dir = out_dir / f"{source.name}.figures"
            figure_dir.mkdir(parents=True, exist_ok=True)
            figure_markdown = []
            figure_number = 0
            pictures = [item for item, _ in result.document.iterate_items()
                        if isinstance(item, PictureItem) and item.prov]
            if on_progress:
                on_progress({"step": "figures", "done": 0, "total": len(pictures)})
            for done, item in enumerate(pictures, start=1):
                for prov in item.prov[:1]:
                    image = item.get_image(result.document)
                    if image is None:
                        continue
                    figure_number += 1
                    image_name = f"figure-{figure_number:03d}-page-{prov.page_no}.png"
                    image_path = figure_dir / image_name
                    image.save(image_path, format="PNG")
                    caption = _figure_caption(result.document, item)
                    bbox = prov.bbox.model_dump(mode="json")
                    blocks.append({
                        "type": "figure",
                        "text": caption,
                        "caption": caption,
                        "image": str(image_path.relative_to(out_dir)).replace("\\", "/"),
                        "location": {
                            "type": "page", "number": prov.page_no,
                            "bbox": bbox,
                        },
                    })
                    figure_markdown.append(
                        f"![{caption}]({str(image_path.relative_to(out_dir)).replace(chr(92), '/')})"
                    )
                if on_progress:
                    on_progress({"step": "figures", "done": done, "total": len(pictures)})
            if figure_markdown:
                markdown += "\n\n" + "\n\n".join(figure_markdown)
        (out_dir / f"{source.name}.json").write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        (out_dir / f"{source.name}.md").write_text(
            markdown + "\n", encoding="utf-8"
        )
        count += 1
    return count


def enrich_pdf(
    pdf: Path,
    out_dir: Path,
    artifacts_path: Path | None = None,
    *,
    on_progress: Callable[[dict], None] | None = None,
) -> dict:
    """Enrich one PDF using the existing formula, table and figure extraction."""
    if not pdf.is_file() or pdf.suffix.lower() != ".pdf":
        raise ValueError(f"Expected a PDF file: {pdf}")
    out_dir.mkdir(parents=True, exist_ok=True)
    payload = {"equations": [], "tableRows": [], "figures": []}
    with TemporaryDirectory(prefix="citadex-enrich-") as temporary:
        staging = Path(temporary)
        source = staging / "in"
        source.mkdir()
        shutil.copy2(pdf, source / pdf.name)
        parsed = staging / "out"
        parse_directory(source, parsed, artifacts_path, formulas=True, figures=True,
                        on_progress=on_progress)
        blocks = json.loads((parsed / f"{pdf.name}.json").read_text(encoding="utf-8"))["blocks"]
        table_number = 0
        for block in blocks:
            page = block["location"]["number"]
            if block["type"] == "formula":
                context = " ".join(other["text"] for other in blocks
                                   if other["location"]["number"] == page
                                   and other["type"] not in {"formula", "table", "figure"})
                payload["equations"].append({"page": page, "latex": block["text"], "text": context})
            elif block["type"] == "table":
                if page == block["location"]["numbers"][0]:
                    table_number += 1
                data = block["table"]
                rows = [[""] * data["num_cols"] for _ in range(data["num_rows"])]
                headers = [[] for _ in range(data["num_cols"])]
                header_rows = set()
                for cell in data["table_cells"]:
                    for row in range(cell["start_row_offset_idx"], cell["end_row_offset_idx"]):
                        for col in range(cell["start_col_offset_idx"], cell["end_col_offset_idx"]):
                            rows[row][col] = cell["text"]
                            if cell["column_header"]:
                                header_rows.add(row)
                                if cell["text"] not in headers[col]:
                                    headers[col].append(cell["text"])
                header = [" / ".join(parts) for parts in headers]
                for row, cells in enumerate(rows):
                    if row in header_rows or not any(cells):
                        continue
                    text = "; ".join(f"{label}: {value}" if label else value
                                     for label, value in zip(header, cells))
                    payload["tableRows"].append({
                        "page": page, "table": table_number, "row": row + 1,
                        "header": header, "cells": cells, "text": text,
                    })
            elif block["type"] == "figure":
                image_name = Path(block["image"]).name
                shutil.copy2(parsed / block["image"], out_dir / image_name)
                bbox = block["location"]["bbox"]
                payload["figures"].append({
                    "page": page, "bbox": [bbox[key] for key in ("l", "t", "r", "b")],
                    "caption": block["caption"], "image": image_name,
                })
    temporary_path = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=out_dir,
                                prefix="enrichment-", suffix=".tmp", delete=False) as output:
            temporary_path = Path(output.name)
            json.dump(payload, output, ensure_ascii=False, indent=2)
            output.write("\n")
        temporary_path.replace(out_dir / "enrichment.json")
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)
    if on_progress:
        on_progress({"step": "done"})
    return payload
