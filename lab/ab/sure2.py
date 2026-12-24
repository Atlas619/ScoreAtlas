# sure2.py DIR...: "sure first", as sure.py, with a jump told from walking on (a rest of many bars) and the wait by what is known:
#   need = seconds by how many agree. The followers' tracks of a GitHub run (TRACK=1; DIR/PIECE/sf-b.raw.trk ...), truth every 0.1 s.
# Prints for every rule: right / wrong / nothing / wrong page; jumps shown, wrong ones, wrong page (an hour); seconds until the right bar and the right page after a real restart.
import bisect, collections, glob, json, os, sys
RULES = collections.OrderedDict()
def rule(name, by, ahead=1, plus=0, lone=0, near=0): RULES[name] = dict(by=by, ahead=ahead, plus=plus, lone=lone, near=near)
RULES['live'] = None
rule('0/.5/1/2/4', (9, 4, 2, 1, .5, 0)); rule('.5 all of 4', (9, 9, 9, 9, .5, .5)); rule('1 all of 4', (9, 9, 9, 9, 1, 1)); rule('1.5 all of 4', (9, 9, 9, 9, 1.5, 1.5)); rule('2 all of 4', (9, 9, 9, 9, 2, 2))
rule('A .3', (9, 5, 3, 2, 1, .3)); rule('A .3 ahead+1', (9, 5, 3, 2, 1, .3), plus=1); rule('A .3 ahead+1.5', (9, 5, 3, 2, 1, .3), plus=1.5)
rule('B .5', (9, 5, 3, 2, 1, .5)); rule('B .5 ahead+1', (9, 5, 3, 2, 1, .5), plus=1); rule('B .5 ahead+1.5', (9, 5, 3, 2, 1, .5), plus=1.5); rule('B .5 ahead+2.5', (9, 5, 3, 2, 1, .5), plus=2.5)
rule('C 1', (9, 6, 4, 3, 1.5, 1)); rule('C 1 ahead+1', (9, 6, 4, 3, 1.5, 1), plus=1); rule('C 1 ahead+2', (9, 6, 4, 3, 1.5, 1), plus=2)
rule('D 1.5 ahead+1', (9, 8, 6, 4, 2, 1.5), plus=1); rule('E 2 ahead+1', (9, 8, 6, 4, 3, 2), plus=1)
def gate(T, B, P, ST, L, F, flips, moves, R):
    """T time, B bar shown (count of the key), P page, ST state (2 sure), L the bar in the followers' own count, F the five followers' (bar, state, page)*5, flips [(t, page)] turned by hand, moves: times of jumps of the
    follower in charge and changes of who is in charge (None: unknown, every leap is a jump) -> [(bar or -1, page)]"""
    out = []; acc = -1; page = P[0]; pend = None; fi = mi = 0; tm = -9; tok = T[0]
    for i, t in enumerate(T):
        hand = False
        while fi < len(flips) and flips[fi][0] <= t: page = flips[fi][1]; fi += 1; hand = True
        while moves is not None and mi < len(moves) and moves[mi] <= t + .05: tm = moves[mi]; mi += 1
        b = B[i] if ST[i] == 2 else -1
        if R is None: out.append((b, P[i])); continue
        if hand and P[i] == page: acc = -1; pend = None  # the pianist turned the page: whatever is found there counts at once
        if b < 0:
            if pend and t - pend[1] > 1.5 and t - pend[3] > 1.5: pend = None
            if not pend and abs(P[i] - page) <= 1 and (acc < 0 or tm <= tok): page = P[i]
            out.append((-1, page)); continue
        d = b - acc
        if acc < 0 or -4 <= d <= 6 or (moves is not None and tm <= tok): acc = b; pend = None; page = P[i]; tok = t; out.append((b, page)); continue
        if pend is None or not -4 <= b - pend[2] <= 6: pend = [b, t, b, t]
        pend[2] = b; pend[3] = t
        ag = sum(F[i][k + 1] == 2 and abs(F[i][k] - L[i]) <= 2 for k in range(0, len(F[i]), 3))
        need = R['by'][ag] + (R['plus'] if 0 < d <= 20 else 0)
        if t - pend[1] >= need - 1e-6: acc = b; pend = None; page = P[i]; tok = t; out.append((b, page))
        else: out.append((-1, page))
    return out
