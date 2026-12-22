# pagecheck.py: is a test page printed right? What is really printed (read from the PDF itself) against the true score.
#   check(tag, pdf, xml) -> list of what is wrong, in plain words ([] = right)      python3 pagecheck.py FOLDER [TAG ...]
import re, subprocess, sys, json, os, html, statistics
S = os.path.dirname(os.path.abspath(__file__)); HEAD = '\ue0a4\ue0a3\ue0a2\ue0a0'  # MuseScore's note heads: black, half, whole, double whole
def printed(pdf):  # per page: width, height, [(x0, y0, x1, y1, signs)], in points; a note head is in the middle of its box
    t = subprocess.run(['pdftotext', '-bbox', pdf, '-'], capture_output=True, text=True, check=True).stdout; out = []
    for p in t.split('<page ')[1:]:
        W, H = (float(v) for v in re.match(r'width="([\d.]+)" height="([\d.]+)"', p).groups())
        out.append((W, H, [(*map(float, m.groups()[:4]), html.unescape(m[5])) for m in re.finditer(r'<word xMin="([-\d.]+)" yMin="([-\d.]+)" xMax="([-\d.]+)" yMax="([-\d.]+)">([^<]*)</word>', p)]))
    return out
def true_heads(xml):  # places where the true score prints a note head (a note two voices share at a time is one head)
    x = open(xml, encoding='utf8', errors='replace').read(); s = set()
    for part, body in enumerate(re.findall(r'<part id=.*?</part>', x, re.S)):
        for k, m in enumerate(re.findall(r'<measure\b.*?</measure>', body, re.S)):
            t = last = g = 0
            for e in re.finditer(r'<(note|backup|forward)\b([^>]*)>(.*?)</\1>', m, re.S):
                d = re.search(r'<duration>(\d+)', e[3]); d = int(d[1]) if d else 0
                if e[1] != 'note': t += d if e[1] == 'forward' else -d; continue
                ch, gr = '<chord' in e[3], '<grace' in e[3]; at = last if ch else t; g += gr and not ch
                p = re.search(r'<step>(\w)</step>.*?<octave>(-?\d+)', e[3], re.S); st = re.search(r'<staff>(\d+)', e[3])
                if p and 'print-object="no"' not in e[2]: s.add((part, k, at, g if gr else 0, st and st[1], p[1], p[2]))
                if not ch: last = t; t += 0 if gr else d
    return len(s)
def head_size(pdf, P):  # width of a black head in staff spaces, on the page with most notes
    n, w = max((sum(any(q == HEAD[0] for q in u[4]) for u in w), i) for i, (_, _, w) in enumerate(P))
    heads = sorted(c - a for a, b, c, d, s in P[w][2] if s == HEAD[0])[-9]  # (not the small cadenza notes)
    raw = subprocess.run(['pdftoppm', '-r', '200', '-f', str(w + 1), '-l', str(w + 1), '-gray', pdf], capture_output=True).stdout
    _, wh, _, px = raw.split(b'\n', 3); W, H = map(int, wh.split()); black = [px[y * W:(y + 1) * W].count(0) for y in range(H)]; rows, last = [], -9
    for y in range(H):
        if black[y] > .55 * max(black): rows.append(y) if y - last > 1 else None; last = y
    return heads / (statistics.median(b - a for a, b in zip(rows, rows[1:]) if b - a < 27) * 72 / 200)
def check(tag, pdf, xml, show=False):
    if not os.path.exists(pdf): return [f'{tag}: no page ({pdf})']
    P = printed(pdf); n = off = over = 0; what = {}; trill = sum('\ueaa4' in u[4] and u[2] - u[0] > .6 * W for W, H, w in P for u in w)
    for W, H, w in P:
        h = [u[:4] for u in w for q in u[4] if q in HEAD]; rest = [u for u in w if not any(q in HEAD + '\ueaa4\ueaa9' for q in u[4])]; n += len(h); off += sum(a < 0 or c > W or b + d < 0 or b + d > 2 * H for a, b, c, d in h)
        for a, b, c, d in h:
            y = (b + d) / 2; r = (d - b) * .15  # signs' boxes are as tall as the font: text and dynamics by the middle half of theirs
            for A, B, C, D, s in rest:
                if min(c, C) - max(a, A) > .3 * (c - a) and B + .25 * (D - B) < y + r and y - r < D - .25 * (D - B) and (s[0] < '\ue000' or s[0] >= '\ue500'): over += 1; what[s] = what.get(s, 0) + 1; break
    if not n: return [f"{tag}: the notes on this page can't be read (not engraved by MuseScore)"]
    T, size = true_heads(xml), head_size(pdf, P)
    if show: print(f'{tag:44s} pages {len(P):3d} heads {n:6d} of {T:6d} {100 * n / T:6.1f}%  off {off:3d}  over {over:4d} {100 * over / n:4.1f}%  size {size:.2f}  {sorted(what.items(), key=lambda k: -k[1])[:4]}')
    return [f'{tag}: {m}' for bad, m in ((not .985 < n / T < 1.03, f'{n} notes printed, the true score has {T}'), (off, f'{off} notes run off the paper'),
        (trill > 2, f'{trill} lines of music have a trill line right across them'), (over > .01 * n, f'{over} of {n} notes have something printed over them'), (not 1.25 < size < 1.4, f'the notes are the wrong size for the staff (a head is {size:.2f} spaces wide, real print 1.3)')) if bad]
def one(a): return check(*a, True)
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    d = sys.argv[1]; L = [(t, f'{S}/{d}/{t}.pdf', f'{S}/../asap/{p["xml_score"]}') for p in json.load(open(S + '/perfs.json')) for t in [p['folder'].replace('/', '_')] if not sys.argv[2:] or t in sys.argv[2:]]
    with ProcessPoolExecutor(4) as x: bad = [m for r in x.map(one, L) for m in r]
    print('\n'.join(bad) or f'all {len(L)} pieces printed right'); sys.exit(bool(bad))
