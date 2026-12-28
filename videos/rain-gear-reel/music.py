"""Original upbeat instrumental, synthesized (no samples, no licence needed)."""
import numpy as np
from scipy.signal import butter, sosfilt
SR = 48000
def filt(x, f, kind, o=2): return sosfilt(butter(o, f, kind, fs=SR, output="sos"), x)
def make(total, bpm=112, seed=7):
    r = np.random.default_rng(seed); N = int(total*SR)+SR*3
    dr, bs, gt, pad = (np.zeros((N, 2)) for _ in range(4)); s16 = 60/bpm/4
    def put(b, t, x, g=1, pan=0):
        i = int(t*SR); x = x[:max(0, N-i)]
        b[i:i+len(x), 0] += x*g*np.sqrt((1-pan)/2)*1.414; b[i:i+len(x), 1] += x*g*np.sqrt((1+pan)/2)*1.414
    T = lambda d: np.arange(int(d*SR))/SR
    t = T(.32); kick = np.sin(2*np.pi*(48*t+(115/38)*(1-np.exp(-38*t))))*np.exp(-9*t); kick[:200] += r.normal(0, .25, 200)*np.linspace(1, 0, 200)
    kick = np.tanh(1.8*kick)
    t = T(.22); snare = .55*np.sin(2*np.pi*190*t)*np.exp(-24*t)+.7*filt(r.normal(0, 1, len(t)), 1400, "high")*np.exp(-19*t)
    clap = np.zeros(int(.25*SR))
    for d in (0, .011, .023): 
        n = T(.2); i = int(d*SR); clap[i:i+len(n)] += filt(r.normal(0, 1, len(n)), [900, 4200], "band")*np.exp(-(30 if d > .02 else 120)*n)
    def hat(d): n = T(d*4); return filt(r.normal(0, 1, len(n)), 7500, "high")*np.exp(-n/d*1.4)
    def bass(f, d):
        n = T(d); x = sum(np.sin(2*np.pi*f*k*n)/k**1.3 for k in range(1, 9)); return np.tanh(1.4*filt(x, 700, "low"))*np.minimum(1, n/.004)*np.minimum(1, (d-n)/.02)*np.exp(-2.2*n)
    def pluck(f, d=.5, damp=.985):                    # Karplus-Strong muted guitar
        p = int(SR/f); b = filt(r.uniform(-1, 1, p), 5000, "low"); out = np.empty(int(d*SR)); 
        for i in range(0, len(out), p):
            c = b[:len(out)-i]; out[i:i+len(c)] = c; b = damp*.5*(b+np.roll(b, 1))
        return out*np.minimum(1, (d-T(d))/.05)[:len(out)]
    m = lambda n: 440*2**((n-69)/12)
    prog = [(40, (64, 67, 71)), (36, (64, 67, 72)), (43, (62, 67, 71)), (38, (62, 66, 69))]   # Em C G D
    bars = int(np.ceil(total/(16*s16)))
    for b in range(bars):
        root, ch = prog[b % 4]; t0 = b*16*s16
        for k in (0, 6, 8, 14 if b % 2 else 10): put(dr, t0+k*s16, kick, .95)
        for k in (4, 12): put(dr, t0+k*s16, snare, .5); put(dr, t0+k*s16, clap, .5, .1)
        for k in range(16): put(dr, t0+(k+(.12 if k % 2 else 0))*s16, hat(.05 if k % 4 == 2 else .018), (.22 if k % 4 == 2 else .12)*r.uniform(.8, 1.1), .3)
        if b % 4 == 3:
            for j, k in enumerate((13, 14, 15)): put(dr, t0+k*s16, snare, .25+.1*j)
        for k, o, l in ((0, 0, 2), (3, 0, 1), (6, 0, 2), (8, 12, 1), (10, 0, 2), (13, 7, 1), (14, 12, 2)): put(bs, t0+k*s16, bass(m(root+o), l*s16*.95), .6)
        for k in (0, 3, 4, 7, 10, 11, 14):
            for j, n in enumerate(ch): put(gt, t0+k*s16+j*.006, pluck(m(n), .22 if k % 4 else .4, .96), .24, -.45); put(gt, t0+k*s16+.012+j*.006, pluck(m(n+12), .2, .95), .12, .5)
        n = T(16*s16+.3); e = np.minimum(1, n/.15)*np.minimum(1, (n[-1]-n)/.3)
        for q in ch: put(pad, t0, filt(sum(np.sign(np.sin(2*np.pi*m(q-12)*(1+d)*n)) for d in (-.003, .003)), 900, "low")*e, .035)
    x = dr+bs+gt*1.5+pad; x = np.tanh(x*.8); return x[:int(total*SR)]
