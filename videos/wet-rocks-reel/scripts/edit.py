"""edit.json + clips -> finished reel. usage: edit.py clips_dir both.flac(ch0 voice, ch1 room) music.wav fonts_dir out.mp4 [work_dir]"""
import json, os, subprocess, sys
import numpy as np
SR = 48000; CL, STEM, MUS, FONTS, OUT = sys.argv[1:6]; W = sys.argv[6] if len(sys.argv) > 6 else "."
E = json.load(open(os.path.join(os.path.dirname(__file__), "..", "edit.json"))); H = E["hook"]; hd = H["out"]-H["in"]; sl = H.get("slow")
if sl: hd += (sl[1]-sl[0])*(1/sl[2]-1)
def load(p, ch, af="anull"):
    r = subprocess.run(["ffmpeg","-v","error","-i",p,"-vn","-af",af,"-ac",str(ch),"-ar",str(SR),"-f","f32le","-"], stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(r, "<f4").reshape(-1, ch).astype(float)
def pipe(x, af):
    r = subprocess.run(["ffmpeg","-v","error","-f","f32le","-ar",str(SR),"-ac",str(x.shape[1]),"-i","-","-af",af,"-ar",str(SR),"-f","f32le","-"], input=x.astype("<f4").tobytes(), stdout=subprocess.PIPE, check=True).stdout
    y = np.frombuffer(r, "<f4").reshape(-1, x.shape[1]).astype(float); return np.vstack([y, np.zeros((max(0, len(x)-len(y)), x.shape[1]))])[:len(x)]
# ---- timeline: source time -> output time
o = hd; segs = []
for a, b in E["talk"]: segs.append(("2628", a, b, o)); o += b-a
for s, a, b in E["end"]: segs.append((s, a, b, o)); o += b-a
D = o; N = int(D*SR)
def at(src, t):
    for s, a, b, q in segs:
        if s == src and a-.01 <= t <= b+.01: return q+t-a
    raise ValueError((src, t))
caps = [[[w, at(s, a), at(s, b)] for w, a, b in ph] for key, s in (("captions_talk","2628"),("captions_end","2632")) for ph in E[key]]
phr = sorted([(p[0][1], p[-1][2]) for p in caps] + [(at("2628", a), at("2628", b)) for a, b in E["uncaptioned_talk"]])
# ---- rounded titles, sides alternate
tags = [dict(text=x, a=.05+.4*k, b=hd, y=20+160*k, side=1-2*(k%2)) for k, x in enumerate(H["title"])]
for k, (x, a, b) in enumerate(E.get("tags_talk", [])): num, x = x.split(". ", 1); tags.append(dict(text=x, num=num, a=at("2628", a), b=at("2628", b), y=90, side=1-2*(k%2)))
tags += [dict(text=x, a=at("2632", a), b=at("2632", b), y=70+160*r, side=1-2*(r%2)) for x, a, b, r in E.get("tags_end", [])]
# ---- audio
both = load(STEM, 2); end = load(f"{CL}/2632.mp4", 1, "highpass=f=95,afftdn=nr=14:nf=-48"); voice = np.zeros((N, 1))
for s, a, b, q in segs:
    x = (both[:, :1] + .35*both[:, 1:] if s == "2628" else end)[int(a*SR):int(b*SR)].copy(); f = int(.012*SR)
    x[:f] *= np.linspace(0, 1, f)[:, None]; x[-f:] *= np.linspace(1, 0, f)[:, None]; i = int(q*SR); voice[i:i+len(x)] += x[:N-i]
voice = pipe(voice, "highpass=f=95,afftdn=nr=8:nf=-52"); g = []
for a, b in phr:                                   # level every phrase alike
    s = voice[int(a*SR):int(b*SR), 0]; f = np.sqrt((s[:len(s)//2400*2400].reshape(-1, 2400)**2).mean(1))
    r = np.sqrt((f[f > np.percentile(f, 40)]**2).mean()); k = min(-19-20*np.log10(r+1e-9), 27); g += [(a, k), (b, k)]
t = np.arange(N)/SR; gain = 10**(np.interp(t, *zip(*g))/20)
def smooth(m, k):
    n = len(m)+len(k)-1; L = 1 << (n-1).bit_length(); y = np.fft.irfft(np.fft.rfft(m, L)*np.fft.rfft(k/k.sum(), L), L); o = (len(k)-1)//2; return y[o:o+len(m)]
def mask(lo, pre, post, sm):
    m = np.full(N, lo)
    for a, b in phr: m[int(max(0, a-pre)*SR):int((b+post)*SR)] = 1
    k = np.hanning(int(sm*SR)); return smooth(m, k)[:, None]
voice = voice*gain[:, None]*mask(.1, .12, .25, .12)
voice = pipe(voice, "acompressor=threshold=-22dB:ratio=3:attack=6:release=120:makeup=1,equalizer=f=250:t=q:w=1:g=-2.5,equalizer=f=3200:t=q:w=1:g=3,deesser=i=0.25,alimiter=limit=0.7:level=false")
db = lambda x: 10**(x/20); sp = mask(0., .15, .2, .35); m = load(MUS, 2)[:N]; m = np.vstack([m, np.zeros((N-len(m), 2))])
m = pipe(m*(db(-6)*(1-sp)+db(-22)*sp), "equalizer=f=2200:t=q:w=0.9:g=-4")
ride = np.zeros((N, 1)); x = load(f"{CL}/{H['src']}.mp4", 1, "highpass=f=120")[int(H["in"]*SR):int((H["in"]+hd)*SR)]; x *= .08/np.sqrt((x**2).mean()); f = int(.1*SR)
x[-f:] *= np.linspace(1, 0, f)[:, None]; ride[:len(x)] = x
rng = np.random.default_rng(5); wh = np.zeros((N, 1)); L = int(.42*SR); u = np.arange(L)/L   # soft synthesized whoosh under each title
for q in tags:
    n = rng.standard_normal(L); lo = np.convolve(n, np.ones(40)/40, "same"); hi = n-np.convolve(n, np.ones(8)/8, "same")
    w = (lo*4*(1-u)+hi*.5*u)*np.sin(np.pi*u**.7)**2; i = int(max(0, q["a"]-.05)*SR); w = w[:N-i]; wh[i:i+len(w), 0] += w/np.sqrt((w**2).mean())*.03
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","2","-i","-","-af","loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,volume=1.4dB,alimiter=limit=0.82:level=false",f"{W}/mix.wav"], input=(voice*db(3)+m+ride+wh).astype("<f4").tobytes(), check=True)
sel = sp[:, 0] > .9; R = lambda x: 20*np.log10(np.sqrt((x[sel]**2).mean())); print("duration", round(D, 2), "voice/music dB", round(R(voice*db(3)), 1), round(R(m), 1))
# ---- titles and captions, drawn alike (purple pill, white letters)
words = []
for i, ph in enumerate(caps):
    stop = min(ph[-1][2]+.3, caps[i+1][0][1] if i+1 < len(caps) else D)
    for j, (w, a, b) in enumerate(ph): words.append(dict(words=[q[0] for q in ph], on=j, a=a, b=ph[j+1][1] if j+1 < len(ph) else stop))
json.dump(dict(tags=tags, words=words), open(f"{W}/tags.json", "w"))
subprocess.run(["node", os.path.join(os.path.dirname(__file__), "titles.js"), f"{W}/tags.json", f"{W}/titles", str(D), FONTS], check=True)
if sl:                                             # hook with its peak in slow motion
    a, b, r = sl; seg = lambda i, u, v, x: f"[0:v]trim={u}:{v},setpts=(PTS-STARTPTS)/{x}{',minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:vsbmc=1' if x < 1 else ''},fps=30[s{i}]"
    subprocess.run(["ffmpeg","-v","error","-y","-i",f"{CL}/{H['src']}.mp4","-filter_complex",";".join([seg(0,H["in"],a,1),seg(1,a,b,r),seg(2,b,H["out"]+.4,1)])+";[s0][s1][s2]concat=n=3:v=1[v]","-map","[v]","-an","-c:v","libx264","-crf","14","-preset","veryfast",f"{W}/hook.mp4"], check=True)
# ---- picture: list of (clip, source in, output start, zoom, focus y)
ov = [(at("2628", a), at("2628", b), s, c, z) for s, a, b, c, z in E["overlay"]]; cut = [(0, "hook", 0, 1.0) if sl else (0, H["src"], H["in"], 1.0)]
faces = [(at("2628", a), a, z) for a, z in E["face"]]
pts = sorted({hd} | {x[0] for x in faces} | {x[0] for x in ov} | {x[1] for x in ov} | {q for s, a, b, q in segs if s == "2632"})
for p in pts:
    v = next((x for x in ov if x[0]-1e-6 <= p < x[1]-1e-6), None); e = next((x for x in segs if x[0] == "2632" and x[3]-1e-6 <= p < x[3]+x[2]-x[1]-1e-6), None)
    if v: cut.append((p, v[2], v[3]+p-v[0], v[4]))
    elif e: cut.append((p, e[0], e[1]+p-e[3], 1.0))
    else:
        z = [x for x in faces if x[0] <= p+1e-6][-1][2]; s = [x for x in segs if x[3] <= p+1e-6][-1]; cut.append((p, "2628", s[1]+p-s[3], z))
F = lambda x: round(x*30); inp, fc = [], []
for i, (p, s, a, z) in enumerate(cut):
    n = (F(cut[i+1][0]) if i+1 < len(cut) else F(D))-F(p); w, h = round(1080*z/2)*2, round(1920*z/2)*2; fx = .38 if s == "2628" else .5
    inp += ["-ss", f"{a:.3f}", "-t", f"{n/30+.3:.3f}", "-i", f"{W if s == 'hook' else CL}/{s}.mp4"]
    fc.append(f"[{i}:v]fps=30,scale={w}:{h}:flags=lanczos,crop=1080:1920:(iw-1080)*{fx}:(ih-1920)*.5,setsar=1,trim=end_frame={n},setpts=PTS-STARTPTS[v{i}]"); print(f"{p:6.2f} {s} from {a:.2f} x{z}")
fc.append("".join(f"[v{i}]" for i in range(len(cut)))+f"concat=n={len(cut)}:v=1[b];[b][{len(cut)+1}:v]overlay=0:150:eof_action=pass[c];[c][{len(cut)+2}:v]overlay=0:1210:eof_action=pass[v]")
subprocess.run(["ffmpeg","-v","error","-y",*inp,"-i",f"{W}/mix.wav","-framerate","30","-i",f"{W}/titles/%05d.png","-framerate","30","-i",f"{W}/titles/c%05d.png","-filter_complex",";".join(fc),"-map","[v]","-map",f"{len(cut)}:a","-c:v","libx264","-preset","veryfast","-crf","21","-maxrate","8500k","-bufsize","17M","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-ar","48000","-movflags","+faststart",OUT], check=True)
