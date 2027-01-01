# From what bake.py computed to the pictures the game loads. On its own, a few seconds: blender -b -P tools/scene/finish.py -- <folder>
import json, os, sys, warnings
import numpy as np

DIM, RANGE = 0.05, 4.0  # darkest and brightest light kept
TINT = 3.0  # see packed
LEAST = np.array([0.071, 0.068, 0.063], np.float32)  # or rooms without a lamp are pitch black; what is brighter hardly changes
WOOD, UNDER = ((-7900, -5600), (-750, 650), (-100, 40)), np.array([0.21, 0.22, 0.12], np.float32)  # where the trees are so close that hardly any light arrives, and the least of it on the ground there
SHADE = np.array([0.15, 0.155, 0.095], np.float32)  # the same for the ground outdoors, under a tree or behind a building
REAL, FADE = 0.7, 6  # see join: from which difference on it is a real one (0.7: twice as bright), and over how many samples it goes away
ALONE = 0.5  # see specks: how far from all those around, the closest one included (0.5: 1.6 times brighter or darker)
MOST = 1.0  # see straighten: three times brighter or darker, no more
ROUNDS = 3  # of join: where a face two units wide lies between two others, each round takes half of the step that is left
STEEP = 1.5  # of the light in the air, how much brighter one side can be than the average


def packed(light):
    """Light in a picture: on a logarithmic scale, with tints three times as strong. Compression shifts whole faces by one step of
    grey or of colour: written as it is, a dim wall gets pink and green stripes. fineLight in client/render/fine.js reads it."""
    a = np.log2(np.clip(light, DIM, RANGE) / DIM) / np.log2(RANGE / DIM)
    grey = (a @ np.array([0.25, 0.5, 0.25], a.dtype))[..., None]
    off = (a - grey) * TINT
    room = np.where(off > 0, 1 - grey, grey) / np.maximum(np.abs(off), 1e-6)  # what would not fit loses some colour, not its hue
    return grey + off * np.minimum(room.min(-1, keepdims=True), 1)


def save(path, rgb, quality):
    import bpy
    h, w, _ = rgb.shape
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    a = np.ones((h, w, 4), np.float32)
    a[:, :, :3] = rgb[::-1]  # Blender counts lines from the bottom
    im.pixels.foreach_set(a.ravel())
    im.filepath_raw, im.file_format = path, 'WEBP'
    im.save(filepath=path, quality=quality)
    print(os.path.basename(path), f'{w} x {h}', f'{os.path.getsize(path) / 1e3:.0f} KB')


def near(known, *values):
    """What is not known takes after what is, beside it, along the first axes."""
    n = known.ndim
    while not known.all() and known.any():
        total, sums = np.zeros(known.shape, np.float32), [np.zeros(v.shape, np.float32) for v in values]
        for axis in range(n):
            for d in (-1, 1):
                k = np.roll(known, d, axis).astype(np.float32)
                k[(slice(None),) * axis + (0 if d > 0 else -1,)] = 0
                total += k
                for s, v in zip(sums, values):
                    s += np.roll(v, d, axis) * k.reshape(k.shape + (1,) * (v.ndim - n))
        new = ~known & (total > 0)
        for s, v in zip(sums, values):
            v[new] = (s / np.maximum(total, 1).reshape(total.shape + (1,) * (v.ndim - n)))[new]
        known = known | new


def spread(plan, lit, *pictures):
    """What is buried in another wall takes after the rest of its face, and each face repeats its edges around itself."""
    for x, y, w, h, e, _ in plan['faces']:
        known = lit[y:y + h, x:x + w]
        if not known.all():
            near(known, *[a[y:y + h, x:x + w] for a in pictures])
        for a in pictures:
            for k in range(1, e + 1):
                a[y - k, x:x + w], a[y + h - 1 + k, x:x + w] = a[y, x:x + w], a[y + h - 1, x:x + w]
            for k in range(1, e + 1):
                a[y - e:y + h + e, x - k], a[y - e:y + h + e, x + w - 1 + k] = a[y - e:y + h + e, x], a[y - e:y + h + e, x + w - 1]


