# What is far from any change keeps the light of the last time: only the rest is computed again. See bake.py.
# Nothing to say beforehand: the scene of the last time is kept with its light, and the two are compared. A few of the samples that keep
# theirs are computed all the same, everywhere: where they disagree, what is around is computed too.
import hashlib, json, os
import bpy
import numpy as np

CELL = 64  # map units: how finely one knows where something has changed
REACH = 400  # map units around a change that are computed again: ten metres
ALIKE = 0.08  # two colours, from 0 to 1, that send back the same light
SHARE, PLACE, OFF, FEW = 0.03, 400, 0.06, 8  # see doubts: how many of the kept samples are computed, the size of the places where they are compared, the difference (log2) that counts, how many samples say nothing
DARK = 0.066  # light added before comparing: nobody sees what is darker
KEY = np.array([1000003, 998244353, 1315423911, 7368787, 15485863, 32452843, 49979687, 67867967, 86028121, 104395301, 122949823, 141650939], np.int64)


def average(folder, i, side=256):
    """A picture of the scene, smaller: [side, side, 3]."""
    im = bpy.data.images.load(os.path.join(folder, 'tex', f'{i}.png'), check_existing=False)
    im.colorspace_settings.name = 'Non-Color'
    im.scale(side, side)
    a = np.empty(side * side * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(side, side, 4)[:, :, :3]


def surfaces(scene):
    """Every triangle that stops light: where it is, a number for its shape and its kind, and its colour. Glass stops none."""
    places, keys, colours, pictures = [], [], [], {}
    for m in scene['meshes']:
        if m['glass']:
            continue
        flat = np.linalg.norm(np.cross(*(m['position'][m['index'][:, k]] - m['position'][m['index'][:, 0]] for k in (1, 2))), axis=1) < 1e-3
        m['index'] = m['index'][~flat]
        t = m['position'][m['index']]
        colour = np.tile(np.minimum(np.array(m['tint'][:3], np.float32), 1), (len(t), 1))
        if m['shines']:
            colour[:] = 0
        elif m['map'] is not None and m['uv'] is not None:
            p = pictures.setdefault(m['map'], None)
            if p is None:
                p = pictures[m['map']] = average(scene['folder'], m['map'])
            uv = (m['uv'] * np.array(m['scale'][:2], np.float32))[m['index']]
            middle = uv.mean(1, keepdims=True)
            at = np.floor(np.concatenate([middle, (uv + middle) / 2], 1) % 1 * len(p)).astype(int) % len(p)
            colour *= p[at[:, :, 1], at[:, :, 0]].mean(1)
        q = np.sort(np.round(t * 4).astype(np.int64) @ np.array([1, 1 << 20, 1 << 40]), 1)
        kind = int(hashlib.md5(json.dumps([m['cut'] > 0, m['leaves']]).encode()).hexdigest()[:12], 16)
        places.append(t)
        keys.append((q * KEY[:3]).sum(1) + kind)
        colours.append(colour)
    return {'places': np.concatenate(places).astype(np.float32), 'keys': np.concatenate(keys), 'colours': np.concatenate(colours).astype(np.float32)}


def lamps(scene):
    return sorted(json.dumps(e, sort_keys=True) for e in scene['lights'] if e['classname'] != 'light_environment')


def find(sorted_keys, keys):
    i = np.minimum(np.searchsorted(sorted_keys, keys), len(sorted_keys) - 1)
    return i, sorted_keys[i] == keys


def spots(t):
    """The cells of CELL units that these triangles cross, with the plane they lie in: a floor that the map has cut another way has
    the same ones."""
    out = set()
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    for p, n in zip(t, n):
        a = int(np.abs(n).argmax())
        u, v = [k for k in range(3) if k != a]
        lo, hi = np.ceil(p.min(0) / 16 - 1e-6), np.floor(p.max(0) / 16 + 1e-6)
        x, y = np.meshgrid(np.arange(lo[u], hi[u] + 1) * 16, np.arange(lo[v], hi[v] + 1) * 16)
        x, y, sides = x.ravel(), y.ravel(), []
        for i in range(3):
            b, c = p[i], p[(i + 1) % 3]
            sides.append(((c[u] - b[u]) * (y - b[v]) - (c[v] - b[v]) * (x - b[u])) / max(np.hypot(c[u] - b[u], c[v] - b[v]), 1e-6) * np.sign(n[a]) * (-1 if a == 1 else 1))
        inside = (np.array(sides) > -0.5).all(0)  # so near a side, it counts for both of the triangles that share it
        x, y = x[inside], y[inside]
        z = (n @ p[0] - n[u] * x - n[v] * y) / n[a]
        plane = (a, *np.round(n * 50).astype(int), int(round(n @ p[0])))
        out.update((plane, int(i), int(j), int(k)) for i, j, k in zip(x, y, np.round(z)))
    return out


def changes(old, new):
    """Where something has come, gone or taken another colour: points of the map."""
    points = []
    order = np.argsort(old['keys'])
    i, known = find(old['keys'][order], new['keys'])
    known &= (np.abs(old['colours'][order][i] - new['colours']).max(1) < ALIKE)
    come = new['places'][~known]
    gone = old['places'][~np.isin(old['keys'], new['keys'][known])]
    size = lambda t: (t.max(1) - t.min(1)).max(1)
    for t in (come, gone):
        points.append(t[size(t) < CELL].mean(1))
    for plane, *at in spots(come[size(come) >= CELL]) ^ spots(gone[size(gone) >= CELL]):
        at.insert(plane[0], at.pop())
        points.append(np.array([at], np.float32))
    for e in set(old['lamps']) ^ set(new['lamps']):
        points.append(np.array([[float(v) for v in json.loads(e)['origin'].split()]], np.float32))
    return np.unique(np.round(np.concatenate(points) / CELL), axis=0) * CELL


def around(points, places, reach=REACH):
    """Which of these places are within reach of one of the points."""
    cells, where = np.unique(np.round(places / CELL).astype(np.int64) @ np.array([1, 1 << 20, 1 << 40]), return_inverse=True)
    first = np.zeros(len(cells), np.int64)
    first[where] = np.arange(len(where))
    middle, near = np.round(places[first] / CELL) * CELL, np.zeros(len(cells), bool)
    for i in range(0, len(points), 64):
        for j in range(0, len(cells), 20000):
            near[j:j + 20000] |= (((middle[j:j + 20000, None] - points[None, i:i + 64]) ** 2).sum(2) < (reach + CELL) ** 2).any(1)
    return near[where]


def doubts(places, before, now):
    """Where the light of these samples is no longer what it was: the middles of such places. before, now: [samples, 3]."""
    off = np.log2((now.mean(1) + DARK) / (before.mean(1) + DARK))
    cells, where, n = np.unique(np.round(places / PLACE).astype(np.int64), axis=0, return_inverse=True, return_counts=True)
    where = where.ravel()
    mean = np.bincount(where, off) / n
    spread = np.sqrt(np.maximum(np.bincount(where, off ** 2) / n - mean ** 2, 0) / np.maximum(n - 1, 1))
    return cells[(n >= FEW) & (np.abs(mean) > OFF + 3 * spread)] * float(PLACE)


def names(corners):
    """A number for each sample of light: where it stands, whatever its place in the picture."""
    return (np.round(corners.reshape(-1, 12) * 20).astype(np.int64) * KEY).sum(1)
