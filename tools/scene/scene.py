# The scene that export.mjs wrote, rebuilt in Blender: same triangles, same pictures, same lamps, with real light.
# Lengths: a game unit is an inch. Energies: those of tools/map/light.mjs times K. What a white surface sends back is then
# what client/render/surface.js multiplies its colour by.
import bpy, json, math, os
import numpy as np

UNIT = 0.0254
K = 85.0
LAMPS, WHITE = 0.33, 0.96  # what looks right next to that sun: the map was lit for another way of drawing
UNEVEN = 0.17  # tubes age: no two lamps give quite the same light
BOUNCES = 6


def load(folder):
    scene = json.load(open(os.path.join(folder, 'scene.json')))
    data = np.memmap(os.path.join(folder, 'scene.bin'), dtype=np.uint8, mode='r')
    at = 0

    def take(n, kind):
        nonlocal at
        out = np.frombuffer(data, dtype=kind, count=n, offset=at)
        at += n * 4
        return out

    for m in scene['meshes']:
        for k in ('position', 'uv', 'light', 'normal', 'index'):
            n = m[k]
            m[k] = take(n, np.uint32 if k == 'index' else np.float32) if n else None
        p = m['position'].reshape(-1, 3)
        m['position'] = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)  # axes of the map
        if m['normal'] is not None:
            q = m['normal'].reshape(-1, 3)
            m['normal'] = np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1)
        m['index'] = m['index'].reshape(-1, 3)
        for k in ('uv', 'light'):
            if m[k] is not None:
                m[k] = m[k].reshape(-1, 2)
    scene['folder'] = folder
    return scene


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def gpu():
    prefs = bpy.context.preferences.addons['cycles'].preferences
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            cards = [d for d in prefs.devices if d.type == kind]
            for d in prefs.devices:
                d.use = d.type == kind
            if cards:
                s.cycles.device = 'GPU'
                print('drawing with', kind, cards[0].name)
                break
        except TypeError:
            pass
    else:
        print('no graphics card: drawing with the processor')
    s.cycles.max_bounces = s.cycles.diffuse_bounces = BOUNCES
    s.cycles.transparent_max_bounces = 24
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.cycles.sample_clamp_indirect = 3
    return s


def material(scene, m, seen, glow):
    key = json.dumps([m['map'], m['tint'], m['scale'], m['cut'], m['glass'], m['shines'], m['metal'], m['leaves'], m.get('bounce', 1)])
    if key in seen:
        return seen[key]
    mat = seen[key] = bpy.data.materials.new(f'm{len(seen)}')
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    if m['glass']:
        links.new(nodes.new('ShaderNodeBsdfTransparent').outputs[0], out.inputs[0])
        return mat
    colour = None
    if m['map'] is not None:
        tex = nodes.new('ShaderNodeTexImage')
        path = os.path.join(scene['folder'], 'tex', f"{m['map']}.png")
        tex.image = bpy.data.images.load(path, check_existing=True)
        tex.image.colorspace_settings.name = 'sRGB'
        mix = nodes.new('ShaderNodeMix')
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1
        links.new(tex.outputs['Color'], mix.inputs[6])
        mix.inputs[7].default_value = (*[min(1.0, c) for c in m['tint'][:3]], 1)
        colour = mix.outputs[2]
        if m.get('bounce', 1) < 1:
            dull = nodes.new('ShaderNodeHueSaturation')
            dull.inputs['Saturation'].default_value = m['bounce']
            links.new(colour, dull.inputs['Color'])
            colour = dull.outputs['Color']
    if m['shines']:
        shader = nodes.new('ShaderNodeEmission')
        shader.inputs['Strength'].default_value = glow
        out_socket = shader.outputs[0]
        if colour:
            links.new(colour, shader.inputs['Color'])
        else:
            shader.inputs['Color'].default_value = (*m['tint'][:3], 1)
    else:
        shader = nodes.new('ShaderNodeBsdfDiffuse')
        out_socket = shader.outputs[0]
        if colour:
            links.new(colour, shader.inputs['Color'])
        else:
            shader.inputs['Color'].default_value = (*m['tint'][:3], 1)
    if m['leaves']:  # a third of the light goes through
        through, both = nodes.new('ShaderNodeBsdfTranslucent'), nodes.new('ShaderNodeMixShader')
        links.new(colour, through.inputs['Color'])
        both.inputs[0].default_value = 0.35
        links.new(out_socket, both.inputs[1])
        links.new(through.outputs[0], both.inputs[2])
        out_socket = both.outputs[0]
    if m['cut'] and m['map'] is not None:
        test, clear, choose = nodes.new('ShaderNodeMath'), nodes.new('ShaderNodeBsdfTransparent'), nodes.new('ShaderNodeMixShader')
        test.operation = 'GREATER_THAN'
        test.inputs[1].default_value = m['cut']
        links.new(tex.outputs['Alpha'], test.inputs[0])
        links.new(test.outputs[0], choose.inputs[0])
        links.new(clear.outputs[0], choose.inputs[1])
        links.new(out_socket, choose.inputs[2])
        out_socket = choose.outputs[0]
    links.new(out_socket, out.inputs[0])
    return mat


