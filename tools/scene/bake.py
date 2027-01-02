# See bake.mjs. Every sample of light is a tiny square of its own, that nothing else sees, baked on one pixel.
# The lamps, and the light that comes from the other walls, take nearly all the time: far from what has changed since the last time, they
# are those of the last time (keep.py).
import hashlib, json, os, sys, time
sys.path.insert(0, sys.argv[sys.argv.index('--') + 1])
import bpy
import numpy as np
import scene as sc
import keep

folder, last, whole = sys.argv[sys.argv.index('--') + 2:][:3]  # last: the file where the light is kept until the next time
plan = json.load(open(os.path.join(folder, 'plan.json')))
W, H, R = plan['width'], plan['height'], plan['rows']

sc.clean()
s = sc.load(folder)
sc.add(s, glow=0)  # the lamps light, not the pictures of them
sc.light(s)
render = sc.gpu()

corners = np.fromfile(os.path.join(folder, 'corners.bin'), np.float32).reshape(-1, 3)
pixels = np.fromfile(os.path.join(folder, 'pixels.bin'), np.uint32)
n = len(pixels)
image = bpy.data.images.new('light', W, R, alpha=False, float_buffer=True)
image.colorspace_settings.name = 'Non-Color'
mat = bpy.data.materials.new('white')
mat.use_nodes = True
nodes = mat.node_tree.nodes
nodes.clear()
white, out, tex = nodes.new('ShaderNodeBsdfDiffuse'), nodes.new('ShaderNodeOutputMaterial'), nodes.new('ShaderNodeTexImage')
white.inputs['Color'].default_value = (1, 1, 1, 1)
mat.node_tree.links.new(white.outputs[0], out.inputs[0])
tex.image = image
nodes.active = tex


def choose(which):
    """The samples that the next ones to be baked are, all the others gone. which: one boolean for each."""
    for old in [o for o in render.collection.objects if o.name.startswith('samples')]:
        me = old.data
        bpy.data.objects.remove(old)
        bpy.data.meshes.remove(me)
    n = int(which.sum())
    me = bpy.data.meshes.new('samples')
    me.vertices.add(n * 4)
    me.vertices.foreach_set('co', (corners.reshape(-1, 4, 3)[which] * sc.UNIT).ravel())
    me.loops.add(n * 4)
    me.loops.foreach_set('vertex_index', np.arange(n * 4, dtype=np.int32))
    me.polygons.add(n)
    me.polygons.foreach_set('loop_start', np.arange(0, n * 4, 4, dtype=np.int32))
    x, y = pixels[which] % W, pixels[which] // W
    # a little wider on the left: the middle of the pixel must not fall between the two triangles of the square
    uv = np.stack([np.stack([x + a, y + b], 1) for a, b in ((-0.2, 0), (1, 0), (1, 1), (-0.2, 1))], 1).reshape(-1, 2) / np.array([W, R])
    me.uv_layers.new(name='uv').data.foreach_set('uv', uv.astype(np.float32).ravel())
    me.update()
    ob = bpy.data.objects.new('samples', me)
    render.collection.objects.link(ob)
    for ray in ('diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'):
        setattr(ob, f'visible_{ray}', False)
    me.materials.append(mat)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)


render.render.bake.margin = 0
render.render.bake.use_clear = True
sun = bpy.data.objects['sun']


def bake(samples, **what):
    t = time.time()
    render.cycles.samples = samples
    render.cycles.use_adaptive_sampling = False
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={k.upper() for k, on in what.items() if on}, use_clear=True)
    a = np.empty(W * R * 4, np.float32)
    image.pixels.foreach_get(a)
    print(f'baked {sorted(what)} in {time.time() - t:.0f} s')
    return a.reshape(R, W, 4)[:, :, :3].copy()


