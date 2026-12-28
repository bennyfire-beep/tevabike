"""Rain-gear reel: cut list, purple Teva Bike captions, one encode.
usage: python3 build.py <raw footage dir> <work dir>   (needs numpy, scipy, noisereduce)"""
import glob, json, os, subprocess, sys
RAW, W = sys.argv[1], sys.argv[2]; os.makedirs(W, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 30
src = lambda n: glob.glob(f"{RAW}/*IMG_{n}.mp4")[0]
# picture: clip, in, duration, zoom, centre x, centre y (fractions of the frame)
V = [("2614", .80, 2.87, 1.0, .5, .5),
     ("2616", 2.42, 3.33, 1.40, .50, .46),
     ("2616", 6.45, 4.85, 1.35, .50, .50),
     ("2616", 11.42, 2.75, 1.35, .50, .52),
     ("2616", 14.17, 3.53, 1.55, .50, .50),
     ("2619", 15.75, 1.75, 1.0, .5, .5),
     ("2618", 4.85, 1.60, 1.0, .5, .5),
     ("2617", 3.57, .93, 1.0, .5, .5),
     ("2617", 4.50, 3.90, 1.25, .50, .50)]
V = [(c, a, round(d*FPS)/FPS, z, x, y) for c, a, d, z, x, y in V]
st = [0]
for v in V: st.append(st[-1] + v[2])
TOTAL = st[-1]
# captions: text, clip, in, out (source seconds), start of that sound in the edit
def cap(t, off, a, b): return (t, round(off+a, 3), round(off+b, 3))
o0, o1, o2, o3 = st[1]-2.42, st[1]-2.42, st[2]-6.45, st[3]-11.42
o5, o8 = st[5]-4.0, st[8]-4.5
C = [cap("יוצאים לרכוב בגשם?", o0, 0, 2.40),
     cap("כדאי שיהיה לכם", o1, 2.45, 3.42), cap("מעיל כזה", o1, 3.42, 4.45), cap("מעיל ווטרפרוף", o1, 4.5, 5.72),
     cap("רוצים לחזור יבשים?", o2, 6.5, 8.65), cap("כדאי שיהיה לכם", o2, 8.72, 9.68), cap("מכנס ווטרפרוף", o2, 9.68, 11.28),
     cap("ואם אתם רוצים", o3, 11.44, 12.36), cap("לחזור עם גרביים יבשות", o3, 12.36, 13.88),
     cap("כדאי שיהיה לכם", o3, 13.92, 15.0), cap("Five Ten ווטרפרוף", o3, 15.0, 16.42), cap("זה כמו מגף", o3, 16.5, 17.65),
     cap("מי שלא רוכב בחורף", o5, 4.04, 6.02), cap("לא ישתפר בקיץ", o5, 6.02, 7.33),
     cap("משגב תמיד רכיב בגשם", o8, 4.6, 6.58), cap("בואו לרכוב", o8, 6.62, 7.28), cap("ביער שגב", o8, 7.28, 8.38)]
OWN = [("2616", o0)]*4 + [("2616", o2)]*3 + [("2616", o3)]*5 + [("2620", o5)]*2 + [("2617", o8)]*3   # whose voice each caption is
json.dump({"captions": C, "starts": st}, open(f"{W}/plan.json", "w"), ensure_ascii=False)
subprocess.run(["node", f"{HERE}/captions.cjs", W], check=True)
cmd, f = ["ffmpeg", "-v", "error", "-y"], []
for c, a, d, *_ in V: cmd += ["-ss", str(a), "-t", str(d+.2), "-i", src(c)]
for i, (c, a, d, z, x, y) in enumerate(V):
    w, h = round(720/z/2)*2, round(1280/z/2)*2
    X, Y = min(max(int(720*x-w/2), 0), 720-w), min(max(int(1280*y-h/2), 0), 1280-h)
    f.append(f"[{i}:v]fps={FPS},crop={w}:{h}:{X}:{Y},scale=1080:1920:flags=lanczos,unsharp=5:5:0.5,"
             f"eq=contrast=1.04:saturation=1.08,setsar=1,trim=end_frame={round(d*FPS)},setpts=PTS-STARTPTS[v{i}]")
f.append("".join(f"[v{i}]" for i in range(len(V))) + f"concat=n={len(V)}:v=1:a=0[b0]")
n = len(V); k = n
for i, (t, a, b) in enumerate(C):
    cmd += ["-i", f"{W}/cap{i}.png"]
    f.append(f"[b{i}][{k}:v]overlay=0:0:enable='gte(t,{a})*lt(t,{b})'[b{i+1}]"); k += 1
cmd += ["-loop", "1", "-t", str(TOTAL), "-i", f"{W}/logo.png"]
f.append(f"[{k}:v]format=rgba,fade=in:st={TOTAL-1.9}:d=0.25:alpha=1[lg];[b{len(C)}][lg]overlay=0:0:shortest=1,format=yuv420p[vout]"); k += 1
import audio
phr = {}
for (t, a, b), (c, off) in zip(C, OWN): phr.setdefault(c, []).append((a-off, b-off, a))
audio.mix(list(phr.items()), [("2614", .80, V[0][2], 0), ("2617", 3.57, V[7][2], st[7])], TOTAL, f"{W}/mix.wav", src)
cmd += ["-i", f"{W}/mix.wav"]
f.append(f"[{k}:a]loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000[aout]")
cmd += ["-filter_complex", ";".join(f), "-map", "[vout]", "-map", "[aout]", "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-maxrate", "10M", "-bufsize", "20M",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", f"{HERE}/renders/video.mp4"]
subprocess.run(cmd, check=True); print("total", TOTAL)
