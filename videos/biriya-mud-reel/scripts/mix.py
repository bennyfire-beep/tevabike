"""Voice up, background down, music ducked under speech, riding sound under the ride section. usage: mix.py edl.json stems_dir ride.wav music.wav captions.json out.wav clips_dir"""
import glob, json, subprocess, sys
import numpy as np
SR = 48000; EDL, ST, RIDE, M, CAP, OUT = sys.argv[1:7]; CLIPS = sys.argv[7]; E = json.load(open(EDL)); n = int(E["total"]*SR)
def pipe(x, af): return dec(["-f","f32le","-ar",str(SR),"-ac",str(x.shape[1]),"-i","-"], x.shape[1], af, x.astype("<f4").tobytes())
def dec(i, ch, af="anull", inp=None):
    r = subprocess.run(["ffmpeg","-v","error",*i,"-af",af,"-ac",str(ch),"-ar",str(SR),"-f","f32le","-"], input=inp, stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(r, "<f4").reshape(-1, ch).astype(float)
def fit(x): return np.vstack([x[:n], np.zeros((max(0, n-len(x)), x.shape[1]))])
def curve(pts): return np.interp(np.arange(n)/SR, *zip(*pts))[:, None]
def place(name):
    x = dec(["-i", f"{ST}/{name}.flac"], 1); y = np.zeros((n, 1))
    for s in E["voice"]:
        a, m = int(s["out"]*SR), int(s["dur"]*SR)
        if "stem" in s: b = int(s["stem"]*SR); c = x[b:b+m].copy()
        elif name == "vocals": c = dec(["-ss", str(s["in"]), "-t", str(s["dur"]), "-i", glob.glob(f"{CLIPS}/*{s['clip']}*")[0]], 1)   # not separated: straight from the clip
        else: continue
        m = min(len(c), n-a); c = c[:m]
        k = int(.02*SR); c[:k] *= np.linspace(0, 1, k)[:, None]; c[-k:] *= np.linspace(1, 0, k)[:, None]; y[a:a+m] = c
    return y
def smooth(x, w): k = np.hanning(int(w*SR)); return np.convolve(x, k/k.sum(), "same")[:, None]
db = lambda x: 10**(x/20)
voice = fit(pipe(place("vocals") + place("no_vocals")*.25, "highpass=f=95,afftdn=nr=8:nf=-52")); P = json.load(open(CAP)); g = []
for ph in P:                                          # level every spoken phrase to the same loudness
    a, b = ph[0][1], ph[-1][2]; s = voice[int(a*SR):int(b*SR), 0]; f = np.sqrt((s[:len(s)//2400*2400].reshape(-1, 2400)**2).mean(1))
    r = np.sqrt((f[f > np.percentile(f, 40)]**2).mean()); k = min(-19 - 20*np.log10(r+1e-9), 27); g += [(a, k), (b, k)]; print(ph[0][0], round(k, 1))
gate, sp = np.full(n, .08), np.zeros(n)
for ph in P:
    gate[int(max(0, ph[0][1]-.12)*SR):int((ph[-1][2]+.25)*SR)] = 1; sp[int(max(0, ph[0][1]-.15)*SR):int((ph[-1][2]+.35)*SR)] = 1
voice = voice*db(curve([(0, g[0][1])] + g + [(99, g[-1][1])]))*smooth(gate, .1)
voice = fit(pipe(voice, "acompressor=threshold=-22dB:ratio=3:attack=6:release=120:makeup=1,equalizer=f=250:t=q:w=1:g=-2.5,equalizer=f=3200:t=q:w=1:g=3,deesser=i=0.25,alimiter=limit=0.7:level=false"))
speech = smooth(sp, .3); mus = fit(pipe(fit(dec(["-i", M], 2)), E.get("music_af", "anull") + ",equalizer=f=2200:t=q:w=0.9:g=-4"))*(db(E.get("music_db", -11.5))*(1-speech) + db(-23)*speech)
r = dec(["-i", RIDE], 2); a = int(E["ride_sound"][0]*SR); ride = np.zeros((n, 2)); m = min(len(r), n-a, int((E["ride_sound"][1]-E["ride_sound"][0])*SR)); ride[a:a+m] = r[:m]
mix = voice*db(3) + mus + ride*db(E.get("ride_db", -15))
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","2","-i","-","-af","loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000","-c:a","pcm_s16le",OUT], input=mix.astype("<f4").tobytes(), check=True)
sel = speech[:, 0] > .9; R = lambda x, s: round(20*np.log10(np.sqrt((x[s]**2).mean())), 1); q = slice(a, a+m)
print("speech: voice/music", R(voice*db(3), sel), R(mus, sel), "| ride: music/riding", R(mus, q), R(ride*db(E.get("ride_db", -15)), q))
