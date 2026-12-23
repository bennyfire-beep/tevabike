"""The rider, sculpted as signed distance fields and meshed with marching cubes."""
import numpy as np
from skimage.measure import marching_cubes

V = lambda *a: np.array(a, np.float32)
HIP = V(-.165, 0, 1.03); THIGH, SHIN = .435, .435
REST_KNEE = np.radians(70)          # knee flexion in the leg's rest pose
SHOULDER, HAND = V(.255, .165, 1.285), V(.535, .205, .965)

def cone(p, a, b, ra, rb, scale=(1, 1, 1)):
    s = np.array(scale, np.float32); q = (p - a) / s; d = (b - a) / s
    h = np.clip((q @ d) / (d @ d), 0, 1)
    return np.linalg.norm(q - h[..., None] * d, axis=-1) - (ra + (rb - ra) * h)
def ell(p, c, r, pitch=0.):
    q = p - c; ca, sa = np.cos(pitch), np.sin(pitch)
    q = np.stack([q[..., 0]*ca + q[..., 2]*sa, q[..., 1], -q[..., 0]*sa + q[..., 2]*ca], -1)
    r = np.array(r, np.float32); k0 = np.linalg.norm(q/r, axis=-1); k1 = np.linalg.norm(q/r**2, axis=-1)
    return k0*(k0-1)/np.maximum(k1, 1e-6)
def smin(a, b, k):
    h = np.maximum(k - np.abs(a-b), 0)/k
    return np.minimum(a, b) - h*h*k*.25
def smax(a, b, k): return -smin(-a, -b, k)

def mesh(f, lo, hi, h=.005):
    ax = [np.arange(l, u, h, dtype=np.float32) for l, u in zip(lo, hi)]
    vol = np.stack([f(np.stack(np.meshgrid(ax[0][i:i+1], ax[1], ax[2], indexing='ij'), -1))[0] for i in range(len(ax[0]))])
    v, fa, _, _ = marching_cubes(vol, 0, spacing=(h,)*3)
    return v.astype(np.float32) + V(*lo), fa[:, ::-1]

def ik(a, b, l1, l2, pole):
    d = b - a; L = np.linalg.norm(d); u = d/L
    x = (l1*l1 - l2*l2 + L*L)/(2*L); y = np.sqrt(max(l1*l1 - x*x, 0))
    n = pole - (pole @ u)*u
    return a + u*x + n/np.linalg.norm(n)*y
ELBOW = ik(SHOULDER, HAND + V(-.03, 0, .012), .285, .262, V(-.35, .55, -.8))

# ---- one leg, hip joint at origin, thigh pointing along -Z, foot swung back (-X)
KNEE = V(0, 0, -THIGH)
ANK = KNEE + SHIN*V(-np.sin(REST_KNEE), 0, -np.cos(REST_KNEE))
def leg(p):
    d = cone(p, V(0, 0, .0), KNEE, .088, .053)
    d = smin(d, ell(p, V(.026, 0, -.19), (.062, .062, .185)), .04)            # quads
    d = smin(d, ell(p, V(.012, .022, -.345), (.034, .030, .070)), .025)       # teardrop
    d = smin(d, ell(p, V(-.032, 0, -.17), (.055, .058, .17)), .04)            # hamstring
    d = smin(d, ell(p, V(-.045, 0, .015), (.105, .088, .105)), .05)           # glute
    d = smin(d, ell(p, KNEE + V(.016, 0, .002), (.040, .040, .046)), .03)     # patella
    s = (ANK-KNEE)/SHIN; back = V(-s[2]*-1, 0, s[0]*-1); back = V(s[2], 0, -s[0])
    d = smin(d, cone(p, KNEE, ANK, .047, .031), .03)
    for y in (.016, -.016):
        c = KNEE + s*.145 + back*.024 + V(0, y, 0)
        d = smin(d, cone(p, c - s*.075, c + s*.075, .034, .022), .035)        # calf heads
    return d
def leg_attrs(v):
    t1 = np.clip(-v[:, 2]/THIGH, 0, 1); s = (ANK-KNEE)/SHIN
    d1 = np.linalg.norm(v - np.outer(t1, KNEE), axis=1)
    t2 = np.clip((v-KNEE) @ s/SHIN, 0, 1); d2 = np.linalg.norm(v - KNEE - np.outer(t2, s)*SHIN, axis=1)
    w = 1/(1+np.exp((d2-d1)/.016))                                           # shin weight
    return np.where(d1 < d2, -v[:, 2]/THIGH, 1+t2), w

# ---- torso, arms, neck
def upper(p):
    q = p.copy(); q[..., 1] = np.abs(q[..., 1]); w = (1, 1.28, 1)
    sp = [V(-.185, 0, 1.055), V(-.105, 0, 1.165), V(.05, 0, 1.245), V(.20, 0, 1.268)]; r = [.112, .100, .112, .100]
    d = cone(q, sp[0], sp[1], r[0], r[1], w)
    for i in (1, 2): d = smin(d, cone(q, sp[i], sp[i+1], r[i], r[i+1], w), .05)
    d = smin(d, ell(q, V(.10, .085, 1.31), (.13, .075, .05), -.15), .05)       # shoulder blades
    d = smin(d, ell(q, SHOULDER + V(-.005, -.005, 0), (.066, .060, .066)), .06)
    d = smin(d, cone(q, V(.23, 0, 1.285), V(.385, 0, 1.345), .070, .058), .05)   # neck
    d = smin(d, cone(q, SHOULDER, ELBOW, .053, .038), .04)
    m = SHOULDER*.55 + ELBOW*.45
    d = smin(d, ell(q, m + V(.012, .004, .006), (.043, .040, .058)), .03)      # biceps
    wr = HAND + V(-.035, 0, .012)
    d = smin(d, cone(q, ELBOW, ELBOW*.35 + wr*.65, .040, .030), .025)
    d = smin(d, cone(q, ELBOW*.35 + wr*.65, wr, .031, .024), .02)
    d = smin(d, ell(q, HAND + V(-.005, 0, .012), (.046, .036, .022), .1), .018)
    for i in range(4):                                                        # fingers round the hood
        o = HAND + V(.030 - i*.019, 0, 0)
        d = smin(d, cone(q, o + V(0, .026, .010), o + V(.006, .029, -.022), .0105, .0095), .007)
        d = smin(d, cone(q, o + V(.006, .029, -.022), o + V(.004, .008, -.034), .0095, .008), .006)
    return smin(d, cone(q, HAND + V(-.018, -.022, .012), HAND + V(.022, -.029, -.008), .012, .009), .010)
