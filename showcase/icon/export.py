# /// script
# dependencies = ["resvg-py==0.5.0", "pillow==13.0.0"]
# ///
"""Export icons. Optionally pass the directory containing the sibling repos."""
import argparse
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from resvg_py import svg_to_bytes

root = Path(__file__).resolve().parent
media = root / "media"
media.mkdir(exist_ok=True)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--siblings", type=Path)
args = parser.parse_args()


def render(path, size):
    data = svg_to_bytes(svg_path=str(path), height=size, skip_system_fonts=True)
    return Image.open(BytesIO(data)).convert("RGBA")


for size, name in [(16, "favicon-16"), (32, "favicon-32"),
                   (180, "apple-touch-icon"), (512, "app-icon")]:
    icon = render(root / "favicon.svg", size)
    if size == 180:
        backing = Image.new("RGB", icon.size, "#f7eedb")
        backing.paste(icon, mask=icon.getchannel("A"))
        icon = backing
    icon.save(media / f"{name}.png")

if args.siblings:
    sheet = Image.new("RGB", (1600, 950), "#f7eedb")
    draw = ImageDraw.Draw(sheet)

    def label(x, y, words, size, color="#203732"):
        draw.text((x, y), words, font=ImageFont.load_default(size=size), fill=color)

    def place(path, size, cx, cy):
        mark = render(path, size)
        sheet.paste(mark, (cx - mark.width // 2, cy - mark.height // 2), mark)

    label(40, 20, "kTemplate   /   Register", 46)
    for left, paper, ink in [(0, "#f7eedb", "#203732"), (800, "#192521", "#f7eedb")]:
        draw.rectangle((left, 100, left + 799, 690), fill=paper)
        for size, x in [(512, 255), (180, 610), (32, 710), (16, 767)]:
            place(root / "mark.svg", size, left + x, 360)
            label(left + x - 14, 634, str(size), 16, ink)
    label(40, 710, "Family marks", 24)
    marks = [("kTemplate", root / "mark.svg"),
             ("Kinopy", args.siblings / "Kinopy/public/brand/kinopy-k.svg"),
             ("Kifune", args.siblings / "kifune/assets/brand/mark.svg"),
             ("sKiss", args.siblings / "skiss/web/public/brand/mark-day.svg")]
    for index, (name, path) in enumerate(marks):
        x = 180 + index * 400
        place(path, 112, x, 821)
        label(x - 32, 893, name, 20)
    sheet.save(media / "contact-sheet.png")
