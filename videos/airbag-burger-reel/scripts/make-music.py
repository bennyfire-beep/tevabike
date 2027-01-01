"""Original funk-rock breakbeat, synthesized from scratch (no samples). usage: make-music.py out.wav seconds"""
import sys, wave
import numpy as np
SR, D = 48000, float(sys.argv[2])
N = int(SR * D); rng = np.random.default_rng(29)
BPM = 120; S = 60 / BPM / 4          # one sixteenth
T = lambda d: np.arange(int(d * SR)) / SR
def filt(x, lo=None, hi=None):       # zero-phase band shaping
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); g = np.ones(len(f))
    if lo: g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 6)
    if hi: g *= 1 / np.sqrt(1 + (f / hi) ** 6)
    return np.fft.irfft(X * g, len(x))
def kick():
    t = T(.32); s = np.sin(2*np.pi*(50*t + 130*.028*(1 - np.exp(-t/.028)))) * np.exp(-t/.12)
    return np.tanh(1.6*s) + filt(rng.standard_normal(len(t)), 2500) * np.exp(-t/.004) * .25
def snare():
    t = T(.28); n = filt(rng.standard_normal(len(t)), 900, 9000)
    return .55*n*np.exp(-t/.075) + .6*np.sin(2*np.pi*(185*t + 1.5*(1-np.exp(-t/.02))))*np.exp(-t/.06)
def hat(d): t = T(max(.06, d*4)); return filt(rng.standard_normal(len(t)), 7500, 15000) * np.exp(-t/d)
def crash(): t = T(1.8); return filt(rng.standard_normal(len(t)), 3500, 13000) * np.exp(-t/.5)
def tom(f): t = T(.35); return np.sin(2*np.pi*(f*t + f*.02*(1-np.exp(-t/.03)))) * np.exp(-t/.12)
def bass(f, d):
    t = T(d); s = sum(np.sin(2*np.pi*f*k*t)/k for k in range(1, 9)); e = np.minimum(1, t/.004)*np.exp(-t/.35)*np.minimum(1, (d-t)/.012)
    return filt(np.tanh(1.8*s*e), 35, 1100)
def string(f, d, damp):              # Karplus-Strong pluck
    p = int(SR/f); n = int(d*SR); out = np.empty(n); b = filt(rng.uniform(-1, 1, p), None, 5000)
    for i in range(0, n, p):
        m = min(p, n-i); out[i:i+m] = b[:m]; b = damp*(.5*b + .5*np.roll(b, 1))
    return out * np.minimum(1, (d - T(d)[:n])/.01)
def chord(f, d, damp=.992, drive=5):
    s = sum(string(x, d, damp) for x in (f, f*1.4983, f*2)); return filt(np.tanh(drive*s/1.6), 160, 4200)
drums, low, gl, gr = (np.zeros(N + SR*2) for _ in range(4))
def add(b, s, t, g):
    i = int(max(0, t)*SR)
    if i < N: b[i:i+len(s)] += s*g
K, SN = [kick() for _ in range(2)], [snare() for _ in range(4)]
E = lambda n: 48.999 * 2**(n/12)     # semitones above low G
bars = int(np.ceil(D / (16*S))); end = D - .75   # final hit
prog = [0, 5, 3, 7]
for b in range(bars):
    t0 = b*16*S; full = b not in (0,) ; brk = b % 8 == 7; r = prog[b % 4]
    at = lambda s: t0 + s*S + (.012 if s % 2 else 0)      # light swing
    for s in (0, 3, 8, 10) if b % 2 == 0 else (0, 6, 8, 11):
        if at(s) < end: add(drums, K[s % 2], at(s), .95)
    for s in (4, 12):
        if at(s) < end: add(drums, SN[s % 4], at(s), .8)
    for s in (7, 9, 15):
        if at(s) < end: add(drums, SN[s % 4], at(s), .12)
    for s in range(0, 16, 1 if b % 4 == 3 else 2):
        if at(s) < end: add(drums, hat(.09 if s == 14 else .022), at(s), (.26 if s % 4 == 0 else .17))
    if brk:
        for s, f in ((12, 170), (13, 150), (14, 125), (15, 100)):
            if at(s) < end: add(drums, tom(f), at(s), .6)
    if b in (11, 19, 21): add(drums, crash(), t0, .45)   # montage, second montage, closing
    for s, n, l in ((0, 0, 1), (2, 0, 1), (3, 12, 1), (6, 0, 2), (8, 7, 1), (10, 0, 1), (11, 10, 1), (13, 12, 1), (14, 7, 2)):
        if at(s) < end: add(low, bass(E(r+n), l*S*.95), at(s), .5)
    # guitars: muted scratches answer an open riff, panned apart
    for s, n, l, open_ in ((0, 0, 2, 1), (2, 0, 1, 0), (4, 0, 1, 0), (5, 3, 2, 1), (8, 0, 1, 0), (10, 5, 2, 1), (13, 3, 1, 1), (14, 0, 1, 0)):
        if full and at(s) < end:
            g = chord(E(12+r+n), l*S*.95, .996 if open_ else .90); add(gl, g, at(s), .22 if open_ else .16); 
            add(gr, chord(E(12+r+n)*1.003, l*S*.95, .995 if open_ else .90), at(s)+.011, .22 if open_ else .16)
    if (b // 4) % 2:                     # lead lick on alternate phrases
        for s, n in ((0, 31), (3, 29), (6, 27), (8, 24), (11, 27), (14, 29)):
            if at(s) < end: add(gr, np.tanh(3*string(E(r+n), S*1.8, .994)), at(s), .11)
add(drums, K[0], end, 1.1); add(drums, crash(), end, .45); add(low, bass(E(0), .7), end, .6)
for side in (gl, gr): add(side, chord(E(12), .74, .998), end, .3)
mono = drums*.8 + low
mix = np.stack([mono + gl + .35*gr, mono + gr + .35*gl], 1)[:N]
mix = np.tanh(mix*.95); mix[:int(.01*SR)] *= np.linspace(0, 1, int(.01*SR))[:, None]
mix[-int(.12*SR):] *= np.linspace(1, 0, int(.12*SR))[:, None]; mix *= .85/np.abs(mix).max()
w = wave.open(sys.argv[1], "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((mix*32767).astype("<i2").tobytes()); w.close()
