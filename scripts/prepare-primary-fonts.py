"""Rebuild the site's primary variable WOFF2s from the tracked OFL TTFs.

Run from the repository root after installing fonttools and brotli.
The web CSS never varies width; retain the original default width and all weights.
"""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FONT_ROOT = Path(__file__).resolve().parents[1] / "public/fonts"
LATIN = (
    "U+0000-024F,U+02B0-036F,U+1D00-1DBF,U+1E00-1EFF,U+2000-20CF,"
    "U+2100-2115,U+2117-22FF,U+2C60-2C7F,U+A720-A7FF,U+AB30-AB6F,"
    "U+FB00-FB06,U+FEFF,U+FFFD"
)
CYRILLIC = "U+0400-052F,U+1C80-1C8F,U+2116,U+2DE0-2DFF,U+A640-A69F"
ARMENIAN = "U+0530-058F,U+FB13-FB17"


def build(source: str, filename: str, ranges: str) -> None:
    path = FONT_ROOT / source
    with TTFont(path) as original:
        options = subset.Options()
        options.layout_features = ["*"]
        options.name_IDs = ["*"]
        sub = subset.Subsetter(options=options)
        sub.populate(unicodes=subset.parse_unicodes(ranges))
        sub.subset(original)
        font = instantiateVariableFont(original, {"wdth": 100}, inplace=True)
        font.flavor = "woff2"
        font.save(path.with_name(filename))


if __name__ == "__main__":
    for family in ("serif", "sans"):
        source = f"noto{family}/{family}.ttf"
        build(source, f"{family}-latin.woff2", LATIN)
        build(source, f"{family}-cyrillic.woff2", CYRILLIC)
        build(f"noto{family}armenian/{family}-armenian.ttf", f"{family}-armenian.woff2", ARMENIAN)
