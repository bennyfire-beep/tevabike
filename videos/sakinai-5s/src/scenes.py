"""usage: scenes.py SHOT START END STEP SCALE% SAMPLES   -> $WORK/shotN/####.png"""
import bpy, sys, os, random, numpy as np
from math import sin, cos, pi, radians, exp
from mathutils import Vector, noise as mn
import rig as RG
from rig import mat, obj, N, key, empty, loft, MAG, W, FPS
SHOT, A, Bf, STEP, SCALE, SPP = int(sys.argv[1]), *map(int, sys.argv[2:7])
LEN = {1: 28, 2: 46, 3: 46, 4: 42}[SHOT]                                      # incl. 4 overlap frames for the slash cuts
SPEED = {1: 7.5, 2: 16., 3: 15., 4: 2.6}[SHOT]; CAD = {1: 7., 2: 11.5, 3: 11., 4: 9.}[SHOT]
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; rnd = random.Random(7)
R = RG.build(); X = lambda f: SPEED*f/FPS; ease = lambda t: t*t*(3-2*t); lerp = lambda a, b, t: a+(b-a)*t
X0 = {1: -7.0, 2: 0, 3: 0, 4: 0}[SHOT]; FR = range(-2, LEN+3)
for f in FR: RG.pose(R, f, X0+X(f), {1: .4, 2: .9, 3: .2, 4: 1.2}[SHOT]+CAD*f/FPS, .05 if SHOT < 4 else .02)

world = bpy.data.worlds.new('w'); s.world = world; world.use_nodes = True; wt = world.node_tree; bg = wt.nodes['Background']
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); s.collection.objects.link(co); s.camera = co; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.clip_end = 5000
def look(f, p, t, lens, roll=0, focus=None):
    co.location = p; q = (Vector(t)-Vector(p)).to_track_quat('-Z', 'Y')
    q = q @ Vector((0, 0, 1)).rotation_difference(Vector((0, 0, 1))); e = q.to_matrix().to_4x4() @ RG.Matrix.Rotation(roll, 4, 'Z')
    co.rotation_mode = 'QUATERNION'; nq = e.to_quaternion()
    if co.rotation_quaternion.dot(nq) < 0: nq = -nq
    co.rotation_quaternion = nq; cam.lens = lens
    co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_quaternion', frame=f); cam.keyframe_insert('lens', frame=f)
    if focus is not None: cam.dof.focus_distance = focus; cam.dof.keyframe_insert('focus_distance', frame=f)
def light(kind, e, col, loc=(0, 0, 0), to=None, size=1., parent=None):
    l = bpy.data.lights.new('l', kind); l.energy = e; l.color = col; o = bpy.data.objects.new('l', l); s.collection.objects.link(o); o.location = loc; o.parent = parent
    if to: o.rotation_euler = (Vector(to)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if kind == 'AREA': l.size = size
    elif kind == 'SUN': l.angle = size
    return o
def plane(x0, x1, y0, y1, z, m, parent=None): return obj('p', [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], m, parent)
glow = lambda p, c=(1, .06, .42, 1): mat('glow', (0, 0, 0, 1), 1, emit=c, power=p)

def sparks(n, m, spread=1., front=False):
    if not os.environ.get('SLOW'): m.cycles.emission_sampling = 'NONE'
    me = None
    for i in range(n):
        fb = rnd.uniform(-10, LEN); life = rnd.uniform(5, 14); xb = X0+X(fb)+(.585 if front and i % 2 else -.405)
        v = Vector((SPEED*rnd.uniform(.05, .75), rnd.gauss(0, 1.3)*spread, rnd.uniform(.6, 3.6)*spread)); r = rnd.uniform(.0018, .0052)
        if me is None:
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1); o = bpy.context.object; me = o.data; me.materials.append(m)
        else: o = bpy.data.objects.new('sp', me); s.collection.objects.link(o)
        for f in range(int(fb)-1, int(fb+life)+2):
            t = max(0, (f-fb)/FPS); z = .012+v.z*t-4.9*t*t
            if z < .008: z = abs(z)*.35+.008
            k = 0 if f < fb or f > fb+life else 1-(f-fb)/life*.7
            key(o, f, (xb+v.x*t, v.y*t, z), scale=r*k)

