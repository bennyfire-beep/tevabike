"""Every sound synthesised from scratch: wind, freehub, blade cuts, sub drops, space chord."""
import numpy as np, os, wave
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000; n = SR*5; t = np.arange(n)/SR; g = np.random.default_rng(3); L = np.zeros((n, 2))
cuts = [24/30, 66/30, 108/30]
def bp(x, a, b): return sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
def lp(x, a): return sosfilt(butter(2, a, 'low', fs=SR, output='sos'), x)
def add(x, at, gain=1, pan=0):
    i = int(at*SR); i0 = max(0, -i); i = max(i, 0); m = min(len(x)-i0, n-i)
    if m > 0: L[i:i+m, 0] += x[i0:i0+m]*gain*(1-pan)**.5; L[i:i+m, 1] += x[i0:i0+m]*gain*(1+pan)**.5
env = lambda pts: np.interp(t, *zip(*pts))
# road rush, muffled after leaving the planet
for ch in (0, 1):
    w = g.normal(size=n); L[:, ch] += bp(w, 250, 2600)*env([(0, .05), (.72, .42), (.8, .16), (1.6, .2), (2.2, .34), (2.24, .03), (5, 0)]) + lp(w, 160)*env([(0, .5), (.8, 1.2), (2.2, 1), (3.5, .5), (3.7, .15), (5, .05)])
# chain + freehub ticks
for r, a, b, k in ((26, .0, .8, .10), (31, .8, 2.2, .09), (31, 2.2, 3.6, .035)):
    for x in np.arange(a, b, 1/r): add(bp(g.normal(size=900), 3000, 9000)*np.exp(-np.arange(900)/110), x+g.normal()*.001, k*(.7+.6*g.random()), .25)
def shing(d=1.1):
    u = np.arange(int(d*SR))/SR; x = sum(a*np.sin(2*np.pi*f*u*(1+.004*np.exp(-u*9))+p)*np.exp(-u*q) for f, a, q, p in ((2310, .5, 5, 0), (3680, .6, 6, 1), (5240, .5, 7.5, 2), (7130, .35, 9, 3), (9420, .25, 12, 4)))
    return x*np.minimum(1, u/.002)+bp(g.normal(size=len(u)), 4000, 12000)*np.exp(-u*22)*1.1
def drop(f0, f1, d, q): u = np.arange(int(d*SR))/SR; f = f1+(f0-f1)*np.exp(-u*9); return np.tanh(1.6*np.sin(2*np.pi*np.cumsum(f)/SR))*np.exp(-u*q)*np.minimum(1, u/.003)
for i, c in enumerate(cuts):
    k = int(.38*SR); u = np.arange(k)/k; add(bp(g.normal(size=k), 600, 7000)*u**3, c-.38, .55, (-.5, .5, 0)[i]); add(shing(), c-.012, .24, (.3, -.3, 0)[i]); add(drop(150, (46, 38, 31)[i], 1.4, (4.5, 2.6, 1.9)[i]), c, (.5, .62, .75)[i])
# pulse that drives the ride (138 bpm-ish, on the frame grid)
for x in np.arange(0, 3.5, 13/30): add(drop(120, 50, .25, 14), x, .32); add(bp(g.normal(size=2400), 6000, 13000)*np.exp(-np.arange(2400)/420), x+6.5/30, .10, .2)
# chord: opens at space, blooms at the black hole
for f, a in ((55, 1), (82.4, .8), (110, .7), (164.8, .55), (220, .4), (277.2, .34), (329.6, .3), (493.9, .2)):
    for ch in (0, 1):
        s = sum(np.sin(2*np.pi*f*d*t+g.random()*6)/3 for d in (.997, 1, 1.0035)); s = s+.3*np.sin(4*np.pi*f*t+1)
        L[:, ch] += s*a*.085*env([(0, .10), (2.1, .28), (2.25, .75), (3.5, .95), (3.62, 1.6), (4.5, 1.2), (4.96, 0), (5, 0)])
for at, f in ((3.90, 880), (4.10, 1318.5)): u = np.arange(SR)/SR; add(np.sin(2*np.pi*f*u+1.5*np.sin(2*np.pi*f*2.01*u)*np.exp(-u*8))*np.exp(-u*4.5), at, .10)
ir = g.normal(size=(int(1.5*SR), 2))*np.exp(-np.arange(int(1.5*SR))/SR*4)[:, None]; wet = np.stack([fftconvolve(L[:, c], ir[:, c])[:n] for c in (0, 1)], 1); wet *= np.abs(L).max()/np.abs(wet).max()
x = L+wet*env([(0, .12), (2.2, .14), (2.3, .4), (5, .45)])[:, None]; x *= env([(0, 0), (.02, 1), (4.85, 1), (5, 0)])[:, None]
x = np.tanh(x/np.percentile(np.abs(x), 99.5)*.95)*.89
with wave.open(os.environ['WORK']+'/audio.wav', 'wb') as o: o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR); o.writeframes((x*32767).astype('<i2').tobytes())