def picture(name, a):
    im = bpy.data.images.new(name, W, H, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    p = np.ones((H, W, 4), np.float32)
    p[:, :, :3] = a
    im.pixels.foreach_set(p.ravel())
    im.update()
    return im


def denoise(a, guide):
    """Intel's Open Image Denoise, through the compositor of Blender. guide: another colour for each face, so that it does
    not mix those that lie side by side in the picture."""
    stage = bpy.data.scenes.new('clean')
    tree = bpy.data.node_groups.new('clean', 'CompositorNodeTree')
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    stage.compositing_node_group = tree
    clean, end = tree.nodes.new('CompositorNodeDenoise'), tree.nodes.new('NodeGroupOutput')
    for name, values in (('Image', a), ('Albedo', guide)):
        read = tree.nodes.new('CompositorNodeImage')
        read.image = picture(name, values)
        tree.links.new(read.outputs[0], clean.inputs[name])
    tree.links.new(clean.outputs[0], end.inputs[0])
    r = stage.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100
    r.image_settings.file_format, r.image_settings.color_depth = 'OPEN_EXR', '32'
    stage.view_settings.view_transform = 'Raw'
    r.filepath = os.path.join(folder, 'clean.exr')
    stage.camera = bpy.data.objects.new('none', bpy.data.cameras.new('none'))
    stage.collection.objects.link(stage.camera)
    bpy.ops.render.render(write_still=True, scene=stage.name)
    done = bpy.data.images.load(r.filepath)
    done.colorspace_settings.name = 'Non-Color'
    out = np.empty(W * H * 4, np.float32)
    done.pixels.foreach_get(out)
    return out.reshape(H, W, 4)[:, :, :3].copy()


lights = [o for o in render.collection.objects if o.type == 'LIGHT' and o is not sun]
world = render.world.node_tree.nodes['Background'].inputs[1]
glow = world.default_value


def shine(sunny, sky, others):
    sun.hide_render, world.default_value = not sunny, sky
    for o in lights:
        o.hide_render = not others


def slow(which):
    """What comes from the lamps, then from the other walls, for these samples."""
    choose(which)
    shine(False, glow, True)
    # a ray picks one lamp out of hundreds: with too few, walls look stained, and what is narrow cannot be cleaned afterwards
    a = bake(plan['samples'] * 2, direct=True)
    shine(True, glow, True)
    b = bake(plan['samples'], indirect=True)
    return np.concatenate([a.reshape(-1, 3)[pixels[which]], b.reshape(-1, 3)[pixels[which]]], 1)


# The light far from what has changed is that of the last time, if it was computed the same way.
ways = hashlib.sha256(open(sc.__file__, 'rb').read() + json.dumps([bpy.app.version_string, plan['samples'], s['sun'], s['sunlight']]).encode()).hexdigest()
here = {**keep.surfaces(s), 'lamps': np.array(keep.lamps(s))}
names, middles = keep.names(corners), corners.reshape(-1, 4, 3).mean(1)
light, todo = np.zeros((n, 6), np.float32), np.ones(n, bool)  # todo: what is still to be computed
old = np.load(last) if whole != 'whole' and os.path.exists(last) else None
if old is None:
    print('no light of the last time to start from: all of it is computed')
elif str(old['ways']) != ways:
    print('the light of the last time was computed another way: all of it is computed')
else:
    order = np.argsort(old['names'])
    i, known = keep.find(old['names'][order], names)
    light[known] = old['light'][order][i[known]]
    points = keep.changes({k: old[k] for k in ('places', 'keys', 'colours', 'lamps')}, here)
    todo = ~known | keep.around(points, middles)
    print(f'{len(points)} places have changed: {todo.mean() * 100:.0f}% of the light is computed again')
done, luck = np.zeros(n, bool), np.random.default_rng(1)
while todo.any():
    probes = ~todo & ~done & (luck.random(n) < keep.SHARE)
    now = slow(todo | probes)
    before, light[todo | probes] = light[probes], now
    done |= todo | probes
    points = keep.doubts(middles[probes], before[:, :3] + before[:, 3:], light[probes, :3] + light[probes, 3:]) if probes.any() else []
    todo = keep.around(points, middles) & ~done if len(points) else np.zeros(n, bool)
    if probes.any():
        print(f'{len(points)} places far from there have another light too' + (f': {todo.mean() * 100:.0f}% more' if len(points) else ''))


def spread(values):
    a = np.zeros((W * R, 3), np.float32)
    a[pixels] = values
    return a.reshape(R, W, 3)


lamps, rest = spread(light[:, :3]), spread(light[:, 3:])
few = max(64, plan['samples'] // 8)
choose(np.ones(n, bool))
shine(True, 0, False)
sunny = bake(few, direct=True)
# how much of the sky is seen from there: 1 above the horizon, 0 below
shine(False, 1, False)
half, links = sc.horizon(), render.world.node_tree.links
links.new(half.outputs[0], render.world.node_tree.nodes['Background'].inputs[0])
open_ = bake(max(32, few // 4), direct=True)
lit = np.zeros(W * R, bool)
lit[pixels] = True
lit = lit.reshape(R, W)
# not the points in the air: their neighbours look elsewhere
import finish
for a in (lamps, rest):
    finish.spread(plan, lit, a[:H])
guide, luck = np.zeros((H, W, 3), np.float32), np.random.default_rng(1)
for x, y, w, h, e, _ in plan['faces']:
    guide[y - e:y + h + e, x - e:x + w + e] = luck.random(3)
for a in (lamps, rest):
    a[:H] = denoise(a[:H], guide)
np.savez(os.path.join(folder, 'baked.npz'), lamps=lamps, sunny=sunny, rest=rest, open=open_[H:, :, 0])

finish.finish(folder)
try:  # 330 MB for the next time: without the room for it, what has just been computed is no less good
    os.makedirs(os.path.dirname(last), exist_ok=True)
    np.savez(last + '.new.npz', ways=ways, names=names, light=light, **here)
    os.replace(last + '.new.npz', last)
except OSError as e:
    print(f'the light is not kept for the next time: {e}')
    if os.path.exists(last + '.new.npz'):
        os.remove(last + '.new.npz')
