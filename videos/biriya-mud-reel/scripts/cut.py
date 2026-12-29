"""edl.json -> silent 1080x1920 picture cut + the ride section's own sound. usage: cut.py edl.json clips_dir out.mp4 ride.wav"""
import glob, json, subprocess, sys
E = json.load(open(sys.argv[1])); V = E["video"]; FPS = 30; ins, f, au = [], [], []
for i, s in enumerate(V):
    end = V[i+1]["out"] if i+1 < len(V) else E["total"]
    n = round(end*FPS) - round(s["out"]*FPS); src = glob.glob(f"{sys.argv[2]}/*{s['clip']}*")[0]
    ins += ["-ss", str(s["in"]), "-t", str(n/FPS + .3), "-i", src]
    eq = f",eq={s['eq']}" if "eq" in s else ""
    f.append(f"[{i}:v]fps={FPS},scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920{eq},tpad=stop_mode=clone:stop=30,trim=end_frame={n},setpts=N/{FPS}/TB,setsar=1,format=yuv420p[v{i}]")
    a, b = E["ride_sound"]
    if a-.01 <= s["out"] < b-.01:
        d = n/FPS; f.append(f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=120,dynaudnorm=f=250:g=5:m=12,apad,atrim=0:{d},afade=t=in:d=0.03,afade=t=out:st={d-.03}:d=0.03[a{i}]"); au.append(f"[a{i}]")
f.append("".join(f"[v{i}]" for i in range(len(V))) + f"concat=n={len(V)}:v=1:a=0" + ("," + E["look"] if "look" in E else "") + "[v]"); f.append("".join(au) + f"concat=n={len(au)}:v=0:a=1[a]")
subprocess.run(["ffmpeg","-v","error","-y",*ins,"-filter_complex",";".join(f),"-map","[v]","-c:v","libx264","-preset","fast","-crf","14",sys.argv[3],"-map","[a]",sys.argv[4]], check=True)
