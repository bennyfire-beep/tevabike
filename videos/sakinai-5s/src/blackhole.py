"""Schwarzschild black hole: integrate every pixel's photon path once, then shade the spinning disc per frame."""
import numpy as np, os, sys
from concurrent.futures import ThreadPoolExecutor
W = os.environ['WORK']; w, h = 1350, 2400
def trace():
    f32 = np.float32; D, inc = 27., np.radians(7.5); cam = np.array([0, -D*np.cos(inc), D*np.sin(inc)], f32)
    fw = -cam/np.linalg.norm(cam); rt = np.array([1, 0, 0], f32); roll = np.radians(-9); up = np.cross(rt, fw); rt, up = np.cos(roll)*rt+np.sin(roll)*up, np.cos(roll)*up-np.sin(roll)*rt
    HIT = np.full((3, 3, h, w), np.nan, f32); DIR = np.zeros((3, h, w), f32); CAP = np.zeros((h, w), bool)
    def tile(r):
        y, x = np.mgrid[r[0]:r[1], 0:w].astype(f32); sx = (x-w/2)/h; sy = (h*.44-y)/h; fov = 1.02
        d = fw[:, None]+(rt[:, None]*sx.ravel()+up[:, None]*sy.ravel())*fov; v = (d/np.linalg.norm(d, axis=0)).astype(f32); p = np.repeat(cam[:, None], v.shape[1], 1).astype(f32)
        n = v.shape[1]; idx = np.arange(n); hit = np.full((3, 3, n), np.nan, f32); cnt = np.zeros(n, int); dr = np.zeros((3, n), f32); cap = np.zeros(n, bool)
        h2 = (np.cross(p.T, v.T)**2).sum(1).astype(f32)
        for _ in range(520):
            r2 = (p*p).sum(0); rr = np.sqrt(r2); dt = np.clip((rr-.9)*.09, .012, 1.3)
            v = v - 1.5*h2*p/(r2*r2*rr)*dt; q = p+v*dt                        # exact null-geodesic bending term, leapfrog
            c = (p[2]*q[2] < 0)
            if c.any():
                k = np.nonzero(c)[0]; t = p[2, k]/(p[2, k]-q[2, k]); X = p[:, k]+(q[:, k]-p[:, k])*t; ra = np.hypot(X[0], X[1]); g = (ra > 2.4) & (ra < 13.5) & (cnt[idx[k]] < 3); k = k[g]; j = idx[k]
                vn = v[:, k]/np.linalg.norm(v[:, k], axis=0); ph = np.arctan2(X[1, g], X[0, g]); be = np.sqrt(.5/np.maximum(ra[g]-1, .2)); mu = -(vn[0]*-np.sin(ph)+vn[1]*np.cos(ph))
                dop = np.sqrt(1-be**2)/(1-be*mu)*np.sqrt(1-1/ra[g]); hit[cnt[j], :, j] = np.stack([ra[g], ph, dop], 1); cnt[j] += 1
            p = q; rr = np.sqrt((p*p).sum(0)); dead = rr < 1.02; gone = (rr > 40) & ((p*v).sum(0) > 0); e = dead | gone
            if e.any(): j = idx[e]; dr[:, j] = v[:, e]; cap[j] = dead[e]; o = ~e; p, v, h2, idx = p[:, o], v[:, o], h2[o], idx[o]
            if not len(idx): break
        if len(idx): dr[:, idx] = v
        HIT[:, :, r[0]:r[1]] = hit.reshape(3, 3, -1, w); DIR[:, r[0]:r[1]] = dr.reshape(3, -1, w); CAP[r[0]:r[1]] = cap.reshape(-1, w)
    with ThreadPoolExecutor(4) as ex: list(ex.map(tile, [(a, min(a+60, h)) for a in range(0, h, 60)]))
    np.savez(f'{W}/bh.npz', hit=HIT, dir=DIR/np.maximum(np.linalg.norm(DIR, axis=0), 1e-6), cap=CAP)
if __name__ == '__main__': trace()
