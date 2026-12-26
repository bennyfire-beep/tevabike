"""Synthesize the soundtrack (music bed + effects) for the short. No samples, no licences."""
import os, wave
import numpy as np
SR, D = 48000, 29.0
N = int(SR * D); mix = np.zeros((N, 2)); rng = np.random.default_rng(7)
def add(s, t, g=1.0, pan=0.0):
    i = int(t * SR); s = s[: max(0, N - i)]
    mix[i:i + len(s), 0] += s * g * (1 - max(0, pan)); mix[i:i + len(s), 1] += s * g * (1 + min(0, pan))
def T(d): return np.arange(int(d * SR)) / SR
def hp(x, k=1): 
    for _ in range(k): x = np.diff(x, prepend=0)
    return x
def lp(x, n): return np.convolve(x, np.ones(n) / n, "same")
def kick():
    t = T(.35); return np.sin(2 * np.pi * (48 * t + 110 * .03 * (1 - np.exp(-t / .03)))) * np.exp(-t / .11)
def hat(d=.03): t = T(.12); return hp(rng.standard_normal(len(t)), 2) * np.exp(-t / d) * .25
def snare(): t = T(.25); return (hp(rng.standard_normal(len(t))) * .5 + np.sin(2*np.pi*190*t) * .5) * np.exp(-t / .06)
def bass(f, d): 
    t = T(d); s = sum(np.sin(2*np.pi*f*k*t) / k**1.4 for k in (1, 2, 3, 4)); return s * np.minimum(1, t/.008) * np.exp(-t / (d*.6))
def pluck(f): t = T(.5); return sum(np.sin(2*np.pi*f*k*t) * np.exp(-t*(6+4*k)) / k for k in (1, 2, 3))
def metal(fs, d): t = T(d); return sum(np.sin(2*np.pi*f*t + i) * np.exp(-t/(d*(.35 - .03*i))) for i, f in enumerate(fs)) / len(fs)
def whoosh(d=.45): t = T(d); return lp(rng.standard_normal(len(t)), 14) * np.sin(np.pi * t / d) ** 2
def tick(f): t = T(.05); return np.sin(2*np.pi*f*t) * np.exp(-t / .008)
# freewheeling chain, then the jam
for t in np.arange(0, 1.58, 1.6/46): add(hat(.006), t, .5, .2)
add(metal([310, 523, 847, 1310, 2140], 1.1), 1.6, 1.0); add(kick(), 1.6, 1.1); add(snare(), 1.6, .8)
for t in (2.55, 3.05, 4.35): add(metal([210, 390, 640], .3), t + .12, .45)
# clock ticks through the whole race
for s in range(26):
    if s < 25.6: add(tick(2100 if s % 2 else 1650), s, .3)
# groove starts after the jam: 120 bpm, silence in the comma before it
B = .5; notes = [55, 55, 65.41, 49]
for b in range(int((25.6 - 5.2) / B) + 1):
    t = 5.2 + b * B
    if t >= 25.55: break
    calm = 11.75 <= t < 13.45                          # "every second feels like a minute"
    f = notes[(b // 4) % 4]
    if not calm:
        add(kick(), t, .75)
        if b % 2: add(snare(), t, .3)
        add(hat(), t + B/2, .5, -.3)
        add(bass(f, .24), t, .26); add(bass(f, .2), t + B/2, .2)
        for j, m in enumerate((4, 6, 8, 6)[b % 4:b % 4 + 1]): add(pluck(f * m), t + B/2, .1, .4)
    else: add(kick(), t, .45); add(kick(), t + .16, .3)
for c in (5.2, 9.4, 15.2, 21.0, 25.6): add(whoosh(), c - .25, 1.3)
for t in (10.4, 10.95, 11.5): add(metal([480, 910, 1480], .18), t, .3)
add(metal([620, 1180, 1960], .5), 13.2, .5)
for i in range(34): add(hat(.006), 13.5 + 1.7 * ((i + 1) / 34) ** (1/3), .4)
for i, f in enumerate((220, 277.2, 329.6, 440)): add(pluck(f), 25.65 + i * .11, .45); add(pluck(f), 26.75, .28)
add(bass(55, 2.6), 25.65, .35); add(kick(), 25.65, .8)
mix = np.tanh(mix * 1.15); mix *= .84 / np.abs(mix).max()
fade = int(.6 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "mix.wav")
with wave.open(out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes())
