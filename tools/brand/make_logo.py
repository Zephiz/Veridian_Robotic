"""Veridian Robotics logo: writes the SVG files in Robot360/brand/ and the viewer's veridian-logo.js.

The words are drawn as outlines from Inter (SIL Open Font License), so the files look the same on every
computer without the font. Run again after changing the design:

    pip install fonttools
    python tools/brand/make_logo.py [path to Inter-Bold.otf folder]
"""
import json, math, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONTS = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/opentype/inter'
OUT = os.path.join(ROOT, 'Robot360', 'brand')
VIEWER = os.path.join(ROOT, 'Robot360', 'pipeline', 'viewer-template')

# colours: viridian green, a deep and a light shade; ink for light backgrounds, paper for dark ones
C = dict(green='#2FA57F', deep='#136B53', light='#5FD3A8', ink='#10241E', paper='#F2F5F3', grey='#5B6B66', greyDark='#A9B5B1')


def f(v):
    return ('%.2f' % v).rstrip('0').rstrip('.')


# ---- the emblem, in a 100 x 100 box: a route loop with the robot as a waypoint in its gap, and a faceted V ----
R, CX, CY, GAP_FROM, GAP_TO = 42, 50, 50, -80, -40   # ring radius, centre, gap between these angles (deg, y down)
pt = lambda a: (CX + R * math.cos(math.radians(a)), CY + R * math.sin(math.radians(a)))
a0, a1 = pt(GAP_TO), pt(GAP_FROM)
RING = f'M{f(a0[0])} {f(a0[1])}A{R} {R} 0 1 1 {f(a1[0])} {f(a1[1])}'
DOT = pt((GAP_FROM + GAP_TO) / 2)
V_LEFT = 'M27 29H40.5L50 55.5V73H44.5Z'
V_RIGHT = 'M73 29H59.5L50 55.5V73H55.5Z'


def emblem(theme, x=0, y=0, s=1):
    """theme 'light' = for light backgrounds, 'dark' = for dark backgrounds"""
    vl, vr, ring, dot = (C['deep'], C['green'], C['green'], C['deep']) if theme == 'light' else (C['green'], C['light'], C['green'], C['light'])
    return (f'<g transform="translate({f(x)} {f(y)}) scale({f(s)})">'
            f'<path d="{RING}" fill="none" stroke="{ring}" stroke-width="7"/>'
            f'<circle cx="{f(DOT[0])}" cy="{f(DOT[1])}" r="5" fill="{dot}"/>'
            f'<path d="{V_LEFT}" fill="{vl}"/><path d="{V_RIGHT}" fill="{vr}"/></g>')


# ---- the words, as outlines ----
def font(name):
    t = TTFont(os.path.join(FONTS, name))
    return t, t.getGlyphSet(), t.getBestCmap(), t['head'].unitsPerEm


def word(text, fontname, size, tracking_em, x, baseline, width=None):
    """outline path of text; tracking in em; if width is given the tracking is chosen to fill it exactly"""
    t, gs, cmap, upm = font(fontname)
    names = [cmap[ord(ch)] for ch in text]
    adv = sum(gs[n].width for n in names[:-1]) * size / upm
    last = gs[names[-1]]; bp = BoundsPen(gs); last.draw(bp); last_w = bp.bounds[2] * size / upm
    first = gs[names[0]]; bp = BoundsPen(gs); first.draw(bp); lsb = bp.bounds[0] * size / upm
    track = tracking_em * size if width is None else (width - (adv + last_w - lsb)) / (len(names) - 1)
    pen = SVGPathPen(gs, ntos=f)
    cx = x - lsb
    for n in names:
        tp = TransformPen(pen, (size / upm, 0, 0, -size / upm, cx, baseline))
        gs[n].draw(tp)
        cx += gs[n].width * size / upm + track
    total = cx - track - gs[names[-1]].width * size / upm + last_w - (x - lsb) - lsb
    return pen.getCommands(), total


def cap_size(fontname, cap):   # font size whose capital letters are `cap` units tall
    t, gs, cmap, upm = font(fontname)
    return cap * upm / t['OS/2'].sCapHeight


BOLD, MED = 'Inter-Bold.otf', 'Inter-SemiBold.otf'
S1, S2 = cap_size(BOLD, 34), cap_size(MED, 13)


def svg(w, h, body, title='Veridian Robotics'):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f(w)} {f(h)}" width="{f(w * 2)}" height="{f(h * 2)}">'
            f'<title>{title}</title>{body}</svg>\n')


def horizontal(theme):
    ink, sub = (C['ink'], C['grey']) if theme == 'light' else (C['paper'], C['greyDark'])
    tx = 122
    p1, w1 = word('VERIDIAN', BOLD, S1, 0.06, tx, 57)
    p2, _ = word('ROBOTICS', MED, S2, 0, tx, 82, width=w1)
    W = tx + w1 + 4
    return svg(W, 100, emblem(theme) + f'<path d="{p1}" fill="{ink}"/><path d="{p2}" fill="{sub}"/>')


def stacked(theme):
    ink, sub = (C['ink'], C['grey']) if theme == 'light' else (C['paper'], C['greyDark'])
    p1, w1 = word('VERIDIAN', BOLD, S1, 0.06, 0, 0)
    W = w1 + 16
    p1, _ = word('VERIDIAN', BOLD, S1, 0.06, 8, 150)
    p2, _ = word('ROBOTICS', MED, S2, 0, 8, 176, width=w1)
    return svg(W, 186, emblem(theme, (W - 100) / 2, 4) + f'<path d="{p1}" fill="{ink}"/><path d="{p2}" fill="{sub}"/>')


def mark(theme):
    return svg(100, 100, emblem(theme), 'Veridian Robotics mark')


os.makedirs(OUT, exist_ok=True)
files = {
    'veridian-logo.svg': horizontal('light'), 'veridian-logo-dark.svg': horizontal('dark'),
    'veridian-logo-stacked.svg': stacked('light'), 'veridian-logo-stacked-dark.svg': stacked('dark'),
    'veridian-mark.svg': mark('light'), 'veridian-mark-dark.svg': mark('dark'),
}
for name, text in files.items():
    open(os.path.join(OUT, name), 'w', newline='\n').write(text)

# the viewer draws the robot cover from these paths (canvas Path2D), so it needs no image file or font
p1, w1 = word('VERIDIAN', BOLD, S1, 0.06, 0, 0)
p2, _ = word('ROBOTICS', MED, S2, 0, 0, 0, width=w1)
js = {'colors': C, 'ring': RING, 'ringWidth': 7, 'dot': [round(DOT[0], 2), round(DOT[1], 2), 5], 'vLeft': V_LEFT, 'vRight': V_RIGHT,
      'word': p1, 'wordWidth': round(w1, 2), 'wordCap': 34, 'sub': p2, 'subCap': 13}
open(os.path.join(VIEWER, 'veridian-logo.js'), 'w', newline='\n').write(
    '// Veridian Robotics logo as paths (written by tools/brand/make_logo.py; the SVG files are in Robot360/brand)\n'
    '// emblem in a 100 x 100 box; words start at x 0 on the baseline y 0, capitals wordCap / subCap tall\n'
    'window.VERIDIAN_LOGO = ' + json.dumps(js, indent=1) + ';\n')
open(os.path.join(VIEWER, 'veridian-mark.svg'), 'w', newline='\n').write(mark('dark'))
print('wrote', ', '.join(files), '+ viewer-template/veridian-logo.js, veridian-mark.svg')
