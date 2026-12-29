"""captions.json -> captions.ass: short RTL phrases, the spoken word lit in purple (#B46BFF). usage: make-captions.py captions.json out.ass"""
import json, sys
C = json.load(open(sys.argv[1])); t = lambda s: f"0:{int(s//60):02d}:{s%60:05.2f}"
out = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1080", "PlayResY: 1920", "WrapStyle: 0", "ScaledBorderAndShadow: yes", "", "[V4+ Styles]",
 "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding",
 "Style: W,Heebo Black,92,&H00FFFFFF,&H00FFFFFF,&H00101010,&H90000000,0,0,0,0,100,100,0,0,1,7,3,2,110,110,560,-1", "", "[Events]",
 "Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text"]
for i, ph in enumerate(C):
    nxt = C[i+1][0][1] if i+1 < len(C) else 99
    end = min(ph[-1][2] + .35, nxt)
    for k, (w, a, b) in enumerate(ph):
        b = ph[k+1][1] if k+1 < len(ph) else end
        txt = " ".join((r"{\c&HFF6BB4&}" if j == k else r"{\c&HFFFFFF&}") + x[0] for j, x in enumerate(ph))
        out.append(f"Dialogue: 0,{t(a)},{t(b)},W,,0,0,0,,{txt}")
open(sys.argv[2], "w").write("\n".join(out) + "\n")
