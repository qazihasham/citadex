# Formula and figure fixture

`fbioe-13-1659002-page-5.pdf` is page 5 (one-based) of:

Ahmad Almadhor, Stephen Ojo, Thomas I. Nathaniel, Kingsley Ukpong,
Shtwai Alsubai and Abdullah Al Hejaili (2025),
"A cross-domain framework for emotion and stress detection using WESAD,
SCIENTISST-MOVE, and DREAMER datasets."
*Frontiers in Bioengineering and Biotechnology* 13, 1659002.
<https://doi.org/10.3389/fbioe.2025.1659002>

Copyright 2025 the authors; distributed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The page contains Figure 1 and displayed Equation (1), `z = (X - mu) / sigma`.
It was extracted without altering its content from the repository's
`fixtures/golden/fbioe-13-1659002.pdf` using pypdfium2:

```python
with pdfium.PdfDocument(source_path) as source:
    with pdfium.PdfDocument.new() as fixture:
        fixture.import_pages(source, [4])  # zero-based source page index
        fixture.save(output_path)
```

The extracted page has page number 1 in parser provenance.