class Around:
    """What is around each sample of light, on surfaces that look more or less the same way, whatever faces the map cuts them into."""
    SIDE, WIDE = 16, 4  # of the cells, in map units; how many times they are blurred: some 60 units on each side

    def __init__(self, folder, W, H):
        pixels = np.fromfile(os.path.join(folder, 'pixels.bin'), np.uint32)
        walls = pixels < W * H
        self.pixels, c = pixels[walls], np.fromfile(os.path.join(folder, 'corners.bin'), np.float32).reshape(-1, 4, 3)[walls]
        n = np.cross(c[:, 1] - c[:, 0], c[:, 3] - c[:, 0])
        axis = np.abs(n).argmax(1)
        self.way = axis * 2 + (n[np.arange(len(n)), axis] < 0)  # 4: up
        self.open = np.fromfile(os.path.join(folder, 'open.bin'), np.uint8) > 0  # only the sky above
        self.place = c.mean(1)
        self.at = self.place / self.SIDE
        self.low = np.floor(self.at.min(0)).astype(np.int64) - 4
        size = np.ceil(self.at.max(0)).astype(np.int64) - self.low + 5
        self.step = np.array([size[1] * size[2], size[2], 1])
        self.side = self.way * size.prod()
        self.cells, self.where = np.unique(self.side + (np.floor(self.at).astype(np.int64) - self.low) @ self.step, return_inverse=True)

    def mean(self, values, weight):
        """Of values [samples, n], those with more weight counting more."""
        def of(keys, v):  # what these cells hold, or nothing
            i = np.minimum(np.searchsorted(self.cells, keys), len(self.cells) - 1)
            return v[i] * (self.cells[i] == keys)[:, None]
        value = np.stack([np.bincount(self.where, v, len(self.cells)) for v in (*(values * weight[:, None]).T, weight)], 1)
        for _ in range(self.WIDE):
            for s in self.step:
                value = 6 * value + sum(k * of(self.cells + d * s, value) for d, k in ((-2, 1), (-1, 4), (1, 4), (2, 1)))
            value /= 4096
        corner = np.floor(self.at - 0.5).astype(np.int64)
        t, total = self.at - 0.5 - corner, np.zeros((len(self.at), value.shape[1]))
        for i in range(8):
            d = np.array([i >> 2 & 1, i >> 1 & 1, i & 1])
            total += of(self.side + (corner + d - self.low) @ self.step, value) * np.prod(np.where(d, t, 1 - t), 1)[:, None]
        return total[:, :-1] / np.maximum(total[:, -1:], 1e-9)


def tints(around, light):
    """The map cuts walls into narrow faces, cleaned one by one: each keeps an error of its own, and the wall has pink and green
    stripes. Here the tint of the light, not its strength, follows what is around."""
    rgb = light.reshape(-1, 3)[around.pixels]
    lum = rgb.sum(1)
    tint = around.mean(rgb / np.maximum(lum, 1e-6)[:, None], lum / (lum + 0.05))  # what is in the dark has no tint to speak of
    known = tint.sum(1) > 0.5
    light.reshape(-1, 3)[around.pixels[known]] = (tint / np.maximum(tint.sum(1, keepdims=True), 1e-6) * lum[:, None])[known]


