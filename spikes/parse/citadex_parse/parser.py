"""Convert local Sources using Docling, retaining tables and provenance."""

import json
import ctypes
import os
import re
import shutil
from math import hypot
from collections.abc import Callable
from pathlib import Path
from statistics import median
from tempfile import NamedTemporaryFile, TemporaryDirectory
from typing import NamedTuple

# Hugging Face reads this setting when imported by Docling.
os.environ["HF_HUB_OFFLINE"] = "1"

from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
from docling.datamodel.base_models import ConversionStatus, InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions
from docling.document_converter import DocumentConverter, PdfFormatOption
from docling_core.types.doc import CodeItem, DocItemLabel, DoclingDocument, FormulaItem, PictureItem, TableItem, TextItem
import pypdfium2 as pdfium


FORMATS = {
    ".pdf": InputFormat.PDF,
    ".docx": InputFormat.DOCX,
    ".pptx": InputFormat.PPTX,
    ".xlsx": InputFormat.XLSX,
}
LOCATION_TYPES = {".pdf": "page", ".docx": "document", ".pptx": "slide", ".xlsx": "sheet"}
class CharacterBox(NamedTuple):
    text: str
    left: float
    top: float
    right: float
    bottom: float
    origin: float | None = None
    baseline: float | None = None
    advance: float | None = None
    monospaced: bool | None = None
    space_width: float | None = None


def _origin(character: CharacterBox) -> float:
    return character.origin if character.origin is not None else character.left


def _baseline(character: CharacterBox) -> float:
    return character.baseline if character.baseline is not None else character.bottom
LANGUAGE_EXTENSIONS = {
    ".py": "python", ".json": "json", ".js": "javascript", ".jsx": "javascript",
    ".ts": "typescript", ".tsx": "typescript", ".c": "c", ".h": "c",
    ".cc": "cpp", ".cpp": "cpp", ".hpp": "cpp", ".java": "java",
    ".html": "html", ".css": "css", ".sh": "bash", ".sql": "sql",
    ".rs": "rust", ".go": "go", ".yaml": "yaml", ".yml": "yaml",
    ".xml": "xml", ".tex": "latex", ".rb": "ruby", ".php": "php",
}
LANGUAGE_NAMES = {
    "python": "python", "javascript": "javascript", "typescript": "typescript",
    "json": "json", "java": "java", "c++": "cpp", "cpp": "cpp", "c#": "csharp",
    "c": "c", "html": "html", "css": "css", "bash": "bash", "shell": "bash",
    "sql": "sql", "rust": "rust", "go": "go", "yaml": "yaml", "xml": "xml",
    "latex": "latex", "ruby": "ruby", "php": "php",
}


def document_blocks(document: DoclingDocument, suffix: str) -> list[dict]:
    """Expose content blocks with one-based locations and structured table cells.

    DOCX has no stable page layout; its location denotes the whole document.
    Cross-page text is split using Docling's character spans. Tables retain
    their full cell structure and all provenance numbers on each page block.
    """
    blocks = []
    for item, _ in document.iterate_items():
        if not isinstance(item, (TextItem, TableItem, CodeItem)):
            continue
        numbers = sorted({prov.page_no for prov in item.prov})
        if suffix == ".docx":
            numbers = [1]
        if not numbers:
            raise ValueError(f"Missing {LOCATION_TYPES[suffix]} provenance for {item.self_ref}")
        for number in numbers:
            if isinstance(item, TableItem):
                text = item.export_to_markdown(doc=document)
            elif suffix == ".docx" or isinstance(item, (FormulaItem, CodeItem)):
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
            if isinstance(item, CodeItem):
                if suffix == ".pdf":
                    provenance = next(prov for prov in item.prov if prov.page_no == number)
                    page = document.pages.get(number)
                    page_height = page.size.height if page else 0
                    box = provenance.bbox.to_top_left_origin(page_height)
                    block["location"]["bbox"] = [box.l, box.t, box.r, box.b]
                block["caption"] = item.caption_text(document) or ""
            blocks.append(block)
    return blocks


def _group_character_lines(characters: list[CharacterBox]) -> list[list[CharacterBox]]:
    if not characters:
        return []
    heights = [char.bottom - char.top for char in characters
               if char.bottom > char.top and not char.text.isspace()]
    tolerance = (median(heights) if heights else 10) * 0.55
    ordered = sorted(characters, key=lambda character: (_baseline(character), _origin(character)))
    lines: list[list[CharacterBox]] = []
    baselines: list[float] = []
    for character in ordered:
        baseline = _baseline(character)
        if not lines or abs(baseline - baselines[-1]) > tolerance:
            lines.append([character])
            baselines.append(baseline)
        else:
            lines[-1].append(character)
            baselines[-1] = median(_baseline(item) for item in lines[-1])
    return [sorted(line, key=_origin) for line in lines]


def _line_text(line: list[CharacterBox]) -> str:
    return "".join(character.text for character in line)


