"""Voice up, room down, music ducked under speech, a little real riding sound. usage: mix.py stems(L=voice,R=rest) nat.wav music.wav captions.json edit.json out.wav"""
import json, subprocess, sys
import numpy as np
SR = 48000; ST, NAT, M, CAP, ED, OUT = sys.argv[1:7]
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
e = json.load(open(ED)); t = e["talk"]; nat = load(NAT, 2); n = len(nat)
m0 = t["at"] + t["out"] - t["in"]                       # montage start
mus = fit(load(M, 2)[SR//2:], n)                        # half a second off the front puts a downbeat on the montage
st = load(ST, 2)[int(t["in"]*SR):int(t["out"]*SR)]; bed = np.zeros((n, 2)); i = int(t["at"]*SR); st[:480] *= np.linspace(0,1,480)[:,None]; st[-2400:] *= np.linspace(1,0,2400)[:,None]
bed[i:i+len(st)] = st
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
nat = fit(pipe(nat, "highpass=f=120"), n) * curve([(0,db(13)),(t["at"]-.3,db(13)),(t["at"],0),(m0-.05,0),(m0+.1,db(-5)),(99,db(-5))], n)
mix = voice*db(3) + music + nat
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","2","-i","-","-af","loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000","-c:a","pcm_s16le",OUT], input=mix.astype("<f4").tobytes(), check=True)
R = lambda x, s: round(20*np.log10(np.sqrt((x[s]**2).mean())+1e-9), 1); sel = speech[:, 0] > .9; mo = np.arange(n) > m0*SR; op = np.arange(n) < t["at"]*SR
print("speech: voice/music", R(voice*db(3), sel), R(music, sel), "| montage: music/nat", R(music, mo), R(nat, mo), "| opening: music/nat", R(music, op), R(nat, op))
