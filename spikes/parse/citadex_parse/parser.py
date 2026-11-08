"""Convert local Sources using Docling, retaining tables and provenance."""

import json
import os
from pathlib import Path

# Hugging Face reads this setting when imported by Docling.
os.environ["HF_HUB_OFFLINE"] = "1"

from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
from docling.datamodel.base_models import ConversionStatus, InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions
from docling.document_converter import DocumentConverter, PdfFormatOption
from docling_core.types.doc import DoclingDocument, FormulaItem, PictureItem, TableItem, TextItem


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


def parse_directory(
    in_dir: Path,
    out_dir: Path,
    artifacts_path: Path | None = None,
    *,
    formulas: bool = False,
    figures: bool = False,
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
        result = converter.convert(source)
        if result.status != ConversionStatus.SUCCESS:
            raise RuntimeError(f"Conversion failed for {source.name}: {result.status.value}")
        blocks = document_blocks(result.document, suffix)
        payload = {"source": source.name, "blocks": blocks}
        markdown = result.document.export_to_markdown(image_placeholder="")
        if figures and suffix == ".pdf":
            figure_dir = out_dir / f"{source.name}.figures"
            figure_dir.mkdir(parents=True, exist_ok=True)
            figure_markdown = []
            figure_number = 0
            for item, _ in result.document.iterate_items():
                if not isinstance(item, PictureItem):
                    continue
                for prov in item.prov[:1]:
                    image = item.get_image(result.document)
                    if image is None:
                        continue
                    figure_number += 1
                    image_name = f"figure-{figure_number:03d}-page-{prov.page_no}.png"
                    image_path = figure_dir / image_name
                    image.save(image_path, format="PNG")
                    caption = item.caption_text(result.document) or ""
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
