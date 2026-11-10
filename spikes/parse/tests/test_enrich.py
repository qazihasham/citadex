import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from PIL import Image
from docling.datamodel.base_models import ConversionStatus
from docling_core.types.doc import (
    BoundingBox, CoordOrigin, DocItemLabel, DoclingDocument, ImageRef, ProvenanceItem,
    Size, TableCell, TableData,
)

from citadex_parse.cli import main
from citadex_parse.parser import enrich_pdf, parse_directory


FIXTURE = Path(__file__).parent / "fixtures" / "fbioe-13-1659002-page-5.pdf"


# Uses the prefetched offline Docling CPU models.
def test_enrich_cli_exports_fixture_equation_figure_and_ordered_progress(tmp_path, capsys):
    assert_equation_figure_and_progress(tmp_path, capsys)


def assert_equation_figure_and_progress(tmp_path, capsys):
    main(["enrich", str(FIXTURE), str(tmp_path)])

    payload = json.loads((tmp_path / "enrichment.json").read_text(encoding="utf-8"))
    assert payload["equations"]
    equation = payload["equations"][0]
    assert equation["page"] == 1
    assert all(symbol in equation["latex"] for symbol in (r"\frac", r"\mu", r"\sigma"))
    assert equation["text"].strip()
    assert equation["text"] != equation["latex"]
    figure = payload["figures"][0]
    assert figure["page"] == 1
    assert len(figure["bbox"]) == 4
    assert "FIGURE 1" in figure["caption"].upper()
    assert figure["image"] == "figure-001-page-1.png"
    assert (tmp_path / figure["image"]).is_file()
    progress = [json.loads(line) for line in capsys.readouterr().out.splitlines()]
    assert progress[:2] == [{"step": "equations"}, {"step": "tables"}]
    figures = progress[2:-1]
    assert figures[0] == {"step": "figures", "done": 0, "total": len(payload["figures"])}
    assert figures[-1] == {"step": "figures", "done": len(payload["figures"]), "total": len(payload["figures"])}
    assert progress[-1] == {"step": "done"}


def fake_converter(monkeypatch, document):
    class Converter:
        def __init__(self, **kwargs):
            pass

        def convert(self, source):
            assert source.read_bytes() == FIXTURE.read_bytes()
            return SimpleNamespace(status=ConversionStatus.SUCCESS, document=document)

    monkeypatch.setattr("citadex_parse.parser.DocumentConverter", Converter)


def table_document():
    document = DoclingDocument(name="table")
    cells = [TableCell(text=text, column_header=row == 0,
                       start_row_offset_idx=row, end_row_offset_idx=row + 1,
                       start_col_offset_idx=col, end_col_offset_idx=col + 1)
             for row, values in enumerate([["Model", "Accuracy"], ["CNN", "98%"], ["SVM", "95%"]])
             for col, text in enumerate(values)]
    document.add_table(data=TableData(num_rows=3, num_cols=2, table_cells=cells),
                       prov=ProvenanceItem(page_no=1, charspan=(0, 0),
                                           bbox=BoundingBox(l=0, t=100, r=100, b=0)))
    return document


def test_enrich_table_rows_include_headers_and_searchable_passage_text(tmp_path, monkeypatch):
    fake_converter(monkeypatch, table_document())
    result = enrich_pdf(FIXTURE, tmp_path)
    assert result["tableRows"] == [
        {"page": 1, "table": 1, "row": 2, "header": ["Model", "Accuracy"],
         "cells": ["CNN", "98%"], "text": "Model: CNN; Accuracy: 98%"},
        {"page": 1, "table": 1, "row": 3, "header": ["Model", "Accuracy"],
         "cells": ["SVM", "95%"], "text": "Model: SVM; Accuracy: 95%"},
    ]
    assert json.loads((tmp_path / "enrichment.json").read_text(encoding="utf-8")) == result


def test_enrich_cli_exports_equation_context_and_figure_without_running_models(tmp_path, capsys, monkeypatch):
    document = DoclingDocument(name="Equation 1 and Figure 1")
    bbox = BoundingBox(l=0, t=100, r=100, b=0)

    def provenance(text):
        return ProvenanceItem(page_no=1, charspan=(0, len(text)), bbox=bbox)

    context = "Signals were standardized using Equation 1."
    document.add_text(label=DocItemLabel.TEXT, text=context, prov=provenance(context))
    latex = r"z = \frac{X - \mu}{\sigma}"
    document.add_formula(text=latex, prov=provenance("z"))
    caption = "Figure 1. The framework."
    caption_item = document.add_text(label=DocItemLabel.CAPTION, text=caption, prov=provenance(caption))
    document.add_picture(caption=caption_item, prov=provenance(""),
                         image=ImageRef.from_pil(Image.new("RGB", (200, 200)), dpi=144))
    fake_converter(monkeypatch, document)
    assert_equation_figure_and_progress(tmp_path, capsys)