def upper_attrs(v):
    q = v.copy(); q[:, 1] = np.abs(q[:, 1]); wr = HAND + V(-.035, 0, .012)
    def seg(a, b):
        t = ((q-a) @ (b-a))/((b-a) @ (b-a)); return t, np.linalg.norm(q-a-np.outer(np.clip(t, 0, 1), b-a), axis=1)
    t1, d1 = seg(SHOULDER, ELBOW); t2, d2 = seg(ELBOW, wr)
    return np.where(d2 < d1, 1+np.maximum(t2, 0), np.where(d1 < .075, t1, -1)).astype(np.float32)

# ---- head, helmet, visor, shoe (own origins)
def head(p):
    d = ell(p, V(-.008, 0, .02), (.098, .076, .108))
    d = smin(d, ell(p, V(.040, 0, -.062), (.052, .050, .052)), .045)
    d = smin(d, cone(p, V(.085, 0, .012), V(.108, 0, -.026), .009, .014), .018)
    q = p.copy(); q[..., 1] = np.abs(q[..., 1])
    d = smin(d, ell(q, V(-.012, .077, -.012), (.020, .008, .030)), .008)
    d = smin(d, ell(p, V(.085, 0, -.062), (.013, .024, .010)), .010)
    return smin(d, cone(p, V(-.03, 0, -.03), V(-.085, 0, -.13), .056, .06), .04)
def helmet(p):
    q = p.copy(); q[..., 1] = np.abs(q[..., 1])
    o = smin(ell(q, V(-.005, 0, .035), (.128, .098, .118)), ell(q, V(-.085, 0, .035), (.115, .070, .070), .12), .05)
    d = smax(o, -ell(p, V(-.008, 0, .02), (.104, .082, .112)), .006)
    d = smax(d, -(p[..., 2] - .016 - .10*np.maximum(p[..., 0]-.02, 0) + .22*np.maximum(-p[..., 0]-.03, 0)), .012)
    for y, l in ((0, .07), (.034, .075), (.066, .06)):                        # vents
        d = smax(d, -cone(q, V(.10, y*.75, .100), V(.10-l*1.9, y, .165 - y*.6), .010, .012), .008)
    return d
def visor(p):
    d = np.abs(ell(p, V(-.004, 0, .010), (.116, .090, .125))) - .0018
    d = np.maximum(d, np.abs(p[..., 2] - .008) - .027 + np.maximum(.03 - np.abs(p[..., 1]), 0)**2*0)
    return np.maximum(d, .035 - p[..., 0])
def shoe(p):      # origin = ankle, toe +X, pedal axle at (.115,0,-.095)
    d = smin(cone(p, V(-.035, 0, -.055), V(.10, 0, -.070), .036, .034, (1, 1.05, 1)), ell(p, V(.155, 0, -.070), (.062, .041, .026)), .04)
    d = smin(d, cone(p, V(-.004, 0, -.005), V(.03, 0, -.04), .038, .037), .03)
    d = smax(d, -(p[..., 2] + .090), .006)
    return smax(d, p[..., 2] + .30*p[..., 0] - .012, .008)
def saddle(p):
    q = p.copy(); w = np.clip((.10 - p[..., 0])/.22, 0, 1)
    q[..., 1] /= (.32 + .68*w*w*(3-2*w)); return smax(ell(q, V(0, 0, 0), (.135, .070, .022)), -(p[..., 2]+.012), .008)*.5

if __name__ == '__main__':
    import sys
    from concurrent.futures import ThreadPoolExecutor
    J = dict(leg=(leg, (-.55, -.12, -.66), (.12, .12, .14), .005), upper=(upper, (-.36, -.40, .90), (.62, .40, 1.48), .005),
             head=(head, (-.18, -.11, -.21), (.14, .11, .15), .003), helmet=(helmet, (-.23, -.12, -.08), (.14, .12, .17), .003),
             visor=(visor, (0, -.11, -.04), (.13, .11, .06), .0016), shoe=(shoe, (-.09, -.06, -.11), (.24, .06, .05), .003),
             saddle=(saddle, (-.15, -.09, -.03), (.15, .09, .03), .003))
    out = {}
    with ThreadPoolExecutor(4) as ex:
        for k, (v, f) in zip(J, ex.map(lambda j: mesh(*j), J.values())):
            out[k+'_v'], out[k+'_f'] = v, f; print(k, len(v))
    out['leg_t'], out['leg_w'] = leg_attrs(out['leg_v']); out['upper_t'] = upper_attrs(out['upper_v'])
    np.savez(sys.argv[1], **out)
