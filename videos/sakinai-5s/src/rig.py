"""Bike + rider: geometry, materials and per-frame pedalling."""
import bpy, os, numpy as np
from math import sin, cos, pi, radians, atan2, acos, hypot
from mathutils import Matrix, Vector, Euler
import body as B
W = os.environ['WORK']; FPS = 30; R = .340
MAG = (.66, .025, .26, 1)

# ---------- materials
def mat(name, col=(.8, .8, .8, 1), rough=.4, metal=0, coat=0, emit=None, power=0, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = col; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .05
    if emit: b.inputs['Emission Color'].default_value = emit; b.inputs['Emission Strength'].default_value = power
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m
class N:
    """Tiny node-expression helper."""
    def __init__(s, m): s.t = m.node_tree; s.b = s.t.nodes.get('Principled BSDF')
    def new(s, ty, **p):
        n = s.t.nodes.new(ty)
        for k, v in p.items(): setattr(n, k, v)
        return n
    def plug(s, a, sock):
        if hasattr(a, 'links') or isinstance(a, bpy.types.NodeSocket): s.t.links.new(a, sock)
        else: sock.default_value = a
    def m(s, op, a, b=0., c=0.):
        n = s.new('ShaderNodeMath', operation=op)
        for i, x in enumerate((a, b, c)): s.plug(x, n.inputs[i])
        return n.outputs[0]
    def mix(s, f, a, b):
        n = s.new('ShaderNodeMix', data_type='RGBA'); s.plug(f, n.inputs[0]); s.plug(a, n.inputs[6]); s.plug(b, n.inputs[7]); return n.outputs[2]
    def attr(s, name): return s.new('ShaderNodeAttribute', attribute_name=name).outputs['Fac']
    def obj(s): return s.new('ShaderNodeTexCoord').outputs['Object']
    def xyz(s, v): n = s.new('ShaderNodeSeparateXYZ'); s.plug(v, n.inputs[0]); return n.outputs
    def noise(s, v, scale, detail=4, rough=.55):
        n = s.new('ShaderNodeTexNoise'); s.plug(v, n.inputs['Vector']); n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; return n.outputs[0]
    def ramp(s, f, *stops):
        n = s.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for x, (p, c) in zip(e, stops): x.position = p; x.color = c if len(c) == 4 else (*c, 1)
        s.plug(f, n.inputs[0]); return n.outputs[0]
    def bump(s, h, strength, dist=.01):
        n = s.new('ShaderNodeBump'); n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = dist
        s.plug(h, n.inputs['Height']); s.plug(n.outputs[0], s.b.inputs['Normal'])

# ---------- mesh helpers
def obj(name, v, f, m=None, parent=None, smooth=True, attrs=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, x)) for x in v] if not isinstance(v, np.ndarray) else v.tolist(), [], f if not isinstance(f, np.ndarray) else f.tolist())
    if smooth: me.polygons.foreach_set('use_smooth', [True]*len(me.polygons))
    for k, a in (attrs or {}).items(): me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(a, np.float32))
    me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if m: me.materials.append(m)
    o.parent = parent; return o
def empty(name, parent=None, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(o); o.parent = parent; o.location = loc; return o
def loft(name, pts, rad, m, parent, seg=20, flat=1., up=(0, 1, 0), closed=False):
    """Sweep an ellipse along pts. rad = in-plane radius (scalar/list); flat = thickness ratio along `up`."""
    P = np.array(pts, float); n = len(P); rad = np.broadcast_to(np.array(rad, float), (n,)); up = np.array(up, float)
    T = (np.roll(P, -1, 0)-np.roll(P, 1, 0)) if closed else np.gradient(P, axis=0)
    a = np.linspace(0, 2*pi, seg, endpoint=False); v = []
    for p, t, r in zip(P, T, rad):
        t = t/np.linalg.norm(t); u = up-(up@t)*t; u /= np.linalg.norm(u); w = np.cross(t, u)
        v += [p + r*(cos(x)*w + flat*sin(x)*u) for x in a]
    f = [(i*seg+j, i*seg+(j+1) % seg, ((i+1) % n)*seg+(j+1) % seg, ((i+1) % n)*seg+j) for i in range(n if closed else n-1) for j in range(seg)]
    if not closed: f += [tuple(range(seg))[::-1], tuple((n-1)*seg+j for j in range(seg))]
    return obj(name, np.array(v), f, m, parent)
def revolve(name, prof, m, parent, seg=128, closed=True):
    """Revolve (r, y) profile round the Y axis."""
    a = np.linspace(0, 2*pi, seg, endpoint=False); k = len(prof)
    v = [(r*cos(x), y, r*sin(x)) for x in a for r, y in prof]
    f = [(i*k+j, i*k+(j+1) % k, ((i+1) % seg)*k+(j+1) % k, ((i+1) % seg)*k+j) for i in range(seg) for j in range(k if closed else k-1)]
    return obj(name, np.array(v), f, m, parent)
def smooth(pts, n=40):
    from scipy.interpolate import splprep, splev
    t, _ = splprep(np.array(pts, float).T, s=0, k=min(3, len(pts)-1)); return np.array(splev(np.linspace(0, 1, n), t)).T
def text(s, font, size, m, parent, mw, extrude=.0004):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = bpy.data.fonts.load(f'{W}/{font}.ttf', check_existing=True)
    c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = extrude; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o)
    c.materials.append(m); o.parent = parent; o.matrix_local = mw; return o