def road_world():
    a = mat('asphalt', rough=.6); n = N(a); c = n.obj(); g = n.noise(c, 190, 3, .7); big = n.noise(c, .55, 3, .5)
    wet = n.ramp(big, (.44, (0, 0, 0)), (.60, (1, 1, 1)))
    n.plug(n.mix(wet, n.mix(g, (.018, .018, .021, 1), (.085, .083, .085, 1)), (.012, .012, .015, 1)), n.b.inputs['Base Color'])
    n.plug(n.m('SUBTRACT', .62, n.m('MULTIPLY', wet, .54)), n.b.inputs['Roughness'])
    n.bump(n.m('MULTIPLY', g, n.m('SUBTRACT', 1, n.m('MULTIPLY', wet, .93))), .8, .006); plane(-160, 420, -3.6, 3.6, 0, a)
    p = mat('paint', (.75, .74, .70, 1), .5); n = N(p); n.bump(n.noise(n.obj(), 160, 3), .5, .004)
    for y in (3.15, -3.15): plane(-160, 420, y-.07, y+.07, .003, p)
    for x in range(-60, 130, 6): plane(x, x+2.6, 1.08, 1.20, .003, p)
    # hills: ridged noise, flattened at the road
    xs, ys = np.linspace(-260, 560, 330), np.r_[np.linspace(3.55, 30, 50), np.geomspace(31, 520, 90)]
    grass = mat('hill', rough=.95); n = N(grass); c = n.obj()
    n.plug(n.ramp(n.noise(c, .35, 8, .7), (.35, (.030, .040, .018)), (.52, (.10, .080, .030)), (.68, (.21, .145, .060))), n.b.inputs['Base Color']); n.bump(n.noise(c, 5, 6, .7), 1, .15)
    for sd in (1, -1):
        v = []
        for x in xs:
            for y in ys:
                d = y-3.55; h = mn.fractal(Vector((x*.012, sd*y*.012, 3.3)), 1, 2, 6); fine = mn.fractal(Vector((x*.32, sd*y*.32, 1)), 1, 2, 4)
                v.append((x, sd*y, -.05+min(d, 14)/14*.32*fine*1.2 + max(0, d-10)*.055*(1+1.1*h)*(1 if sd > 0 else .5)*min(1, 150/(d+1))**.55))
        k = len(ys); fa = [(i*k+j, (i+1)*k+j, (i+1)*k+j+1, i*k+j+1) for i in range(len(xs)-1) for j in range(k-1)]
        obj('hill', np.array(v), fa if sd > 0 else [q[::-1] for q in fa], grass)
    blade = mat('blade', (.17, .115, .040, 1), .8, Transmission_Weight=0.); v, fa = [], []                # roadside grass
    for i in range(26000):
        x = rnd.uniform(-22, 60); sd = rnd.choice((1, 1, -1)); y = sd*(3.7+rnd.expovariate(.55)); h = rnd.uniform(.10, .42); an = rnd.uniform(0, pi); w = .007; lx, ly = rnd.gauss(0, .12), rnd.gauss(0, .12); b = len(v)
        v += [(x-w*cos(an), y-w*sin(an), -.05), (x+w*cos(an), y+w*sin(an), -.05), (x+lx, y+ly, h)]; fa.append((b, b+1, b+2))
    obj('grass', np.array(v), fa, blade, smooth=False)
    post, red = mat('post', (.8, .8, .8, 1), .5), mat('red', MAG, .4)
    for x in range(-60, 130, 5):
        loft('post', [(x, 3.55, -.1), (x, 3.55, .82)], .045, post, None, 12); loft('band', [(x, 3.55, .60), (x, 3.55, .74)], .047, red, None, 12)

