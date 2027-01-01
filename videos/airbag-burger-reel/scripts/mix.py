"""Voice up, room down, music ducked under speech, a little real riding sound. usage: mix.py talk_stems extra_stems (L=voice,R=rest) nat.wav music.wav captions.json edit.json out.wav"""
import json, subprocess, sys
import numpy as np
SR = 48000; ST1, ST2, NAT, M, CAP, ED, OUT = sys.argv[1:8]
def load(p, ch):
    r = subprocess.run(["ffmpeg","-v","error","-i",p,"-ac",str(ch),"-ar",str(SR),"-f","f32le","-"], stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(r, "<f4").reshape(-1, ch).astype(float)
def pipe(x, af):
    ch = x.shape[1]; r = subprocess.run(["ffmpeg","-v","error","-f","f32le","-ar",str(SR),"-ac",str(ch),"-i","-","-af",af,"-ar",str(SR),"-f","f32le","-"], input=x.astype("<f4").tobytes(), stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(r, "<f4").reshape(-1, ch).astype(float)
def fit(x, n): return x[:n] if len(x) >= n else np.vstack([x, np.zeros((n-len(x), x.shape[1]))])
def curve(pts, n): return np.interp(np.arange(n)/SR, *zip(*pts))[:, None]
def smooth(x, s): k = np.hanning(int(s*SR)); return np.convolve(x, k/k.sum(), "same")[:, None]
db = lambda x: 10**(x/20)
e = json.load(open(ED)); nat = load(NAT, 2); n = len(nat)
mus = fit(load(M, 2)[SR//2:], n)                        # half a second off the front puts a downbeat on every section start
stems = [load(ST1, 2), load(ST2, 2)]; bed = np.zeros((n, 2))
for v in e["voices"]:
    st = stems[v["stems"]][int((v["off"]+v["in"])*SR):int((v["off"]+v["out"])*SR)].copy(); i = int(v["at"]*SR)
    st[:480] *= np.linspace(0,1,480)[:,None]; st[-2400:] *= np.linspace(1,0,2400)[:,None]; bed[i:i+len(st)] = st[:n-i]
voice = fit(pipe(bed[:, :1] + .35*bed[:, 1:], "highpass=f=95,afftdn=nr=8:nf=-52"), n)
P = json.load(open(CAP)); g = []
for ph in P:                                            # level every phrase to the same loudness
    s = voice[int(ph[0][1]*SR):int(ph[-1][2]*SR), 0]; f = np.sqrt((s[:len(s)//2400*2400].reshape(-1, 2400)**2).mean(1))
    r = np.sqrt((f[f > np.percentile(f, 40)]**2).mean()); k = min(-19 - 20*np.log10(r+1e-9), 27); g += [(ph[0][1], k), (ph[-1][2], k)]
gate = np.full(n, .12); speech = np.zeros(n)
for ph in P:
    gate[int((ph[0][1]-.12)*SR):int((ph[-1][2]+.25)*SR)] = 1; speech[int((ph[0][1]-.15)*SR):int((ph[-1][2]+.2)*SR)] = 1
voice = voice * db(curve([(0, g[0][1])] + g + [(99, g[-1][1])], n)) * smooth(gate, .12)
voice = fit(pipe(voice, "acompressor=threshold=-22dB:ratio=3:attack=6:release=120:makeup=1,equalizer=f=250:t=q:w=1:g=-2.5,equalizer=f=3200:t=q:w=1:g=3,deesser=i=0.25,alimiter=limit=0.7:level=false"), n)
speech = smooth(speech, .35)
music = fit(pipe(mus*(db(-9)*(1-speech) + db(-24)*speech), "equalizer=f=2200:t=q:w=0.9:g=-4"), n)
ng = np.zeros(n)                                        # real sound only where nobody is being interviewed
for a, b, g_ in e["natural"]: ng[int(a*SR):int(b*SR)] = db(g_)
nat = fit(pipe(nat, "highpass=f=120"), n) * smooth(ng, .15)
# title sounds, synthesized: a whoosh rushing into every pop, a deep hit on it, a shimmer on the logo
rng = np.random.default_rng(5); fx = np.zeros((n, 2)); T = e["title"]
def put(s, t0, g): i = max(0, int(t0*SR)); s = s[:n-i]; fx[i:i+len(s)] += s*g
def noise(d, lo, hi):
    x = rng.standard_normal((int(d*SR), 2)); X = np.fft.rfft(x, axis=0); q = np.fft.rfftfreq(len(x), 1/SR)[:, None]; return np.fft.irfft(X*(1/np.sqrt(1+(lo/np.maximum(q,1))**4))*(1/np.sqrt(1+(q/hi)**4)), len(x), axis=0)
for h, d, g in [(T["hits"][0], .4, .8), (T["hits"][1], .3, 1), (T["logo"], .5, 1.15)]:
    u = np.linspace(0, 1, int(d*SR))[:, None]; w = noise(d, 300, 1800)*(1-u) + noise(d, 1500, 9000)*u; put(w*u**3*np.hstack([1-.6*u, .4+.6*u]), h-d, .20*g)
    q = np.arange(int(.7*SR))/SR; k = np.tanh(2*np.sin(2*np.pi*(44*q + 110*.04*(1-np.exp(-q/.04)))))*np.exp(-q/.2); put(k[:, None] + noise(.7, 900, 7000)*np.exp(-q/.05)[:, None]*.5, h, .42*g)
q = np.arange(int(1.1*SR))/SR
for j, fr in enumerate((1568, 2093, 2637, 3136)): put((np.sin(2*np.pi*fr*q)*np.exp(-q/.28))[:, None]*np.array([[1-.2*j, .4+.2*j]]), T["logo"]+.05*j, .035)
duck = np.ones(n)
for h in T["hits"] + [T["logo"]]: duck[int((h-.1)*SR):int((h+.12)*SR)] = .5
mix = voice*db(3) + music*smooth(duck, .1) + nat + fx
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","2","-i","-","-af","loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,volume=1dB,alimiter=limit=0.75:level=false:latency=1","-c:a","pcm_s16le",OUT], input=mix.astype("<f4").tobytes(), check=True)
R = lambda x, s: round(20*np.log10(np.sqrt((x[s]**2).mean())+1e-9), 1); sel = speech[:, 0] > .9; mo = (np.arange(n) > 21.6*SR) & (np.arange(n) < 29.4*SR); op = np.arange(n) < 3.3*SR
print("speech: voice/music", R(voice*db(3), sel), R(music, sel), "| montage: music/nat", R(music, mo), R(nat, mo), "| opening: music/nat", R(music, op), R(nat, op))
