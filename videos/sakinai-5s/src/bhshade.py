import numpy as np, os
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
W = os.environ['WORK']
class BH:
    def __init__(s):
        d = np.load(f'{W}/bh.npz'); s.hit, dr, s.cap = d['hit'], d['dir'], d['cap']; g = np.random.default_rng(5); s.h, s.w = s.cap.shape
        def fbm(sh, base, asp):                                               # tileable (wrap) noise, stretched along orbit
            o = np.zeros(sh, np.float32); a = 1.
            for k in range(6):
                n = (base*2**k, max(4, base*2**k//asp)); y, x = np.meshgrid(np.linspace(0, n[0], sh[0], endpoint=False), np.linspace(0, n[1], sh[1], endpoint=False), indexing='ij')
                o += a*map_coordinates(g.random(n).astype(np.float32), [y, x], order=3, mode='grid-wrap'); a *= .62
            o -= o.min(); return o/o.max()
        s.tex = fbm((512, 2048), 10, 1); s.tex2 = fbm((512, 2048), 34, 6)
        # lensed star field: points on the celestial sphere looked up by the *bent* direction
        th = np.arccos(np.clip(dr[2], -1, 1)); ph = np.arctan2(dr[1], dr[0]); H = 1800; st = np.zeros((H, 2*H), np.float32); m = 5200
        st[(np.arccos(g.uniform(-1, 1, m))/np.pi*(H-1)).astype(int), g.integers(0, 2*H, m)] = g.random(m)**7*55+.5
        st = gaussian_filter(st, .6, mode='wrap'); co = [th/np.pi*(H-1), (ph/(2*np.pi) % 1)*2*H]
        stars = map_coordinates(st, co, order=1, mode='grid-wrap'); neb = fbm((400, 800), 4, 1); nb = map_coordinates(neb, [co[0]*400/H, co[1]*400/H], order=1, mode='grid-wrap')
        nb = np.clip((nb-.42)*2.4, 0, 1)**2; s.bg = (stars[..., None]*np.array([.9, .92, 1.])+nb[..., None]*np.array([.10, .008, .085])+np.array([.002, .001, .006]))*(~s.cap[..., None]); s.bg = s.bg.astype(np.float32)
    def frame(s, t):
        """linear RGB at time t seconds"""
        col = np.zeros((s.h, s.w, 3), np.float32); T = np.ones((s.h, s.w), np.float32)
        for i in range(3):
            r, ph, dop = s.hit[i]; ok = np.isfinite(r); r, ph, dop = r[ok], ph[ok], dop[ok]; om = 7.5*r**-1.5; u = (np.log(r)*150) % 512; n = 0
            for off, wt in ((0., .5+.5*np.cos(np.pi*((t/2) % 1)*2)), (1., .5-.5*np.cos(np.pi*((t/2) % 1)*2))):       # cross-faded advection, avoids wind-up
                a = ((ph - om*(((t+off) % 2)-1))/(2*np.pi) % 1)*2048; n = n+wt*(.55*map_coordinates(s.tex, [u, a+off*700], order=1, mode='grid-wrap')+.45*map_coordinates(s.tex2, [(u*2.3) % 512, a+off*300], order=1, mode='grid-wrap'))
            n = np.clip((n-.30)*2.5, 0, 1.4); x = (r-2.6)/10.4; edge = np.clip((r-2.6)/.5, 0, 1)*np.clip((13-r)/5, 0, 1)**1.3
            I = n**1.7*edge*(3.1/r)**1.6*dop**3.2*9; k = np.clip(x*2.1-(dop-1)*.55, 0, 1)[:, None]
            c = np.where(k < .4, np.array([1, .80, .58])*(1-k/.4)+np.array([1, .36, .13])*k/.4, np.array([1, .36, .13])*(1-(k-.4)/.6)+np.array([.85, .05, .33])*(k-.4)/.6)
            col[ok] += (T[ok]*I)[:, None]*c; T[ok] *= 1-np.clip(n*edge*1.5, 0, .97)
        return col+s.bg*T[..., None]
