"""
The partner Pokemon's pictures, from the partner server's files to partner-pictures/.

    python scripts/partner-pictures.py <folder with custom/, custom-back/ and icons/, ani/, ani-back/ and cries/> [game ...]

partner-pictures/ is a folder to publish as it is (not committed: see PICTURES in
client/js/velvet-partner.js, the one setting that says where the client gets them), with an index.json
of what is in it. The games in HERE are also copied to client/sprites/partner/, which this server
serves itself while that setting is empty. art/partner/pictures.json is the same index, committed, so
scripts/build-partner.js needs no pictures. With games named, only theirs are made and the rest of the index stays.

The files are the ones art/partner/<game>.json name under "sprites", downloaded from the partner
server's /sprites/ folder. Writes <id>.png, <id>-back.png and <id>-icon.png (and -f ones for a female
that is drawn differently):
  - fronts and backs come on a 97x97 sheet with an empty last row and column: 96x96, the standard one.
    Two are bigger (Lapras-Aevian's front, Golisopod-Aevian's back) and stay as they are; the client is
    told their size (scripts/build-partner.js).
  - icons come cut to the picture: centred on the 40x30 cell every mini icon has, or fitted into it.
  - moving ones ("ani", "ani-back": the Digimon's, 16x16 pixels blown up to 48 or 56) become <id>-ani.webp and
    <id>-back-ani.webp, 96x96 with every pixel six wide and nothing lost. Without a back of its own it is the
    front turned round, and without a still the first of its frames is that.
  - cries ("cry") become client/audio/cries/partner/<id>.mp3, in mono (needs ffmpeg).
"""
import json
import os
import shutil
import subprocess
import sys

from PIL import Image, ImageOps, ImageSequence

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
ONLY = sys.argv[2:]
OUT = os.path.join(ROOT, 'partner-pictures')
CLIENT = os.path.join(ROOT, 'client', 'sprites', 'partner')
HERE = ['rejuvenationreborn', 'infinity', 'digimon', 'uranium', 'insurgence', 'untamed', 'vega', 'xenoverse', 'radicalred', 'blazingemerald', 'daybreak', 'espionage', 'sanctified', 'misc', 'fangame-digimon']
CRIES = os.path.join(ROOT, 'client', 'audio', 'cries', 'partner')
for folder in (OUT, CLIENT, CRIES):
    os.makedirs(folder, exist_ok=True)
with open(os.path.join(ROOT, 'data', 'velvet', 'partner-games.json'), encoding='utf8') as f:
    games = {id: game for game, row in json.load(f).items() for id in row['species'] + row['formes']}
names = {}
for game in sorted(set(games.values())):
    with open(os.path.join(ROOT, 'art', 'partner', game + '.json'), encoding='utf8') as f:
        names.update(json.load(f)['sprites'])
# Those only a fan game's own format has (Digimon Showdown's).
for name in os.listdir(os.path.join(ROOT, 'art', 'fangame')):
    with open(os.path.join(ROOT, 'art', 'fangame', name), encoding='utf8') as f:
        more = json.load(f).get('sprites', {})
    names.update(more)
    games.update({id: 'fangame-' + name[:-5] for id in more})


def load(folder, name):
    return Image.open(os.path.join(SRC, folder, name)).convert('RGBA')