def join(plan, folder, light):
    """The same light on both sides of a cut in a wall (joins.mjs): each side does half of the way, and less and less of it over
    some samples from there. A great difference is a real one: something stands along the cut."""
    H, W, _ = light.shape
    here, there = np.fromfile(os.path.join(folder, 'joins.bin'), np.uint32).reshape(-1, 2).T
    a = np.log(np.maximum(light, 1e-4))
    step = a.reshape(-1, 3)[there] - a.reshape(-1, 3)[here]
    step /= 1 + (np.abs(step).max(1, keepdims=True) / REAL) ** 4
    face = np.full((H, W), -1, np.int32)
    for i, (x, y, w, h, _, _) in enumerate(plan['faces']):
        face[y:y + h, x:x + w] = i
    beside = [(axis, d, (np.roll(face, d, axis) == face) & (face >= 0)) for axis in (0, 1) for d in (-1, 1)]
    share = 1 / np.maximum(sum(same.astype(np.float32) for _, _, same in beside) + 1 / FADE ** 2, 1e-6)
    move = np.zeros_like(a)
    for _ in range(6 * FADE):
        move = sum(np.roll(move, d, axis) * same[..., None] for axis, d, same in beside) * share[..., None]
        move.reshape(-1, 3)[here] = step / 2
    light *= np.exp(move)


