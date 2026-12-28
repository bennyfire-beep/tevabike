"""Voice up, background down, music ducked under speech. usage: mix.py orig.wav vocals.flac no_vocals.flac music.wav captions.json out.wav"""
import json, subprocess, sys, wave
import numpy as np
SR = 48000; O, V, NV, M, CAP, OUT = sys.argv[1:7]
def load(p, ch, af="anull"):
    r = subprocess.run(["ffmpeg","-v","error","-i",p,"-af",af,"-ac",str(ch),"-ar",str(SR),"-f","f32le","-"], stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(r, "<f4").reshape(-1, ch).astype(float)
def pipe(x, af):
    ch = x.shape[1]; r = subprocess.run(["ffmpeg","-v","error","-f","f32le","-ar",str(SR),"-ac",str(ch),"-i","-","-af",af,"-ar",str(SR),"-f","f32le","-"], input=x.astype("<f4").tobytes(), stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(r, "<f4").reshape(-1, ch).astype(float)
def curve(pts, n): return np.interp(np.arange(n)/SR, *zip(*pts))[:, None]
v, nv, mus = load(V, 1), load(NV, 1), load(M, 2); n = min(map(len, (v, nv, mus))); v, nv, mus = v[:n], nv[:n], mus[:n]
# how much of the original room to leave around the voice: more where the recording is quiet and clean, almost none in the wind
keep = curve([(0,0),(2.45,0),(2.5,.45),(9.2,.45),(9.5,.1),(12.7,.1),(13,.45),(20,.45),(20.3,.25),(24.4,.25),(24.5,.07),(38.3,.07),(38.4,.5),(99,.5)], n)
voice = pipe(v + nv*keep, "highpass=f=95,afftdn=nr=14:nf=-50:tn=1")[:n]
if len(voice) < n: voice = np.vstack([voice, np.zeros((n-len(voice), 1))])
P = json.load(open(CAP)) + [[["(uncaptioned, unclear)", 16.3, 17.2]]]; P.sort(key=lambda p: p[0][1]); g = []                          # level every spoken phrase to the same loudness
for ph in P:
    a, b = ph[0][1], ph[-1][2]; s = voice[int(a*SR):int(b*SR), 0]; f = np.sqrt((s[:len(s)//2400*2400].reshape(-1, 2400)**2).mean(1))
    r = np.sqrt((f[f > np.percentile(f, 40)]**2).mean()); k = min(-19 - 20*np.log10(r+1e-9), 27); g += [(a, k), (b, k)]
gain = 10**(curve([(0, g[0][1])] + g + [(99, g[-1][1])], n)/20)
gate = np.full(n, .12); 
for ph in P: gate[int((ph[0][1]-.12)*SR):int((ph[-1][2]+.25)*SR)] = 1
k = np.hanning(int(.12*SR)); gate = np.convolve(gate, k/k.sum(), "same")[:, None]
voice = voice*gain*gate
voice = pipe(voice, "acompressor=threshold=-22dB:ratio=3:attack=6:release=120:makeup=1,equalizer=f=250:t=q:w=1:g=-2.5,equalizer=f=3200:t=q:w=1:g=3,deesser=i=0.25,alimiter=limit=0.7:level=false")[:n]
speech = np.zeros(n)
for ph in P: speech[int((ph[0][1]-.15)*SR):int((ph[-1][2]+.2)*SR)] = 1
k = np.hanning(int(.35*SR)); speech = np.convolve(speech, k/k.sum(), "same")[:, None]
db = lambda x: 10**(x/20)
music = mus*(db(-9)*(1-speech) + db(-24)*speech)
mus_eq = pipe(music, "equalizer=f=2200:t=q:w=0.9:g=-4")[:n]
tyres = nv*curve([(0,1),(2.3,1),(2.6,0),(99,0)], n)*db(6)     # riding sound under the opening shot only
mix = voice[:len(mus_eq)]*db(3) + mus_eq + tyres
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","2","-i","-","-af","loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000","-c:a","pcm_s16le",OUT], input=mix.astype("<f4").tobytes(), check=True)
sel = speech[:, 0] > .9; R = lambda x: 20*np.log10(np.sqrt((x[sel]**2).mean())); print("voice/music dB while speaking", round(R(voice*db(3)),1), round(R(mus_eq),1))