def sheet(im):
    if im.width > 200:  # a drawing, not a sheet (three of Project Untamed's): made as small as one
        im = im.crop(im.getbbox())
        im.thumbnail((96, 96), Image.LANCZOS)
        small = Image.new('RGBA', (96, 96))
        small.alpha_composite(im, ((96 - im.width) // 2, 96 - im.height))
        return small
    box = im.getbbox()
    if max(im.size) == 97 and max(box[2:]) == 97:  # the drawing starts a pixel in: that one goes
        x, y = (1 if edge == 97 else 0 for edge in box[2:])
        return im.crop((x, y, x + 96, y + 96))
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
    if im.width <= 41 and im.height <= 31:
        im = im.crop((0, 0, min(im.width, 40), min(im.height, 30)))
    else:
        im.thumbnail((40, 30), Image.LANCZOS)
    out = Image.new('RGBA', (40, 30))
    out.alpha_composite(im, ((40 - im.width) // 2, (30 - im.height + 1) // 2))
    return out


def moving(folder, name):
    """[frame, milliseconds] of an animation, the ones that only repeat the last left out."""
    out = []
    for im in ImageSequence.Iterator(Image.open(os.path.join(SRC, folder, name))):
        frame = im.convert('RGBA').resize((16, 16), Image.NEAREST).resize((96, 96), Image.NEAREST)
        if out and out[-1][0].tobytes() == frame.tobytes():
            out[-1][1] += im.info['duration']
        else:
            out.append([frame, im.info['duration']])
    return out


index = {}
if ONLY:
    with open(os.path.join(ROOT, 'art', 'partner', 'pictures.json'), encoding='utf8') as f:
        index = json.load(f)
for key, files in names.items():
    if ONLY and games[key[:-2] if key.endswith('-f') else key] not in ONLY:
        continue
    ani = {}
    if 'ani' in files:
        ani[''] = moving('ani', files['ani'])
        ani['-back'] = moving('ani-back', files['ani-back']) if 'ani-back' in files else [[ImageOps.mirror(f), ms] for f, ms in ani['']]
    pics = {
        '': sheet(load('custom', files['custom'])) if 'custom' in files else ani[''][0][0],
        '-back': sheet(load('custom-back', files['custom-back'])) if 'custom-back' in files else ani['-back'][0][0],
        '-icon': icon(load('icons', files['icons']) if 'icons' in files else ani[''][0][0]),
    }
    if key.endswith('-f'):
        base = names[key[:-2]]
        old = [load('custom', base['custom']), load('custom-back', base['custom-back'])]
        if sheet(old[0]).tobytes() == pics[''].tobytes() and sheet(old[1]).tobytes() == pics['-back'].tobytes():
            print(key, 'is drawn like the male')
            continue
    for suffix, im in pics.items():
        name = key + suffix + '.png'
        im.save(os.path.join(OUT, name), optimize=True)
        if games[key[:-2] if key.endswith('-f') else key] in HERE:
            shutil.copyfile(os.path.join(OUT, name), os.path.join(CLIENT, name))
    for suffix, frames in ani.items():
        name = key + suffix + '-ani.webp'
        frames[0][0].save(os.path.join(OUT, name), save_all=True, append_images=[f for f, _ in frames[1:]],
                          duration=[ms for _, ms in frames], loop=0, lossless=True, method=4)
        if games[key] in HERE:
            shutil.copyfile(os.path.join(OUT, name), os.path.join(CLIENT, name))
    if 'cry' in files:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(SRC, 'cries', files['cry']), '-map_metadata', '-1',
                        '-ac', '1', '-b:a', '64k', os.path.join(CRIES, key + '.mp3')], check=True)
    # What each has: the size of its front and of its back (and an icon, always 40x30), and if it moves and has a cry.
    index[key] = [list(pics[''].size), list(pics['-back'].size)] + ([{k: 1 for k in ('ani', 'cry') if k in files}] if ani else [])
rows = ',\n'.join('\t%s: %s' % (json.dumps(key), json.dumps(sizes)) for key, sizes in index.items())
for file in (os.path.join(OUT, 'index.json'), os.path.join(ROOT, 'art', 'partner', 'pictures.json')):
    with open(file, 'w', encoding='utf8', newline='\n') as f:
        f.write('{\n' + rows + '\n}\n')
print(len(index), 'Pokemon,', len(os.listdir(OUT)) - 1, 'pictures; not 96x96:', {k: v[:2] for k, v in index.items() if v[:2] != [[96, 96], [96, 96]]})
