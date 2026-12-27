# limits.py DIR [FINE BAD]: which photos read well? DIR: TAG.N.txt from jobs/faults.sh. A photo is fine when at most FINE (5) points of notes right are lost against the clean scan of the
# same pages (N = -1), bad from BAD (15) on. Two ways to tell them apart from the photo alone (engine/photocheck.js): limits (any number over its limit: rejected) and the best case, a
# logistic model of all numbers; both fitted on one half of the pieces and judged on the other, both ways round. Prints how often a fine photo is rejected and a bad one let through, by fault too
import sys, re, json, glob, os, itertools, numpy as np
d = sys.argv[1]; FINE, BAD = (float(x) for x in (sys.argv[2:4] or (5, 15))); P = {}
for f in glob.glob(d + '/**/*.txt', recursive=True):
    m = re.match(r'(.+)\.(-?\d+)\.txt$', os.path.basename(f)); L = open(f).read().split('\n') if m else []
    if len(L) < 2 or not L[0].startswith('{') or not L[1].startswith('['): continue
    s = re.search(r'F1 ([\d.]+)', '\n'.join(L)); P[m[1], int(m[2])] = dict(json.loads(L[0]), f1=float(s[1]) if s else 0., num=json.loads(L[1]))
K = ['edge', 'grain', 'uneven', 'lines', 'bent']; F = ['blur', 'move', 'dark', 'shadow', 'angle', 'far', 'bend']; X, loss, tag, kind = [], [], [], []
for (t, n), r in sorted(P.items()):
    c = P.get((t, -1))
    if n < 0 or not c or c['f1'] < 40: continue
    pg = [p for p in r['num'] if p['staves'] >= 2] or r['num']; cp = [p for p in c['num'] if p['staves'] >= 2] or c['num']
    X.append([max(p['edge'] for p in pg), max(p['grain'] for p in pg), max(p['uneven'] for p in pg), 1 - min(p['lines'] for p in pg), max(p.get('bent', 0) for p in pg)]); loss.append(c['f1'] - r['f1']); tag.append(t); kind.append('good' if n == 0 else F[(n - 1) % 7] if n <= 14 else 'mixed')
X, loss, kind, tag = np.array(X), np.array(loss), np.array(kind), np.array(tag); fine, bad = loss <= FINE, loss >= BAD; T = sorted(set(tag)); half = np.array([T.index(t) % 2 for t in tag])
print(f'{len(T)} pieces, {len(loss)} photos: fine {fine.sum()}, between {(~fine & ~bad).sum()}, bad {bad.sum()}')
for k in ['good'] + F + ['mixed']: q = kind == k; print(f'  {k:>7}: points lost, median {np.median(loss[q]):5.1f}, worst quarter {np.percentile(loss[q], 75):5.1f} | fine {fine[q].sum()}, bad {bad[q].sum()} of {q.sum()}') if q.any() else None
def cost(rej, q): a, b = rej[q & fine].mean() if (q & fine).any() else 0, (~rej[q & bad]).mean() if (q & bad).any() else 0; return max(a, b) + .25 * (a + b)
def limits(q):
    best = np.array([X[q][:, j].max() + 1 for j in range(X.shape[1])]); c = cost((X > best).any(1), q)
    for _ in range(4):
        for j in range(X.shape[1]):
            for v in [*np.quantile(X[q][:, j], np.linspace(.02, .995, 80)), X[q][:, j].max() + 1]:
                b = best.copy(); b[j] = v; e = cost((X > b).any(1), q)
                if e < c - 1e-9: best, c = b, e
    return best
def model(q):
    Z = np.hstack([np.log(np.maximum(X, 1e-3)), np.ones((len(X), 1))]); mu, sd = Z[q].mean(0), Z[q].std(0) + 1e-9; mu[-1], sd[-1] = 0, 1; Z = (Z - mu) / sd; u = q & (fine | bad); y = bad[u].astype(float); w = np.zeros(Z.shape[1]); g = np.where(y > 0, .5 / max(1, y.sum()), .5 / max(1, (1 - y).sum())) * len(y)
    for _ in range(4000): p = 1 / (1 + np.exp(-Z[u] @ w)); w -= .3 * (Z[u].T @ (g * (p - y)) / len(y) + .002 * w)
    s = Z @ w; cut = min(np.quantile(s[q], np.linspace(.02, .98, 97)), key=lambda v: cost(s > v, q)); return s > cut
L, M = np.zeros(len(X), bool), np.zeros(len(X), bool)
for h in (0, 1): b = limits(half != h); L[half == h] = (X > b).any(1)[half == h]; M[half == h] = model(half != h)[half == h]; print('limits from half', 1 - h, dict(zip(K, b.round(3))))
for nm, R in (('limits', L), ('best case', M)): print(f'{nm:>9}: fine photos rejected {100 * R[fine].mean():.1f}%, bad ones let through {100 * (~R[bad]).mean():.1f}%, between: {100 * R[~fine & ~bad].mean():.0f}% rejected | ' + ', '.join(f'{k} {R[fine & (kind == k)].sum()}/{(fine & (kind == k)).sum()} {(~R)[bad & (kind == k)].sum()}/{(bad & (kind == k)).sum()}' for k in F + ['mixed']))
b = limits(np.ones(len(X), bool)); print('limits from all pieces', dict(zip(K, b.round(3))))
