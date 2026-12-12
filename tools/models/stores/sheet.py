"""
Puts each store's preview renders beside its reference pictures, one sheet per store.

    uv run --with pillow python tools/models/stores/sheet.py PREVIEWS [ids...]
"""

import json
import os
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
REFERENCES = os.path.join(HERE, "references")
WIDTH = 900


def fit(image, width):
    return image.resize((width, max(1, round(image.height * width / image.width))))


def column(images, width):
    images = [fit(image, width) for image in images]
    out = Image.new("RGB", (width, sum(i.height for i in images) + 8 * len(images)), "white")
    y = 0
    for image in images:
        out.paste(image, (0, y))
        y += image.height + 8
    return out


def sheet(previews, store_id, references):
    views = [Image.open(os.path.join(previews, f"{store_id}-{v}.png")).convert("RGB") for v in ("side", "plan", "quarter", "front")]
    model = column(views[:3], WIDTH)
    front = fit(views[3], WIDTH // 3)
    model_with_front = Image.new("RGB", (WIDTH, model.height + front.height), "white")
    model_with_front.paste(model, (0, 0))
    model_with_front.paste(front, (0, model.height))
    pictures = [Image.open(os.path.join(REFERENCES, name)).convert("RGB") for name in references]
    right = column(pictures, WIDTH) if pictures else Image.new("RGB", (WIDTH, 10), "white")
    out = Image.new("RGB", (2 * WIDTH + 16, max(model_with_front.height, right.height) + 30), "white")
    out.paste(model_with_front, (0, 30))
    out.paste(right, (WIDTH + 16, 30))
    ImageDraw.Draw(out).text((8, 8), f"{store_id}: model (left), references (right)", fill="black")
    out.save(os.path.join(previews, f"{store_id}-sheet.png"))


def main():
    previews = sys.argv[1]
    index = json.load(open(os.path.join(REFERENCES, "index.json")))
    for store_id in sys.argv[2:] or sorted(index):
        files = [entry["file"] for entry in index.get(store_id, [])]
        sheet(previews, store_id, files)
        print(os.path.join(previews, f"{store_id}-sheet.png"))


main()
