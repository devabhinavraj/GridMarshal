"""Smart load balancer: least-laxity-first priority + valley filling under a hard transformer cap."""
import math
SLOT, START, N, SAFETY = 0.25, 18.0, 52, 0.92   # 15-min slots, 18:00 -> 07:00, keep 8% headroom
PTS = [(18,150),(19,160),(20,165),(21,150),(22,130),(23,110),(24,95),(26,85),(28,80),(30,95),(31,112)]

def hr(i): return START + i * SLOT
def base(h):
    for (a, x), (b, y) in zip(PTS, PTS[1:]):
        if a <= h <= b: return x + (y - x) * (h - a) / (b - a)
    return PTS[-1][1]
def band(h):
    d = h % 24
    return "peak" if 18 <= d < 22 else "off" if (d >= 23 or d < 6) else "std"
RATE = {"peak": 9.5, "std": 7.0, "off": 5.5}   # INR / kWh
def label(h):
    d = h % 24; return f"{int(d):02d}:{int(round((d % 1) * 60)):02d}"

def prep(v):
    dep = v.depart + 24 if v.depart <= v.arrive else v.depart
    need = max(0.0, v.target - v.battery) / 100 * v.capacity
    s0 = max(0, math.ceil((v.arrive - START) / SLOT))
    s1 = min(N, math.floor((dep - START) / SLOT))
    slack = (dep - v.arrive) - need / v.max_kw
    return dep, need, s0, s1, slack

def uncoordinated(vs):
    load = [0.0] * N; sched = {}
    for v in vs:
        _, need, s0, s1, _ = prep(v); s = [0.0] * N; left = need
        for i in range(s0, N):
            if left <= 0: break
            kw = min(v.max_kw, left / SLOT); s[i] = kw; left -= kw * SLOT; load[i] += kw
        sched[v.id] = s
    return load, sched

def coordinated(vs, limit):
    cap = limit * SAFETY; load = [0.0] * N; sched = {}; info = {}
    order = sorted(vs, key=lambda v: (prep(v)[4], v.battery))          # least slack first = highest priority
    for rank, v in enumerate(order, 1):
        dep, need, s0, s1, slack = prep(v); s = [0.0] * N; left = need
        for i in sorted(range(s0, s1), key=lambda i: (base(hr(i)) + load[i]) + 4 * RATE[band(hr(i))]):
            if left <= 1e-6: break
            room = cap - base(hr(i)) - load[i]
            kw = min(v.max_kw, room, left / SLOT)
            if kw > 0.05: s[i] = kw; load[i] += kw; left -= kw * SLOT
        sched[v.id] = s
        info[v.id] = dict(rank=rank, slack=round(slack, 1), delivered=round(need - max(left, 0), 2), need=round(need, 2),
                          ok=left <= 0.05, level="high" if slack < 2 else "med" if slack < 5 else "low")
    return load, sched, info

def episodes(total, limit):
    n, prev = 0, False
    for t in total:
        o = t > limit
        if o and not prev: n += 1
        prev = o
    return n

def simulate(vs, limit):
    ul, us = uncoordinated(vs); cl, cs, info = coordinated(vs, limit)
    b = [base(hr(i)) for i in range(N)]
    ut = [b[i] + ul[i] for i in range(N)]; ct = [b[i] + cl[i] for i in range(N)]
    cost = lambda sch: sum(kw * SLOT * RATE[band(hr(i))] for s in sch.values() for i, kw in enumerate(s))
    pu, pc = max(ut), max(ct)
    ok = sum(1 for v in vs if info[v.id]["ok"])
    slots = [dict(t=label(hr(i)), base=round(b[i], 1), unc=round(ut[i], 1), coord=round(ct[i], 1),
                  band=band(hr(i)), rate=RATE[band(hr(i))]) for i in range(N)]
    cars = [dict(id=v.id, owner=v.owner, bay=v.bay, battery=v.battery, target=v.target, capacity=v.capacity,
                 max_kw=v.max_kw, arrive=label(v.arrive), depart=label(v.depart), plan=[round(x, 1) for x in cs[v.id]],
                 **info[v.id]) for v in vs]
    cars.sort(key=lambda c: c["rank"])
    return dict(limit=limit, slots=slots, vehicles=cars, metrics=dict(
        peak_unc=round(pu, 1), peak_coord=round(pc, 1), reduction=round((pu - pc) / pu * 100, 1) if pu else 0,
        trips_unc=episodes(ut, limit), trips_coord=episodes(ct, limit),
        on_time=round(ok / len(vs) * 100, 1) if vs else 100, cars=len(vs),
        cost_unc=round(cost(us)), cost_coord=round(cost(cs)), headroom=round(limit - pc, 1)))
