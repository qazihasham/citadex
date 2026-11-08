"""Command-line arguments for the parsing sidecar."""

import argparse
from pathlib import Path


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Parse local Sources offline on the CPU.")
    parser.add_argument("in_dir", type=Path)
    parser.add_argument("out_dir", type=Path)
    parser.add_argument("--artifacts-path", type=Path, help="Prefetched Docling model folder")
    parser.add_argument("--formulas", action="store_true", help="Enrich PDF equations as LaTeX")
    parser.add_argument("--figures", action="store_true", help="Export PDF figures as PNG files")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv)
    from .parser import parse_directory

    count = parse_directory(
        args.in_dir, args.out_dir, args.artifacts_path,
        formulas=args.formulas, figures=args.figures,
    )
    print(f"Parsed {count} Source{'s' if count != 1 else ''}.")


if __name__ == "__main__":
    main()
