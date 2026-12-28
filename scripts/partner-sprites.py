"""
The partner Pokemon's sprites, from the partner server's files to client/sprites/partner/.

    python scripts/partner-sprites.py <folder with custom/, custom-back/ and icons/>

The files are the ones art/partner/source.json names under "sprites", downloaded from the partner
server's /sprites/ folder. Writes <id>.png, <id>-back.png and <id>-icon.png (and -f ones for a female
that is drawn differently):
  - fronts and backs come on a 97x97 sheet with an empty last row and column: 96x96, the standard one.
    Two are bigger (Lapras-Aevian's front, Golisopod-Aevian's back) and stay as they are; the client is
    told their size (scripts/build-partner.js).
  - icons come cut to the picture: centred on the 40x30 cell every mini icon has.
"""
import json
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
OUT = os.path.join(ROOT, 'client', 'sprites', 'partner')
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(ROOT, 'art', 'partner', 'source.json'), encoding='utf8') as f:
    names = json.load(f)['sprites']


def load(folder, name):
    return Image.open(os.path.join(SRC, folder, name)).convert('RGBA')


def sheet(im):
    box = im.getbbox()
    if box[2] > 96 or box[3] > 96:
        return im
    out = Image.new('RGBA', (96, 96))
    if im.width < 96:  # a smaller one stands in the middle, on the ground of the sheet
        out.alpha_composite(im, ((96 - im.width) // 2, 96 - im.height))
    else:
        out.paste(im.crop((0, 0, 96, 96)))
    return out


def icon(im):
    im = im.crop(im.getbbox())
    if im.width > 40 or im.height > 30:
        raise SystemExit('an icon bigger than its cell')
    out = Image.new('RGBA', (40, 30))
    out.alpha_composite(im, ((40 - im.width) // 2, (30 - im.height + 1) // 2))
    return out


sizes = {}
for key, files in names.items():
    pics = {
        '': sheet(load('custom', files['custom'])),
        '-back': sheet(load('custom-back', files['custom-back'])),
        '-icon': icon(load('icons', files['icons'])),
    }
    if key.endswith('-f'):
        base = names[key[:-2]]
        old = [load('custom', base['custom']), load('custom-back', base['custom-back'])]
        if sheet(old[0]).tobytes() == pics[''].tobytes() and sheet(old[1]).tobytes() == pics['-back'].tobytes():
            print(key, 'is drawn like the male')
            continue
    for suffix, im in pics.items():
        im.save(os.path.join(OUT, key + suffix + '.png'), optimize=True)
        if suffix != '-icon' and im.size != (96, 96):
            sizes[key + suffix] = im.size
print(len(os.listdir(OUT)), 'files; not 96x96:', sizes)