def sky(elev, rot, strength, sun=.35):
    t = wt.nodes.new('ShaderNodeTexSky'); t.sky_type = 'MULTIPLE_SCATTERING'; t.sun_elevation = radians(elev); t.sun_rotation = radians(rot); t.sun_intensity = sun; t.sun_size = radians(1.6)
    t.air_density = 1.4; t.aerosol_density = 2.2; wt.links.new(t.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength

def stars(strength=1., tint=True):
    nt = wt.nodes; tc = nt.new('ShaderNodeTexCoord'); L = wt.links.new; out = None
    def M(op, a, b): n = nt.new('ShaderNodeMath'); n.operation = op; [L(x, n.inputs[i]) if hasattr(x, 'node') else setattr(n.inputs[i], 'default_value', x) for i, x in enumerate((a, b))]; return n.outputs[0]
    for sc, th, pw in ((95, .045, 9), (260, .075, 2.2)):
        v = nt.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = sc; L(tc.outputs['Generated'], v.inputs['Vector']); w = nt.new('ShaderNodeSeparateColor'); L(v.outputs['Color'], w.inputs[0])
        k = M('MULTIPLY', M('MULTIPLY', M('LESS_THAN', v.outputs['Distance'], th), M('POWER', w.outputs[0], 5.)), pw); out = k if out is None else M('ADD', out, k)
    nz = nt.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.2; nz.inputs['Detail'].default_value = 9; nz.inputs['Roughness'].default_value = .62; nz.inputs['Distortion'].default_value = .6; L(tc.outputs['Generated'], nz.inputs['Vector'])
    r = nt.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .46; e[0].color = (.0008, .001, .004, 1); e[1].position = .80; e[1].color = (.20, .018, .13, 1); m = e.new(.60); m.color = (.012, .008, .045, 1); L(nz.outputs[0], r.inputs[0])
    add = nt.new('ShaderNodeMix'); add.data_type = 'RGBA'; add.blend_type = 'ADD'; add.inputs[0].default_value = 1; L(r.outputs[0], add.inputs[6]); L(out, add.inputs[7]); L(add.outputs[2], bg.inputs[0]); bg.inputs[1].default_value = strength

if SHOT == 1:      # the blade: head-on macro, tyre slices towards and past the lens
    road_world(); sky(3.2, -90-3, .13); cam.dof.use_dof = True; cam.dof.aperture_fstop = 1.1
    plane(-90, -.40, -.007, .007, .005, glow(38), R['root']); light('AREA', 26, (1, .12, .5), (-1.0, 0, .05), (-1.0, 0, 1), .3, R['root'])
    sparks(170, glow(130, (1, .28, .36, 1)), 1.0, True)
    light('AREA', 60, (.55, .7, 1), (2.6, -1.6, 1.6), (0, 0, .7), 1.5, R['root'])
    for f in FR:
        t = min(1, max(0, f/24)); x = X0+X(f); cx = .25+.30*ease(t)
        cy = -.07-.12*t; look(f, (cx, cy, .10+.05*t), (cx-3, cy*.2+.01, .62+.75*t), 27-7*t, -.12+.26*t, max(.35, cx-(x+.90)))
if SHOT == 2:      # hero: sweeping tracking arc, sunset behind
    road_world(); sky(4.6, 12, .115); cam.dof.use_dof = True; cam.dof.aperture_fstop = 1.6
    plane(-90, -.40, -.009, .009, .005, glow(34), R['root']); sparks(150, glow(110, (1, .28, .36, 1)), .75)
    light('AREA', 260, (1, .80, .68), (2.2, -4.2, 2.4), (0, 0, .8), 2.6, R['root']); light('AREA', 14, (1, .1, .5), (-.9, 0, .06), (-.9, 0, 1), .4, R['root'])
    tm = glow(2.6, (1, .97, .98, 1)); ti = RG.text('יאניכס', 'hebrew-900', 2.3, tm, co, RG.Matrix.Identity(4), .02)    # visual-order Hebrew
    for f in FR: k = 1-(1-min(1, max(0, (f-7)/11)))**4; key(ti, f, (0, 2.75-2.9*(1-k), -10.5 if k > 0 else 60), scale=(1, max(.001, k), 1))
    for f in FR:
        t = min(1, max(0, f/44)); an = lerp(-26, -96, ease(t)); r = lerp(2.75, 3.75, ease(t)); x = X(f); z = lerp(.34, .62, t)
        p = (x+.05+r*cos(radians(an)), r*sin(radians(an)), z+.006*sin(f*2.1)); tg = (x+.09, 0, lerp(.92, .86, t)); look(f, p, tg, lerp(33, 40, t), lerp(-.09, .03, t), (Vector(p)-Vector((x+.2, -.1, .8))).length)
if SHOT == 3:      # road tears off the planet
    stars(1.); er = 420.
    E = mat('earth', rough=.5); n = N(E); c = n.obj(); land = n.ramp(n.noise(c, .0105, 12, .58), (.50, (.004, .018, .055)), (.515, (.045, .055, .020)), (.60, (.13, .090, .042)), (.70, (.20, .15, .09)))
    cl = n.ramp(n.noise(c, .021, 14, .64), (.50, (0, 0, 0)), (.70, (1, 1, 1))); n.plug(n.mix(cl, land, (.85, .87, .92, 1)), n.b.inputs['Base Color'])
    n.plug(n.mix(cl, n.ramp(n.noise(c, .0105, 12, .58), (.50, (.18, .18, .18)), (.515, (.8, .8, .8))), (.9, .9, .9, 1)), n.b.inputs['Roughness'])
    fol = empty('follow'); [key(fol, f, (X(f), 0, 0)) for f in FR]; pc = Vector((-10, 235, -er-28))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=128, radius=er); e = bpy.context.object; bpy.ops.object.shade_smooth(); e.data.materials.append(E); e.parent = fol; e.location = pc; key(e, FR[0], rot=(1.1, .4, 0)); key(e, FR[-1], rot=(1.1, .46, .02))
    am = bpy.data.materials.new('atmo'); am.use_nodes = True; n = N(am); n.t.nodes.remove(n.b); lw = n.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5
    em = n.new('ShaderNodeEmission'); em.inputs[0].default_value = (.10, .34, 1, 1); f_ = n.m('SUBTRACT', 1, lw.outputs['Facing']); n.plug(n.m('MULTIPLY', n.m('POWER', f_, 2.2), 26.), em.inputs[1])
    tr = n.new('ShaderNodeBsdfTransparent'); ad = n.new('ShaderNodeAddShader'); n.t.links.new(em.outputs[0], ad.inputs[0]); n.t.links.new(tr.outputs[0], ad.inputs[1])
    gm = n.new('ShaderNodeNewGeometry'); mx = n.new('ShaderNodeMixShader'); n.t.links.new(gm.outputs['Backfacing'], mx.inputs[0]); n.t.links.new(tr.outputs[0], mx.inputs[1]); n.t.links.new(ad.outputs[0], mx.inputs[2]); n.t.links.new(mx.outputs[0], n.t.nodes['Material Output'].inputs[0])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=128, radius=er*1.022); a = bpy.context.object; bpy.ops.object.shade_smooth(); a.data.materials.append(am); a.parent = fol; a.location = pc; a.visible_shadow = False
    # broken road slabs: bevelled chunks that fall away behind the blade
    asp = mat('slab', rough=.5); n = N(asp); c = n.obj(); g = n.noise(c, 120, 3, .7); n.plug(n.mix(g, (.016, .016, .02, 1), (.10, .098, .105, 1)), n.b.inputs['Base Color']); n.bump(g, .7, .006)
    edge, pnt = glow(16), mat('paint', (.8, .8, .8, 1), .5)
    for i in range(-22, 130):
        for sd in (-1, 1):
            x0 = i*.8; j = [rnd.uniform(-.05, .05) for _ in range(4)]; y0, y1 = (0.006, 1.05) if sd > 0 else (-1.05, -.006); q = [(-.38+j[0], y0), (.38+j[1], y0), (.38+j[2], y1), (-.38+j[3], y1)]; dp = rnd.uniform(.10, .24)
            v = [(a_, b_, 0) for a_, b_ in q]+[(a_*.86+rnd.uniform(-.04, .04), b_*.9+.03*sd, -dp) for a_, b_ in q]
            o = obj('slab', v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], asp, smooth=False)
            yy = sd*.98; plane(-.36, .36, yy-.018, yy+.018, .006, edge, o)
            fr = (x0+.65+rnd.uniform(0, .55))/SPEED*FPS; ax = [rnd.gauss(0, 1.6) for _ in range(3)]; dv = (rnd.uniform(0, 1.6), sd*rnd.uniform(.3, 1.9), rnd.uniform(-3.2, 1.2))
            key(o, FR[0], (x0, 0, 0), (0, 0, 0))
            for f in FR:
                t = (f-fr)/FPS
                if t > -.04: t = max(t, 0); key(o, f, (x0+dv[0]*t, dv[1]*t, dv[2]*t-1.2*t*t), [w*t*1.4 for w in ax])
    plane(-90, 200, -.008, .008, .004, glow(30)); sparks(120, glow(110, (1, .28, .36, 1)), .9)
    sp = bpy.data.meshes.new('dust'); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1); d0 = bpy.context.object; d0.scale = (.004,)*3; d0.data.materials.append(glow(14, (.8, .85, 1, 1)))
    for i in range(420):
        o = bpy.data.objects.new('d', d0.data); s.collection.objects.link(o); an, r = rnd.uniform(0, 2*pi), rnd.uniform(1.6, 7); o.location = (rnd.uniform(-12, 40), r*cos(an), .8+r*sin(an)); o.scale = (rnd.uniform(.003, .010),)*3
    light('SUN', 4.2, (1, .93, .86), (40, 60, 26), (0, 0, 0), .01); light('AREA', 170, (1, .72, .80), (3, -4, 2), (0, 0, .8), 2.5, R['root']); light('AREA', 260, (.35, .55, 1), (0, 1.5, -4), (0, 0, .8), 5, R['root'])
    cam.dof.use_dof = True; cam.dof.aperture_fstop = 2.8
    for f in FR:
        t = min(1, max(0, f/44)); e_ = ease(t); x = X(f); an = radians(lerp(-150, -52, e_)); r = lerp(3.5, 2.9, e_)+.5*sin(pi*t)
        p = (x+.1+r*cos(an), r*sin(an), lerp(2.9, .55, e_)); look(f, p, (x+lerp(.5, .08, t), 0, lerp(.55, .92, e_)), lerp(24, 33, t), lerp(.16, -.10, t), (Vector(p)-Vector((x+.2, 0, .9))).length)
