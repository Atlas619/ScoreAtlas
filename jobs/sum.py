# sum.py FOLDER: the results of eng.sh jobs (FOLDER/*/{f,n}I-SEED.tmp, any depth) put together: right / wrong / right page of every engine I, with (f) and without (n) page flips, the mean over seeds, then over pieces; and against engine 1 (or the first of its group: GROUP=3 -> 1-3, 4-6): the mean difference, its standard error, better/worse pieces
import sys, os, re, json, collections, math
G = int(os.environ.get('GROUP', '3')); R = collections.defaultdict(lambda: collections.defaultdict(list)); bad = 0
for d, _, fs in os.walk(sys.argv[1]):
    for f in fs:
        m = re.fullmatch(r'([fn])(\d+)-(\w)\.tmp', f)
        if not m or m[2] == '0': continue
        j = [json.loads(l) for l in open(os.path.join(d, f)) if l.startswith('{"tag"')]
        if not j: bad += 1; continue
        p = j[0]['practice']; R[('scan ' if 'xa_' in d else 'lab ') + j[0]['tag']][(m[1], int(m[2]))].append((100 * p['right'], 100 * (1 - p['right'] - p['none']), 100 * p['page'], m[3]))
print(len(R), 'pieces;', bad, 'runs without a result')
for S in ('scan ', 'lab '):
    P = {t: r for t, r in R.items() if t.startswith(S)}; K = sorted({k for r in P.values() for k in r})
    full = [t for t in P if all(k in P[t] for k in K)]; print(S, len(full), 'complete pieces of', len(P))
    if not full: continue
    M = lambda t, k, q: sum(x[q] for x in P[t][k]) / len(P[t][k])
    for k in K:
        v = [sum(M(t, k, q) for t in full) / len(full) for q in range(3)]; b = (k[0], (k[1] - 1) // G * G + 1); s = f"{S}{k[0]}{k[1]}: {v[0]:.2f} / {v[1]:.2f} / {v[2]:.2f}"
        if b != k:
            for q, w in enumerate(('right', 'wrong', 'page')):
                D = [M(t, k, q) - M(t, b, q) for t in full]; a = sum(D) / len(D); e = math.sqrt(sum((x - a) ** 2 for x in D) / max(1, len(D) - 1) / len(D)); s += f" | {w} {a:+.2f} (se {e:.2f})"
            D = sorted((M(t, k, 0) - M(t, b, 0), t) for t in full); s += f" | better {sum(x > .3 for x, _ in D)}, worse {sum(x < -.3 for x, _ in D)}, worst {D[0][1][5:27]} {D[0][0]:+.1f}"
        print(s)