@pytest.mark.parametrize("origin", [CoordOrigin.TOPLEFT, CoordOrigin.BOTTOMLEFT])
@pytest.mark.parametrize("label,caption,below", [
    (DocItemLabel.CAPTION, "The framework and its stages.", True),
    (DocItemLabel.TEXT, "Figure 1. The framework.", True),
    (DocItemLabel.TEXT, "FIGURE 1. The framework.", False),
])
def test_enrich_uses_nearest_same_page_caption_below_then_above(
    tmp_path, monkeypatch, origin, label, caption, below,
):
    document = DoclingDocument(name="Unlinked figure caption")
    for page in (1, 2):
        document.add_page(page_no=page, size=Size(width=600, height=800))

    def provenance(top, bottom, text="", page=1, left=100, right=300):
        bbox = BoundingBox(l=left, t=top, r=right, b=bottom)
        if origin == CoordOrigin.BOTTOMLEFT:
            bbox = bbox.to_bottom_left_origin(800)
        return ProvenanceItem(page_no=page, bbox=bbox, charspan=(0, len(text)))

    def add_caption(text, top, bottom, page=1, kind=DocItemLabel.TEXT):
        document.add_text(label=kind, text=text, prov=provenance(top, bottom, text, page))

    document.add_picture(prov=provenance(300, 400),
                         image=ImageRef.from_pil(Image.new("RGB", (400, 200)), dpi=144))
    # Another page and nearby ordinary text must never supply the caption.
    add_caption("Figure 7. Wrong page.", 401, 410, page=2)
    add_caption("Figure generation uses several stages.", 401, 410)
    if below:
        add_caption("Figure 9. Closer but above.", 280, 295)
        add_caption("Figure 8. Farther below.", 450, 470)
        add_caption(caption, 420, 440, kind=label)
    else:
        add_caption("Figure 8. Farther above.", 250, 270)
        add_caption(caption, 280, 295, kind=label)
    fake_converter(monkeypatch, document)

    result = enrich_pdf(FIXTURE, tmp_path)
    assert result["figures"][0]["caption"] == caption


@pytest.mark.parametrize("label,caption", [
    (DocItemLabel.CAPTION, "FIGURE 1 Proposed framework for stress and emotion detection."),
    (DocItemLabel.CAPTION, "Proposed framework for stress and emotion detection."),
    (DocItemLabel.TEXT, "Fig. 1 Proposed framework for stress and emotion detection."),
    (DocItemLabel.TEXT, "Figure1 Proposed framework for stress and emotion detection."),
])
def test_parse_exports_picture_child_caption_once(tmp_path, monkeypatch, label, caption):
    document = DoclingDocument(name="Caption inside picture")
    document.add_page(page_no=1, size=Size(width=600, height=800))

    def provenance(text, left, top, right, bottom):
        return ProvenanceItem(page_no=1, charspan=(0, len(text)),
                              bbox=BoundingBox(l=left, t=top, r=right, b=bottom))

    picture = document.add_picture(prov=provenance("", 48, 423, 546, 760),
                                   image=ImageRef.from_pil(Image.new("RGB", (996, 674)), dpi=144))
    document.add_text(label=DocItemLabel.TEXT, text="Axis label", parent=picture,
                      prov=provenance("Axis label", 62, 450, 237, 462))
    document.add_text(label=label, text=caption, parent=picture,
                      prov=provenance(caption, 62, 432, 237, 444))
    other_caption = "Figure 2. A nearby but unrelated figure."
    document.add_text(label=DocItemLabel.CAPTION, text=other_caption,
                      prov=provenance(other_caption, 62, 765, 237, 777))
    fake_converter(monkeypatch, document)
    source = tmp_path / "in"
    source.mkdir()
    (source / "source.pdf").write_bytes(FIXTURE.read_bytes())
    output = tmp_path / "out"

    parse_directory(source, output, figures=True)

    blocks = json.loads((output / "source.pdf.json").read_text(encoding="utf-8"))["blocks"]
    figures = [block for block in blocks if block["type"] == "figure"]
    assert figures[0]["caption"] == caption
    assert sum(block["text"].count(caption) for block in blocks) == 1


@pytest.mark.parametrize("step", ["equations", "tables", "figures"])
def test_cancel_during_enrichment_never_publishes_partial_json(tmp_path, monkeypatch, step):
    fake_converter(monkeypatch, table_document())
    progress = []

    def cancel(event):
        progress.append(event)
        if event["step"] == step:
            raise KeyboardInterrupt("simulated cancel")

    with pytest.raises(KeyboardInterrupt, match="simulated cancel"):
        enrich_pdf(FIXTURE, tmp_path, on_progress=cancel)
    assert not (tmp_path / "enrichment.json").exists()
    assert {"step": "done"} not in progress


def test_cancel_before_atomic_rename_leaves_no_enrichment_json(tmp_path, monkeypatch):
    fake_converter(monkeypatch, table_document())
    replace = Path.replace

    def cancel(path, target):
        if Path(target).name == "enrichment.json":
            assert not Path(target).exists()
            assert json.loads(path.read_text(encoding="utf-8"))["tableRows"]
            raise KeyboardInterrupt("simulated cancel before rename")
        return replace(path, target)

    monkeypatch.setattr(Path, "replace", cancel)
    with pytest.raises(KeyboardInterrupt, match="before rename"):
        enrich_pdf(FIXTURE, tmp_path)
    assert not (tmp_path / "enrichment.json").exists()