def _positioned_line_text(line: list[CharacterBox]) -> str:
    if not line:
        return ""
    space_widths = [char.advance for char in line if char.text == " " and char.advance and char.advance > 0]
    if not space_widths:
        space_widths = [char.space_width for char in line if char.space_width and char.space_width > 0]
    space_width = median(space_widths) if space_widths else median(
        char.right - char.left for char in line if char.right > char.left)
    output = [line[0].text]
    for previous, current in zip(line, line[1:]):
        # Loose PDF character boxes include side bearings; ink gaps do not.
        end = _origin(previous) + previous.advance if previous.advance is not None else previous.right
        gap = _origin(current) - end
        if not previous.text.isspace() and not current.text.isspace() and gap >= space_width - 0.01:
            output.append(" ")
        output.append(current.text)
    return "".join(output)


def _filename_language(text: str) -> str | None:
    match = re.fullmatch(r"\s*(?:file\s*:\s*)?[\w.-]+(\.[A-Za-z0-9]+)\s*", text)
    return LANGUAGE_EXTENSIONS.get(match.group(1).lower()) if match else None


def _caption_language(caption: str) -> str | None:
    for name, language in LANGUAGE_NAMES.items():
        if re.search(rf"\b{re.escape(name)}\b", caption, re.IGNORECASE):
            return language
    return None


def rebuild_code_listing(
    characters: list[CharacterBox], bbox: tuple[float, float, float, float], caption: str = "",
) -> dict:
    """Rebuild a PDF Code listing from positioned text-layer characters.

    Character boxes and the CodeItem bbox use top-left page coordinates.
    """
    characters = [CharacterBox(*char) for char in characters]
    left, top, right, bottom = bbox
    nearby = [char for char in characters if left - 2 <= (char.left + char.right) / 2 <= right + 2
              and top - 35 <= (char.top + char.bottom) / 2 <= bottom]
    all_lines = _group_character_lines(nearby)
    selected = [index for index, line in enumerate(all_lines)
                if any(top <= (char.top + char.bottom) / 2 <= bottom for char in line)]
    if not selected:
        return {"text": "", "language": _caption_language(caption) or "unknown", "lineNumbers": []}
    start = selected[0]
    # Layout can start on the second physical line of an algorithm header.
    # Recover adjacent Require/Ensure lines, without including the algorithm title.
    for index in range(start - 1, -1, -1):
        if re.match(r"\s*(?:Require|Ensure|Input|Output|Given):", _line_text(all_lines[index])):
            start = index
            break
    lines = all_lines[start:selected[-1] + 1]
    language = _caption_language(caption) or "unknown"
    first_text = _line_text(lines[0])
    filename_language = _filename_language(first_text)
    if filename_language:
        language = filename_language
        lines = lines[1:]
    else:
        # File labels may begin slightly to the left of the CodeItem itself.
        above = [char for char in characters if left - 30 <= (char.left + char.right) / 2 <= right
                 and top - 30 <= (char.top + char.bottom) / 2 < top]
        for line in reversed(_group_character_lines(above)):
            filename_language = _filename_language(_line_text(line))
            if filename_language:
                language = filename_language
                break

    records = []
    for line in lines:
        raw = _line_text(line)
        match = re.match(r"^\s*(\d+)(?:[ \t]*[|:][ \t]*|[ \t]+)", raw)
        content = line[match.end():] if match else line
        content = list(content)
        while content and content[0].text.isspace():
            content.pop(0)
        if not content:
            continue
        records.append({"text": _positioned_line_text(content).rstrip(),
                        "number": int(match.group(1)) if match else None,
                        "x": _origin(content[0]), "characters": content})
    numbered = [record for record in records if record["number"] is not None]
    baseline_records = numbered or records
    if not baseline_records:
        return {"text": "", "language": language, "lineNumbers": []}
    block_left = min(record["x"] for record in baseline_records)
    body_characters = [char for record in baseline_records for char in record["characters"]]
    font_flags = [char.monospaced for char in body_characters if char.monospaced is not None]
    monospaced = sum(font_flags) >= len(font_flags) / 2 if font_flags else True
    advances = [char.advance for char in body_characters if char.advance and not char.text.isspace()]
    # PDFium omits FixedPitch for standard Courier in unembedded PDF fonts.
    if advances and max(advances) - min(advances) < 0.02:
        monospaced = True
    origin_advances = [_origin(current) - _origin(previous) for record in baseline_records
                       for previous, current in zip(record["characters"], record["characters"][1:])
                       if _origin(current) > _origin(previous)
                       and abs(_baseline(current) - _baseline(previous)) < 0.5]
    character_advance = median(origin_advances or advances) if origin_advances or advances else 1
    levels = []
    if not monospaced:
        for x in sorted(record["x"] for record in baseline_records):
            if x >= block_left and (not levels or x - levels[-1] > 2):
                levels.append(x)
    output = []
    numbers = []
    first_numbered = next((index for index, record in enumerate(records) if record["number"] is not None), len(records))
    last_numbered = max((index for index, record in enumerate(records) if record["number"] is not None), default=-1)
    previous_x = None
    for index, record in enumerate(records):
        text, number, x = record["text"], record["number"], record["x"]
        excerpt = text.strip() in {"...", "…"}
        hanging_header = bool(numbered) and index < first_numbered and previous_x is not None and x > previous_x + 1
        wrap = (numbered and number is None and first_numbered < index < last_numbered) or hanging_header
        if wrap and not excerpt and output and output[-1].strip() not in {"...", "…"}:
            if output[-1].endswith(("\ufffe", "\u00ad")):
                output[-1] = output[-1][:-1] + text.lstrip()
            else:
                output[-1] += " " + text.lstrip()
        else:
            if monospaced:
                indent = max(0, round((x - block_left) / character_advance))
            else:
                indent = min(range(len(levels)), key=lambda level: abs(levels[level] - x)) * 4 if levels else 0
            if number is None and numbered:
                indent = 0
            output.append(" " * indent + text)
            numbers.append(number)
        previous_x = x
    if not numbered:
        numbers = list(range(1, len(output) + 1))
    return {"text": "\n".join(output), "language": language, "lineNumbers": numbers}