def mesh(name, position, index, uvs):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(position))
    me.vertices.foreach_set('co', (position * UNIT).astype(np.float32).ravel())
    me.loops.add(index.size)
    me.loops.foreach_set('vertex_index', index.astype(np.int32).ravel())
    me.polygons.add(len(index))
    me.polygons.foreach_set('loop_start', np.arange(0, index.size, 3, dtype=np.int32))
    for title, uv in uvs.items():
        layer = me.uv_layers.new(name=title)
        layer.data.foreach_set('uv', uv[index.ravel()].astype(np.float32).ravel())
    me.update()
    return me


def add(scene, glow=1.0):
    seen, made = {}, []
    for i, m in enumerate(scene['meshes']):
        uv = m['uv'] if m['uv'] is not None else np.zeros((m['verts'], 2), np.float32)
        me = mesh(f"{m['what']}{i}", m['position'], m['index'], {'uv': uv * np.array(m['scale'][:2], np.float32)})
        me.materials.append(material(scene, m, seen, glow))
        ob = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(ob)
        made.append((m, ob))
    return made


def number(text):
    return [float(x) for x in text.split()]


def evening(sun, w=512, h=256):
    """The sky of style a: clearSky() of client/render/style.js. The ground out of the scene is dim."""
    u, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    a, e = (0.5 - u) * 2 * math.pi, (v - 0.5) * math.pi
    d = np.stack([np.cos(a) * np.cos(e), np.sin(a) * np.cos(e), np.sin(e)], -1)
    mix = lambda a, b, k: np.asarray(a) * (1 - k[..., None]) + np.asarray(b) * k[..., None]
    step = lambda lo, hi, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
    up, s = np.maximum(d[..., 2], 0), np.maximum(d @ sun, 0)
    toward = 0.5 + 0.5 * (d[..., :2] @ (sun[:2] / np.linalg.norm(sun[:2]))) / np.maximum(np.linalg.norm(d[..., :2], axis=-1), 1e-4)
    low, middle = mix((0.62, 0.56, 0.66), (1.75, 0.98, 0.42), toward ** 2), mix((0.3, 0.44, 0.72), (0.78, 0.74, 0.7), toward ** 2)
    c = mix(mix(low, middle, step(0, 0.24, up)), (0.1, 0.22, 0.52), step(0.1, 0.85, up))
    c = c + np.array((1.7, 0.85, 0.3)) * (0.3 * s ** 7 + 0.9 * s ** 70)[..., None]
    c = c + (c.mean(-1, keepdims=True) - c) * 0.55  # less blue than it looks: red ground in the shade would turn purple
    return np.where((d[..., 2] < 0)[..., None], (0.12, 0.11, 0.09), c)


def horizon():
    """A sky of 1 above the horizon and 0 below, for the background of the world."""
    picture = bpy.context.scene.world.node_tree.nodes.new('ShaderNodeTexEnvironment')
    half = picture.image = bpy.data.images.new('horizon', 8, 256, alpha=False, float_buffer=True)
    half.colorspace_settings.name = 'Non-Color'
    half.pixels.foreach_set(np.repeat(np.arange(256) >= 128, 8 * 4).astype(np.float32))
    return picture


def light(scene, sun=True, soft=8):
    world = bpy.data.worlds.new('sky')
    bpy.context.scene.world = world
    world.use_nodes = True
    x, y, z = scene['sun']
    to = np.array([x, -z, y])
    sky = bpy.data.images.new('sky', 512, 256, alpha=False, float_buffer=True)
    sky.colorspace_settings.name = 'Non-Color'
    sky.pixels.foreach_set(np.concatenate([evening(to), np.ones((256, 512, 1))], 2).astype(np.float32).ravel())
    nodes = world.node_tree.nodes
    picture = nodes.new('ShaderNodeTexEnvironment')
    picture.image = sky
    world.node_tree.links.new(picture.outputs[0], nodes['Background'].inputs[0])
    nodes['Background'].inputs[1].default_value = 1.5  # the eye opens in the shade
    from mathutils import Vector
    d = bpy.data.lights.new('sun', 'SUN')
    most = max(scene['sunlight'])
    d.color, d.energy, d.angle = [c / most for c in scene['sunlight']], most * math.pi, math.radians(0.7)
    ob = bpy.data.objects.new('sun', d)
    ob.rotation_euler = Vector(to).to_track_quat('Z', 'Y').to_euler()
    if sun:
        bpy.context.scene.collection.objects.link(ob)
    for e in scene['lights']:
        if e['classname'] == 'light_environment':
            continue
        c = number(e.get('_light') or e.get('light') or '255 255 255 200')
        r, g, b, i = c if len(c) == 4 else [255, 255, 255, c[0]] if len(c) == 1 else [*c, 200]
        at = number(e['origin'])
        d = bpy.data.lights.new('lamp', 'POINT')
        # a white surface facing it at d units sends back K i / d²: P / 4π² per square metre for a lamp of P watts
        age = [2 * ((math.sin(at[0] * p + at[1] * q) * 43758.5453) % 1) - 1 for p, q in ((12.9898, 78.233), (39.346, 11.135))]
        d.color = [(v + (255 - v) * WHITE) / 255 * (1 + age[1] * k) for v, k in ((r, 0.035), (g, 0.0), (b, -0.05))]
        d.energy = i * K * LAMPS * UNIT * UNIT * 4 * math.pi ** 2 * (1 + age[0] * UNEVEN)
        d.shadow_soft_size = soft * UNIT
        ob = bpy.data.objects.new('lamp', d)
        ob.location = [v * UNIT for v in at]
        bpy.context.scene.collection.objects.link(ob)