def key(o, f, loc=None, rot=None, scale=None):
    if loc is not None: o.location = loc; o.keyframe_insert('location', frame=f)
    if rot is not None: o.rotation_euler = rot; o.keyframe_insert('rotation_euler', frame=f)
    if scale is not None: o.scale = scale if hasattr(scale, '__len__') else (scale,)*3; o.keyframe_insert('scale', frame=f)

# ---------- bike
def wheel(parent, M, rear):
    w = empty('wheel', parent, (-.405 if rear else .585, 0, R))
    a = np.linspace(-.75*pi, .75*pi, 14)                                       # 25 mm tyre: thin as a blade
    revolve('tyre', [(R-.0125+.0125*cos(x), .0125*sin(x)) for x in a], M['tyre'], w, 160)
    d = .075 if rear else .062; r0 = R-.019
    prof = [(r0, .0105), (r0-.010, .0125), (r0-d*.5, .0128), (r0-d*.85, .008), (r0-d, 0)]
    revolve('rim', prof+[(r, -y) for r, y in prof[-2::-1]], M['rim'], w, 160)
    revolve('stripe', [(r0-.012, .0129), (r0-.017, .0131)], M['mag'], w, 160, False); revolve('stripe', [(r0-.012, -.0129), (r0-.017, -.0131)], M['mag'], w, 160, False)
    for y0 in ((.0126, 1), (-.0126, -1)):
        for k in range(3):
            an = k*2*pi/3; rr = r0-d*.5; y, s = y0
            # text on rim: face +-Y, reading round the circumference
            m = Matrix.Rotation(-an, 4, 'Y') @ Matrix.Translation((0, y+.0006*s, rr)) @ Matrix.Rotation(pi if s > 0 else 0, 4, 'Z') @ Matrix.Rotation(pi/2, 4, 'X')
            text('TEVA BIKE', 'latin-900', .034, M['white'], w, m)
    n = 24 if rear else 20
    for i in range(n):
        an = 2*pi*i/n; s = 1 if i % 2 else -1; h = an + (.55 if (i//2) % 2 else -.55)
        loft('spoke', [(.022*cos(h), s*.026, .022*sin(h)), ((r0-d+.004)*cos(an), 0, (r0-d+.004)*sin(an))], .0016, M['steel'], w, 6, .5)
    hub = [(.010, .048), (.024, .034), (.024, .028), (.012, .022), (.012, -.022), (.024, -.028), (.024, -.034), (.010, -.048)]
    revolve('hub', hub, M['black'], w, 40)
    revolve('disc', [(.070, .042), (.070, .0436), (.056, .0436), (.056, .042)], M['steel'], w, 64)
    for i in range(5): loft('arm', [(.012*cos(i*1.257), .0428, .012*sin(i*1.257)), (.058*cos(i*1.257+.35), .0428, .058*sin(i*1.257+.35))], .004, M['black'], w, 8, .3)
    if rear:
        for i in range(9): revolve('cog', [(.012, -.020-.003*i), (.051-.004*i, -.020-.003*i), (.051-.004*i, -.0216-.003*i), (.012, -.0216-.003*i)], M['steel'], w, 48)
    return w

def build(jersey=MAG):
    root = empty('RIG'); lean = empty('lean', root)
    M = dict(tyre=mat('tyre', (.012, .012, .013, 1), .62), rim=mat('rim', (.012, .012, .014, 1), .28, 0, .8), mag=mat('mag', MAG, .25, 0, 1, MAG, .6),
             steel=mat('steel', (.62, .63, .66, 1), .22, 1), black=mat('black', (.02, .02, .022, 1), .35, .2, .3), white=mat('white', (.86, .86, .88, 1), .3, 0, .6),
             frame=mat('frame', (.80, .79, .82, 1), .22, 0, 1), tape=mat('tape', (.015, .015, .017, 1), .75), glass=mat('visor', (.9, .16, .45, 1), .06, 1, 1),
             shoe=mat('shoe', (.85, .85, .87, 1), .3, 0, .7), helmet=mat('helmet', (.84, .84, .87, 1), .22, 0, 1))
    n = N(M['frame']); x = n.xyz(n.obj())                                     # pearl white -> magenta fade
    n.plug(n.mix(n.ramp(n.m('ADD', x[0], n.m('MULTIPLY', x[2], .25)), (.28, (0, 0, 0)), (.60, (1, 1, 1))), (.80, .79, .82, 1), MAG), n.b.inputs['Base Color'])
    skin = mat('skin', (.42, .215, .135, 1), .42, Subsurface_Weight=.12, Subsurface_Scale=.012)
    f = M['frame']; BBz = .27
    wr, wf = wheel(lean, M, True), wheel(lean, M, False)
    # frame
    loft('down', smooth([(.0, 0, BBz), (.2, 0, .475), (.418, 0, .705)], 14), np.linspace(.040, .036, 14), f, lean, 24, .55)
    loft('seat', smooth([(0, 0, BBz-.01), (-.075, 0, .52), (-.145, 0, .765)], 14), np.linspace(.040, .030, 14), f, lean, 24, .42)
    loft('top', [(-.135, 0, .742), (.1, 0, .772), (.392, 0, .802)], [.022, .021, .028], f, lean, 24, .75)
    loft('head', [(.378, 0, .842), (.398, 0, .775), (.424, 0, .69)], [.027, .036, .036], f, lean, 24, .62)
    loft('post', [(-.135, 0, .74), (-.175, 0, .885), (-.200, 0, .965)], [.026, .024, .02], M['black'], lean, 20, .4)
    for s in (1, -1):
        loft('cs', smooth([(-.03, s*.035, BBz), (-.17, s*.040, .292), (-.405, s*.066, R)], 12), np.linspace(.017, .012, 12), f, lean, 14, .6)
        loft('ss', smooth([(-.095, s*.018, .60), (-.24, s*.042, .478), (-.405, s*.066, R)], 12), .0115, f, lean, 14, .6)
        loft('fork', smooth([(.424, s*.018, .70), (.452, s*.050, .63), (.52, s*.056, .47), (.585, s*.056, R)], 16), np.linspace(.028, .015, 16), f, lean, 16, .5)
        loft('drop', smooth([(.455, s*.03, .905), (.460, s*.15, .908), (.475, s*.203, .908), (.525, s*.206, .905), (.560, s*.208, .872), (.548, s*.212, .815), (.500, s*.215, .782), (.430, s*.216, .780)], 40), .0145, M['tape'], lean, 14)
        loft('hood', smooth([(.515, s*.206, .912), (.560, s*.205, .928), (.590, s*.204, .955), (.600, s*.204, .985)], 12), [.017]*4+[.0175]*4+[.017, .016, .014, .010], M['tape'], lean, 14)
        loft('lever', smooth([(.595, s*.206, .945), (.613, s*.210, .880), (.590, s*.214, .815)], 12), np.linspace(.009, .006, 12), M['black'], lean, 10, .6)
        dt = Matrix.Translation((.215, s*.0212, .487)) @ Matrix.Rotation(-radians(46.4), 4, 'Y')
        text('TEVA BIKE', 'latin-900', .066, M['mag'], lean, dt @ Matrix.Rotation(pi if s > 0 else 0, 4, 'Z') @ Matrix.Rotation(pi/2, 4, 'X'), .0012)
    loft('stem', [(.380, 0, .858), (.460, 0, .904)], .021, M['black'], lean, 16, .8)
    loft('bottle', [(.115, 0, .50), (.135, 0, .52), (.235, 0, .625), (.255, 0, .646)], [.018, .035, .035, .016], M['white'], lean, 24)
    # drivetrain (right side = -Y)
    crank = empty('crank', lean, (0, 0, BBz)); rc = .172
    revolve('ring', [(.106, -.046), (.106, -.049), (.090, -.050), (.090, -.045)], M['steel'], crank, 96)
    for i in range(4): loft('spider', [(0, -.048, 0), (.095*cos(i*pi/2+.5), -.048, .095*sin(i*pi/2+.5))], [.016, .009], M['black'], crank, 12, .35)
    revolve('axle', [(.016, .062), (.016, -.066), (.001, -.066), (.001, .062)], M['black'], crank, 32)
    for s in (1, -1):
        e = (0, s*.075, s*-rc); loft('arm', [(0, s*.062, 0), (0, s*.068, -s*rc*.5), e], [.018, .014, .013], M['black'], crank, 14, .5, (0, 1, 0))
        loft('ped', [(0, s*.080, -s*rc), (0, s*.150, -s*rc)], .009, M['steel'], crank, 12, 1, (1, 0, 0))
    a0, a1 = radians(95), radians(262); cx, cz, cr = -.405, R, .036
    ch = [(.105*cos(a), -.0475, BBz+.105*sin(a)) for a in np.linspace(radians(100), radians(-100), 24)] + [(-.36, -.036, .205), (-.385, -.034, .196), (-.40, -.034, .215), (-.385, -.034, .25), (-.375, -.034, .275)] + [(cx+cr*cos(a), -.034, cz+cr*sin(a)) for a in np.linspace(radians(-60), radians(100), 12)]
    loft('chain', ch, .0042, M['steel'], lean, 8, .7, closed=True)
    loft('mech', [(-.405, -.044, .315), (-.385, -.046, .265), (-.372, -.040, .20)], [.012, .013, .010], M['black'], lean, 12, .5)
    # rider
    D = np.load(f'{W}/body.npz')
    sm = mat('saddle', (.015, .015, .016, 1), .5); o = obj('saddle', D['saddle_v'], D['saddle_f'], sm, lean); o.location = (-.185, 0, .982)
    um = mat('jersey', rough=.62, Sheen_Weight=.25); n = N(um); t = n.attr('lt'); c = n.obj(); x = n.xyz(c)
    jer = n.mix(n.ramp(x[0], (.30, (0, 0, 0)), (.62, (1, 1, 1))), jersey, (.84, .80, .84, 1))
    mp = n.new('ShaderNodeMapping'); n.plug(c, mp.inputs[0]); mp.inputs['Rotation'].default_value = (0, .35, .3); mp.inputs['Scale'].default_value = (1, .45, 1)
    jer = n.mix(n.m('GREATER_THAN', n.m('SINE', n.m('MULTIPLY', n.m('ADD', x[0], n.m('MULTIPLY', x[2], .7)), 44)), .90), jer, (.05, .012, .035, 1))
    G = lambda a, b: n.m('GREATER_THAN', a, b)
    black = (.014, .014, .017, 1); sk = (.42, .215, .135, 1)
    jer = n.mix(G(n.m('ADD', n.m('MULTIPLY', x[0], -1), n.m('MULTIPLY', x[2], -.55)), -.475), jer, black)
    neck = G(n.m('ADD', x[0], n.m('MULTIPLY', x[2], .8)), 1.345); neck = n.m('MULTIPLY', neck, n.m('LESS_THAN', n.m('ABSOLUTE', x[1]), .075)); neck = n.m('MULTIPLY', neck, G(x[2], 1.25))
    jer = n.mix(neck, jer, sk); jer = n.mix(G(t, .50), jer, MAG); jer = n.mix(G(t, .56), jer, sk); jer = n.mix(G(t, .97+1), jer, black)
    n.plug(jer, n.b.inputs['Base Color'])
    n.bump(n.m('MULTIPLY', n.noise(mp.outputs[0], 15, 3, .45), n.m('LESS_THAN', t, .5)), .55, .02)
    up = obj('upper', D['upper_v'], D['upper_f'], um, lean, attrs=dict(lt=D['upper_t']))
    hd = empty('head', lean, (.442, 0, 1.402)); hd.rotation_euler = (0, radians(6), 0)
    obj('face', D['head_v'], D['head_f'], skin, hd); obj('helmet', D['helmet_v'], D['helmet_f'], M['helmet'], hd); obj('visor', D['visor_v'], D['visor_f'], M['glass'], hd)
    for s in (1, -1): loft('strap', smooth([(.02, s*.083, .03), (.012, s*.080, -.03), (.03, s*.045, -.098), (.04, 0, -.115)], 14), .0045, M['black'], hd, 8, .3, (0, 0, 1))
    lm = mat('leg', rough=.4, Subsurface_Weight=.06, Subsurface_Scale=.01); n = N(lm); t = n.attr('lt')
    G = lambda a, b: n.m('GREATER_THAN', a, b)
    c = n.mix(G(t, .60), black, MAG); c = n.mix(G(t, .665), c, sk); c = n.mix(G(t, 1.60), c, (.85, .85, .87, 1)); c = n.mix(n.m('MULTIPLY', G(t, 1.64), n.m('LESS_THAN', t, 1.68)), c, MAG)
    n.plug(c, n.b.inputs['Base Color'])
    legs = []
    for s in (1, -1):
        v = D['leg_v'] * (1, s, 1); fa = D['leg_f'] if s > 0 else D['leg_f'][:, ::-1]
        ar = bpy.data.armatures.new('leg'); ao = bpy.data.objects.new('leg', ar); bpy.context.collection.objects.link(ao); ao.parent = lean
        bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
        for nm, h, tl in (('thigh', (0, 0, 0), B.KNEE), ('shin', B.KNEE, B.ANK)):
            e = ar.edit_bones.new(nm); e.head = Vector(map(float, h)); e.tail = Vector(map(float, tl))
        bpy.ops.object.mode_set(mode='OBJECT')
        o = obj('legm', v, fa, lm, ao, attrs=dict(lt=D['leg_t'])); w = D['leg_w']; q = np.round(w*50).astype(int)
        for nm, ww in (('thigh', 50-q), ('shin', q)):
            g = o.vertex_groups.new(name=nm)
            for lv in range(1, 51):
                ids = np.nonzero(ww == lv)[0]
                if len(ids): g.add(ids.tolist(), lv/50, 'REPLACE')
        md = o.modifiers.new('a', 'ARMATURE'); md.object = ao
        sv = D['shoe_v'] * (1, s, 1); sf = D['shoe_f'] if s > 0 else D['shoe_f'][:, ::-1]
        legs.append((s, ao, obj('shoe', sv, sf, M['shoe'], lean)))
        for pb in ao.pose.bones: pb.rotation_mode = 'QUATERNION'
    return dict(root=root, lean=lean, wheels=(wr, wf), crank=crank, legs=legs, upper=up, head=hd, M=M, wf=wf)

def pose(rig, f, x, theta, sway=.035, loc=None, rot=(0, 0, 0)):
    """x = metres ridden (spins wheels), theta = crank angle (0 = right... left pedal down)."""
    key(rig['root'], f, loc if loc is not None else (x, 0, 0), rot)
    key(rig['lean'], f, (0, sin(theta)*sway*.25, 0), (sin(theta)*sway, 0, 0))
    for w in rig['wheels']: key(w, f, rot=(0, x/R, 0))
    key(rig['crank'], f, rot=(0, theta, 0))
    key(rig['upper'], f, (0, 0, .003*sin(2*theta))); key(rig['head'], f, (.442, .004*sin(theta), 1.402+.003*sin(2*theta)))
    for s, ao, shoe in rig['legs']:
        a = theta + (pi if s > 0 else 0)                                      # left arm points down at theta=0
        px, pz = .172*sin(a), .27+.172*cos(a); pitch = radians(14 - 11*cos(a-.6))
        off = Matrix.Rotation(pitch, 3, 'Y') @ Vector((.115, 0, -.106))
        ax, az = px-off.x, pz-off.z; key(shoe, f, (ax, s*.118, az), (0, pitch, 0))
        hx, hz = float(B.HIP[0]), float(B.HIP[2]); dx, dz = ax-hx, az-hz; L = min(hypot(dx, dz), B.THIGH+B.SHIN-.004)
        base = atan2(dx, -dz); al = acos((B.THIGH**2+L*L-B.SHIN**2)/(2*B.THIGH*L)); th = base+al      # forward swing
        kx, kz = B.THIGH*sin(th), -B.THIGH*cos(th); sh = atan2(-(dx-kx), -(dz-kz))
        tilt = atan2(s*(.118-.088), .85)
        T = Matrix.Translation((hx, s*.088, hz)) @ Matrix.Rotation(tilt, 4, 'X'); K = Vector(map(float, B.KNEE))
        Ds = dict(thigh=T @ Matrix.Rotation(-th, 4, 'Y'), shin=T @ Matrix.Translation((kx, 0, kz)) @ Matrix.Rotation(sh-B.REST_KNEE, 4, 'Y') @ Matrix.Translation(-K))
        for pb in ao.pose.bones:
            Bm = pb.bone.matrix_local; m = Bm.inverted() @ Ds[pb.name] @ Bm; l, q, _ = m.decompose()
            if pb.rotation_quaternion.dot(q) < 0: q = -q
            pb.location = l; pb.rotation_quaternion = q
            pb.keyframe_insert('location', frame=f); pb.keyframe_insert('rotation_quaternion', frame=f)
