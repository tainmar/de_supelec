# See bake.mjs. Every sample of light is a tiny square of its own, that nothing else sees, baked on one pixel.
import json, os, sys, time
sys.path.insert(0, sys.argv[sys.argv.index('--') + 1])
import bpy
import numpy as np
import scene as sc

folder = sys.argv[sys.argv.index('--') + 2]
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
me = bpy.data.meshes.new('samples')
me.vertices.add(n * 4)
me.vertices.foreach_set('co', (corners * sc.UNIT).ravel())
me.loops.add(n * 4)
me.loops.foreach_set('vertex_index', np.arange(n * 4, dtype=np.int32))
me.polygons.add(n)
me.polygons.foreach_set('loop_start', np.arange(0, n * 4, 4, dtype=np.int32))
x, y = pixels % W, pixels // W
# a little wider on the left: the middle of the pixel must not fall between the two triangles of the square
uv = np.stack([np.stack([x + a, y + b], 1) for a, b in ((-0.2, 0), (1, 0), (1, 1), (-0.2, 1))], 1).reshape(-1, 2) / np.array([W, R])
me.uv_layers.new(name='uv').data.foreach_set('uv', uv.astype(np.float32).ravel())
me.update()
ob = bpy.data.objects.new('samples', me)
render.collection.objects.link(ob)
for ray in ('diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'):
    setattr(ob, f'visible_{ray}', False)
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


near = max(64, plan['samples'] // 8)
sun.hide_render = True
# a ray picks one lamp out of hundreds: with too few, walls look stained, and what is narrow cannot be cleaned afterwards
lamps = bake(plan['samples'] * 2, direct=True)
sun.hide_render = False
world = render.world.node_tree.nodes['Background'].inputs[1]
glow = world.default_value
lights = [o for o in render.collection.objects if o.type == 'LIGHT' and o is not sun]
for o in lights:
    o.hide_render = True
world.default_value = 0
sunny = bake(near, direct=True)
# how much of the sky is seen from there: 1 above the horizon, 0 below
sun.hide_render = True
world.default_value = 1
half, links = sc.horizon(), render.world.node_tree.links
usual = render.world.node_tree.nodes['Background'].inputs[0].links[0].from_socket
links.new(half.outputs[0], render.world.node_tree.nodes['Background'].inputs[0])
open_ = bake(max(32, near // 4), direct=True)
links.new(usual, render.world.node_tree.nodes['Background'].inputs[0])
sun.hide_render = False
for o in lights:
    o.hide_render = False
world.default_value = glow
rest = bake(plan['samples'], indirect=True)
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
np.savez(os.path.join(folder, 'baked.npz'), lamps=lamps, sunny=sunny, rest=rest, open=open_[H:, :, 0], lit=lit)

finish.finish(folder)