def rings(known, a):
    """Of each sample, the eight around it: what is not known is not a number."""
    a = np.where(known[..., None], a, np.nan)
    return np.stack([np.roll(a, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j])


def specks(plan, lit, light):
    """A sample is one point of the floor: under the foot of a table, it is in the dark alone, and a stain shows beside it. One
    that has nothing in common with those around gets what they have."""
    face = np.zeros(lit.shape, np.float32)
    for i, (x, y, w, h, _, _) in enumerate(plan['faces']):
        face[y:y + h, x:x + w] = i + 1
    a = np.log(np.maximum(light, 1e-4)).mean(2, keepdims=True)
    around = np.where(rings(lit, face[..., None]) == face[..., None], rings(lit, a), np.nan)[..., 0]
    with warnings.catch_warnings():
        warnings.simplefilter('ignore')  # a sample with nothing known around
        enough = np.isfinite(around).sum(0) >= 3
        nearest = np.nanmin(np.abs(around - a[..., 0]), 0)
        usual = np.nanmedian(around, 0)
    alone = lit & enough & (nearest > ALONE) & (np.abs(usual - a[..., 0]) > ALONE)
    light[alone] *= np.exp(usual - a[..., 0])[alone][:, None]
    print(f'{alone.sum()} samples alone in the dark or in the light')


def straighten(plan, folder, light):
    """At the edge of a face, or beside what hides it, a sample is measured where the wall is seen, up to half a step from the
    place of its pixel: shown there, the light would be late by as much, and two faces that agree along their cut would show it
    wherever the light changes fast. Each such pixel gets what goes, in a straight line, through what was measured."""
    H, W, _ = light.shape
    pixels = np.fromfile(os.path.join(folder, 'pixels.bin'), np.uint32)
    walls = pixels < W * H
    off = np.zeros((H * W, 2), np.float32)
    off[pixels[walls]] = np.clip(np.fromfile(os.path.join(folder, 'off.bin'), np.float32).reshape(-1, 2)[walls], -0.9, 0.9)
    off, known = off.reshape(H, W, 2), np.zeros(H * W, bool)
    known[pixels[walls]] = True
    face = np.full((H, W), -1, np.int32)
    for i, (x, y, w, h, _, _) in enumerate(plan['faces']):
        face[y:y + h, x:x + w] = i
    face[~known.reshape(H, W)] = -1
    a, move = np.log(np.maximum(light, 1e-4)), np.zeros_like(light)
    for axis, k in ((1, 0), (0, 1)):
        for side in (-1, 1):  # towards the sample beside it, further inside
            there = (off[..., k] * side > 0.05) & (np.roll(face, -side, axis) == face) & (face >= 0)
            away = off[..., k] * side
            step = (np.roll(a, -side, axis) - a) / np.maximum(1 + np.roll(off[..., k], -side, axis) * side - away, 0.4)[..., None]
            move -= np.where(there[..., None], away[..., None] * step, 0)
    light *= np.exp(np.clip(move, -MOST, MOST))


def least(around, rows, W):
    """The least light, for each sample: more of it on the ground outdoors, and in the wood, less and less over 300 units around.
    Not in the air: the camera would open less, and the trunks be darker still."""
    away = np.sqrt(sum(np.maximum(np.maximum(lo - around.place[:, c], around.place[:, c] - hi), 0) ** 2 for c, (lo, hi) in enumerate(WOOD)))
    k = np.clip(1 - away / 300, 0, 1)
    k = (k * k * (3 - 2 * k))[:, None]
    ground = around.open * (around.way == 4)
    ground = ground * np.clip(around.mean(ground[:, None], np.ones(len(ground))) * 2 - 1, 0, 1)[:, 0]  # nothing at the edge of a roof
    out = np.tile(LEAST, (rows * W, 1))
    out[around.pixels] += k * (UNDER - LEAST) + (ground[:, None] * (1 - k)) * (SHADE - LEAST)
    return out.reshape(rows, W, 3)


def finish(folder):
    plan = json.load(open(os.path.join(folder, 'plan.json')))
    W, H, out = plan['width'], plan['height'], plan['out']
    b = np.load(os.path.join(folder, 'baked.npz'))
    came, sun = b['lamps'] + b['rest'], b['sunny'][:H].max(2)
    around, bare, lit = Around(folder, W, H), np.zeros((H, W), bool), np.zeros((H, W), bool)
    lit.reshape(-1)[around.pixels] = True
    specks(plan, lit, came[:H])
    bare.reshape(-1)[around.pixels] = around.open
    tints(around, came[:H])
    spread(plan, lit, came[:H])
    for _ in range(ROUNDS):
        join(plan, folder, came[:H])
    straighten(plan, folder, came[:H])
    light = np.hypot(came, least(around, len(came), W))
    walls, share = light[:H].copy(), np.zeros((H, W), np.float32)
    for (x, y, w, h, _, sharp), full, sky in zip(plan['faces'], plan['facing'], plan['outdoor']):
        # the sun: what arrives over what would without any shadow, the most a face gets. See "sunny" in client/render/surface.js.
        # Outdoors, samples are too far apart for the shadows of the trees, and the sun map sees everything: it decides
        if full > 0.1:
            block = np.clip(sun[y:y + h, x:x + w] / full, 0, 1)
            share[y:y + h, x:x + w] = 0.55 + 0.45 * block if sharp else 0.45 * np.where(bare[y:y + h, x:x + w] | bool(sky), 1, block)
    spread(plan, lit, walls, share)
    save(os.path.join(out, 'walls.webp'), packed(walls), 91)  # with much less, compression gives each part of a wall its own light again
    save(os.path.join(out, 'sun.webp'), np.repeat(share[:, :, None], 3, 2), 85)

    nx, ny, nz = plan['points']
    sides = lambda a: a.reshape(-1, *a.shape[2:])[:nx * ny * nz * 6].reshape(nz, ny, nx, 6, *a.shape[2:])
    air = sides(light[H:])
    mean = air.mean(3)
    lum = air @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    level = np.maximum(lum.mean(3), 1e-4)
    slope = np.stack([(lum[..., 0] - lum[..., 1]) / 2, (lum[..., 2] - lum[..., 3]) / 2, (lum[..., 4] - lum[..., 5]) / 2], -1) / level[..., None]
    sky = np.clip(sides(b['open']).sum(3) / 3, 0, 1)  # out in the open: 1 above, a half on each side
    near(sides(came[H:]).mean((3, 4)) > 2e-3, mean, slope, sky)  # nothing arrives in the walls, and between ceilings and floors
    # one picture: the average, the slope, the sky, side by side; a floor below the other
    page = np.concatenate([packed(mean), np.clip(slope / STEEP / 2 + 0.5, 0, 1), np.repeat(sky[..., None], 3, 3)], 2).reshape(nz * ny, nx * 3, 3)
    save(os.path.join(out, 'air.webp'), page, 92)
    np.savez(os.path.join(folder, 'finished.npz'), walls=walls, share=share, mean=mean, slope=slope, sky=sky)


if __name__ == '__main__':
    finish(sys.argv[-1])