def _pdf_text_characters(pdf_path: Path) -> tuple[dict[int, list[CharacterBox]], dict[int, float]]:
    document = pdfium.PdfDocument(str(pdf_path))
    pages: dict[int, list[CharacterBox]] = {}
    heights: dict[int, float] = {}
    try:
        for page_number in range(len(document)):
            page = document[page_number]
            text_page = page.get_textpage()
            _, height = page.get_size()
            heights[page_number + 1] = height
            characters = []
            try:
                index = 0
                while index < text_page.count_chars():
                    codepoint = pdfium.raw.FPDFText_GetUnicode(text_page, index)
                    units = 1
                    if 0xD800 <= codepoint <= 0xDBFF and index + 1 < text_page.count_chars():
                        low = pdfium.raw.FPDFText_GetUnicode(text_page, index + 1)
                        if 0xDC00 <= low <= 0xDFFF:
                            codepoint = 0x10000 + ((codepoint - 0xD800) << 10) + low - 0xDC00
                            units = 2
                    character = chr(codepoint)
                    if pdfium.raw.FPDFText_IsHyphen(text_page, index) == 1:
                        character = "\ufffe"
                    if character in {"\r", "\n", "\x00"} or 0xD800 <= codepoint <= 0xDFFF:
                        index += units
                        continue
                    box = text_page.get_charbox(index)
                    if box is None:
                        index += units
                        continue
                    x0, y0, x1, y1 = box
                    origin_x, origin_y = ctypes.c_double(), ctypes.c_double()
                    pdfium.raw.FPDFText_GetCharOrigin(text_page, index, origin_x, origin_y)
                    loose = text_page.get_charbox(index, loose=True)
                    advance = loose[2] - loose[0] if loose else x1 - x0
                    flags = ctypes.c_int()
                    font_name = ctypes.create_string_buffer(128)
                    pdfium.raw.FPDFText_GetFontInfo(text_page, index, font_name, len(font_name), flags)
                    monospaced = bool(flags.value & 1)
                    font_size = pdfium.raw.FPDFText_GetFontSize(text_page, index)
                    matrix = pdfium.raw.FS_MATRIX()
                    pdfium.raw.FPDFText_GetMatrix(text_page, index, matrix)
                    scale = hypot(matrix.a, matrix.b)
                    space_width = font_size * scale * 0.25
                    if (monospaced or character.isspace()) and advance:
                        space_width = advance
                    characters.append(CharacterBox(
                        character, x0, height - y1, x1, height - y0,
                        origin_x.value, height - origin_y.value, advance, monospaced, space_width,
                    ))
                    index += units
            finally:
                text_page.close()
                page.close()
            pages[page_number + 1] = characters
    finally:
        document.close()
    return pages, heights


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
            on_progress({"step": "code"})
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
    payload = {"equations": [], "tableRows": [], "codeListings": [], "figures": []}
    with TemporaryDirectory(prefix="citadex-enrich-") as temporary:
        staging = Path(temporary)
        source = staging / "in"
        source.mkdir()
        shutil.copy2(pdf, source / pdf.name)
        parsed = staging / "out"
        parse_directory(source, parsed, artifacts_path, formulas=True, figures=True,
                        on_progress=on_progress)
        blocks = json.loads((parsed / f"{pdf.name}.json").read_text(encoding="utf-8"))["blocks"]
        code_pages = None
        table_number = 0
        for block in blocks:
            page = block["location"]["number"]
            if block["type"] == "formula":
                context = " ".join(other["text"] for other in blocks
                                   if other["location"]["number"] == page
                                   and other["type"] not in {"formula", "table", "figure"})
                payload["equations"].append({"page": page, "latex": block["text"], "text": context})
            elif block["type"] == "code":
                code_pages = code_pages or _pdf_text_characters(pdf)
                characters, _ = code_pages
                listing = rebuild_code_listing(
                    characters.get(page, []), tuple(block["location"]["bbox"]), block.get("caption", "")
                )
                payload["codeListings"].append({
                    "page": page, **listing,
                })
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