if SHOT == 4:      # edge of the universe: rider on the blade, composited over the black hole
    s.render.film_transparent = True; bg.inputs[0].default_value = (.02, .012, .03, 1); bg.inputs[1].default_value = 1
    sparks(40, glow(90, (1, .35, .4, 1)), .45)
    light('AREA', 900, (1, .62, .42), (0, 5, 3.2), (0, 0, .9), 4, R['root']); light('AREA', 330, (1, .45, .62), (4, 1.6, 1.4), (0, 0, .9), 2, R['root']); light('AREA', 300, (1, .75, .55), (-3.4, 2.6, 2.2), (0, 0, .9), 2, R['root']); light('AREA', 170, (.8, .5, 1), (1, -5, 1.5), (0, 0, .8), 3.01, R['root'])
    for f in FR:                                                              # start on the rider, pull back until they are a speck
        e_ = 1-(1-min(1, max(0, f/41)))**2.2; hgt = lerp(2.75, 8.6, e_); xc = X(f)+lerp(.12, .10, e_)
        look(f, (xc, -14, 1.0), (xc, 0, 1.0), 36*14/hgt); cam.shift_y = lerp(-.02, .015, e_); cam.keyframe_insert('shift_y', frame=f)

s.render.engine = 'CYCLES'; cy = s.cycles; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .06; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
cy.denoising_prefilter = 'FAST'; cy.denoising_quality = 'BALANCED'; cy.max_bounces = 4; cy.diffuse_bounces = 1; cy.glossy_bounces = 3; cy.transparent_max_bounces = 8; cy.sample_clamp_indirect = 4; cy.caustics_reflective = cy.caustics_refractive = False
s.render.use_persistent_data = True; s.render.use_motion_blur = True; s.render.motion_blur_shutter = .55
s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 1080, 1920, SCALE; s.render.fps = FPS
s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
s.view_settings.exposure = {1: .2, 2: .1, 3: 0, 4: 0}[SHOT]
im = s.render.image_settings; im.file_format = 'PNG'; im.color_mode = 'RGBA' if SHOT == 4 else 'RGB'; im.color_depth = '16'; im.compression = 15
out = f"{W}/{'shot' if SCALE >= 80 else 'prev'}{SHOT}"; os.makedirs(out, exist_ok=True)
for f in range(A, min(Bf, LEN), STEP):
    p = f'{out}/{f:04d}.png'
    if SCALE >= 80 and os.path.exists(p): continue
    import time; t0 = time.time(); s.frame_set(f); s.render.filepath = p; bpy.ops.render.render(write_still=True); print('TIME', f, round(time.time()-t0, 1), flush=True)
