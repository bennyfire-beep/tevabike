"""Event name over the opening jump, second line in purple; prints ASS lines to append. usage: make-title.py edit.json >> captions.ass"""
import json, sys
t = json.load(open(sys.argv[1])).get("title")
if t:
    a, b = t["text"]
    print(f"Dialogue: 1,0:00:{t['from']:05.2f},0:00:{t['to']:05.2f},W,,0,0,0,,{{\\an5\\pos(540,1400)\\fs150\\bord9\\fad(120,80)}}{a}\\N{{\\c&HFF6BB4&}}{b}")