q = lambda L, f: sorted(L)[min(len(L) - 1, int(f * len(L)))] if L else -1
def show(name, c, H):
    n = c['n']; w = c['wait']; p = c['pwait']
    if c.get('pj'): print(f"  {name:>16}  jumps to another page that land right {100*(1-c['badp']/c['pj']):5.1f}% of {c['pj']} | right bar within 2 s {100*sum(x<=2 for x in w)/len(w):5.1f}%, 4 s {100*sum(x<=4 for x in w)/len(w):5.1f}%" + (f" | right page within 2 s {100*sum(x<=2 for x in p)/len(p):5.1f}%, 4 s {100*sum(x<=4 for x in p)/len(p):5.1f}%" if p else ''))
    print(f"  {name:>16}  {100*c['right']/n:6.2f} {100*c['wrong']/n:5.2f} {100*(n-c['right']-c['wrong'])/n:5.2f} {100*c['page']/n:6.2f} | {c['jumps']/H:6.1f} {c['bad']/H:5.1f} {c['badp']/H:5.1f} | {q(w,.5):4.1f} {q(w,.75):4.1f} {q(w,.9):4.1f} {100*sum(x>5 for x in w)/max(1,len(w)):4.1f}% >5s of {len(w)} | {q(p,.5):4.1f} {q(p,.75):4.1f} {q(p,.9):4.1f} {100*sum(x>5 for x in p)/max(1,len(p)):4.1f}% of {len(p)}", flush=True)
HEAD = '              rule   right wrong none wrong-page | jumps, wrong, to a wrong page (an hour) | s to the right bar 1/2 3/4 9/10 | s to the right page (when another is needed)'
new = lambda: dict(n=0, right=0, wrong=0, page=0, jumps=0, bad=0, badp=0, wait=[], pwait=[])
def judge_pub(r, out, c, flip):
    last = -1; lp = out[0][1]; i = 0; N = len(r)
    for x, (b, p) in zip(r, out):
        if x[0] < 0 or x[3] < 0: last = b if b >= 0 else last; lp = p; continue
        c['n'] += 1; c['right'] += b >= 0 and abs(b - x[3]) <= 1; c['wrong'] += b >= 0 and abs(b - x[3]) > 1; c['page'] += p not in (x[4], x[5])
        if b >= 0 and last >= 0 and not -4 <= b - last <= 6: c['jumps'] += 1; c['bad'] += abs(b - x[3]) > 4
        if p != lp and p != lp + 1 and not (flip and x[2] < .25): c['pj'] = c.get('pj', 0) + 1; c['badp'] += p not in (x[4], x[5])
        if b >= 0: last = b
        lp = p
    segs = collections.OrderedDict()
    for k, x in enumerate(r):
        if x[0] >= 0 and x[3] >= 0: segs.setdefault(x[0], []).append(k)
    for ks in list(segs.values())[1:]:
        if r[ks[-1]][2] < 4: continue
        w = next((r[k][2] for k in ks if out[k][0] >= 0 and abs(out[k][0] - r[k][3]) <= 1 and out[k][1] in (r[k][4], r[k][5])), 99); c['wait'].append(w)
        if out[ks[0] - 1][1] not in (r[ks[0]][4], r[ks[0]][5]) and not flip: c['pwait'].append(next((r[k][2] for k in ks if out[k][1] in (r[k][4], r[k][5])), 99))
ONLY = '--ran' in sys.argv  # only what the app showed
def pub(dirs):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import voterule
    fs = sorted(sum((glob.glob(d + '/*/*.trk') for d in dirs), []))
    for lab, what in (('sf', 'practice, the pianist flips pages'), ('sn', 'practice, no page flips')):
        F = [f for f in fs if os.path.basename(f).startswith(lab)]; print(f'{what}: {len(F)} runs'); print(HEAD); tr = {}
        for f in F:
            r = [json.loads(l) for l in open(f) if l.strip()]; rows = [(x[1], [tuple(x[7][i:i + 3]) for i in range(0, len(x[7]), 3)], 0) for x in r]
            live = voterule.run(rows, dict(t=[5, 3, 1, .5, 0], lone='far')); tr[f] = (r, live)
        same = sum(a[1] == x[6] for r, l in tr.values() for a, x in zip(l, r)); tot = sum(len(r) for r, _ in tr.values()); print(f'  (the vote worked out again shows the page the app showed {100*same/tot:.1f}% of the time)')
        if all(len(r[0]) > 8 for r, _ in tr.values()):  # the bar and page the app showed, as written down while it ran
            c = new(); H = 0
            for r, l in tr.values(): judge_pub(r, [(x[8], x[6]) for x in r], c, lab == 'sf'); H += (r[-1][1] - r[0][1]) / 3600
            show('as it ran', c, H)
            if ONLY: continue
        for name, R in RULES.items():
            c = new(); H = 0
            for r, l in tr.values():
                T = [x[1] for x in r]; fl = [(x[1], x[4]) for a, x in zip(r, r[1:]) if x[0] >= 0 and x[0] != a[0] and x[4]] if lab == 'sf' else []
                out = gate(T, [a[0] for a in l], [a[1] for a in l], [a[2] for a in l], [a[0] for a in l], [x[7] for x in r], fl, None, R); judge_pub(r, out, c, lab == 'sf'); H += (T[-1] - T[0]) / 3600
            show(name, c, H)
if __name__ == '__main__': pub([a for a in sys.argv[1:] if a[0] != '-'])
