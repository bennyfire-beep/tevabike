---
name: tevabike-reel
description: Edit raw riding footage into a finished Teva Bike Instagram Reel / TikTok / Short — 9:16, Hebrew RTL captions in the brand font, logo, hook title, music, loudness and platform check. Use when Benny gives video clips (mp4/mov) or asks for a ריל / רילס / סרטון לאינסטגרם / טיקטוק / שורטס for Teva Bike (camp, event, trip, shop product, club). For a fully designed motion-graphics promo with no real footage, use /hyperframes instead.
argument-hint: "<clips or folder> <what the reel is for, e.g. 'promo for Hanukkah Misgav camp, link in bio'>"
---

# Teva Bike reel

Turns real footage into a ready-to-post vertical reel with one consistent look.
The cutting, captions, loudness and export are done by **ffmpeg-skill**
(`~/.claude/skills/ffmpeg-skill`, scripts in `$FF/scripts`). This skill adds the
brand, the reel structure and the Hebrew rules. Read ffmpeg-skill's `SKILL.md`
when you need a tool this file doesn't name.

```
FF=~/.claude/skills/ffmpeg-skill
B=<repo>/.claude/skills/tevabike-reel/brand     # brand.json, Heebo-ExtraBold.ttf, logo.png, logo-reel.png
```

## Step 0 — setup (once per machine / cloud session)

1. ffmpeg-skill present? If not: `npx ffmpeg-skill` (installs to `~/.claude/skills`).
   Then `python3 $FF/scripts/... ` works; `npx ffmpeg-skill doctor` checks the machine.
2. Register the brand font with fontconfig, or captions fall back to another face:
   ```
   mkdir -p ~/.local/share/fonts && cp $B/Heebo-ExtraBold.ttf ~/.local/share/fonts/ && fc-cache -f
   fc-list | grep "Heebo TevaBike"     # must print a line
   ```
3. Work in a folder **outside the repo** (scratchpad, or `~/reels/<name>/`).
   Raw footage and renders never get committed to the website repo.

## Step 1 — brief (ask once, in Hebrew, only what's missing)

- What it's for (camp / event / trip / product / club vibe) and the **one message**.
- CTA: usually "הרשמה בלינק בביו" or "לפרטים: tevabike.com/<slug>". Take dates,
  prices and links from the matching `lib/<feature>.ts` — never invent them.
- Length: default **15–30 s**. Platform: Reels by default (`all` = Reels + TikTok + Shorts).
- Music: a track Benny supplies, or none. Don't pull copyrighted music from the web.
- Faces of kids: the footage is of minors. Use only clips Benny supplied for this
  purpose; never add face close-ups he didn't pick, never fetch photos of riders.

## Step 2 — look before cutting

```
python3 $FF/scripts/probe.py clips/*.mp4 --compact          # sizes, fps, HDR, rotation
python3 $FF/scripts/look.py clip.mp4 --tiles                # contact sheet; LOOK at it
python3 $FF/scripts/scenes.py clip.mp4 --highlights 6 --target 20 --edl picks.txt   # long clips
```
iPhone footage is often HDR → `color.py clip.mov --to-sdr` first, or the colours wash out.
Shaky GoPro → `stabilize.py`. Pick the best moments yourself from the sheets
(jumps, drops, airbag landings, the group riding together, big smiles).

## Step 3 — the reel structure

| Part | Time | What |
|---|---|---|
| Hook | 0–2 s | The single most dramatic shot (jump/drop/airbag), **no slow intro**. Hook title over it (`--title`), 2–5 words |
| Body | 2 s – end-4 s | 4–8 shots, **1–3 s each**, cut on the music beat if there is music (`scenes.py track --beats` → `cut.py --snap beats`). Variety: wide → close → action |
| CTA | last 3–4 s | Calm/held shot or logo end card + CTA caption |

Cut and join: `cut.py --segments` per clip, `join.py` to assemble (short
crossfades only, ≤0.3 s; mostly hard cuts). Speed ramps (`speedramp.py`) on
1–2 jumps max — slow-mo at the peak of the air time.

## Step 4 — captions (Hebrew)

- On-screen text is Hebrew, short, punchy: ≤ 6 words per cue, max 2 lines.
- **Riding footage with no speech** → write an SRT by hand (the hook line, 2–3
  message lines, the CTA). Standard SRT, UTF-8:
  ```
  1
  00:00:00,000 --> 00:00:02,500
  הסינגל הכי טכני בגליל
  ```
  Pass it as `--srt` (a file with `-->` timing lines is an SRT, not a `--cues` file).
- **Someone talking to camera** → transcribe: `caption.py in.mp4 --transcribe --lang he --engine faster-whisper --model small`.
  Needs the Whisper model download from huggingface.co. In the cloud session it
  is blocked by the network policy; then transcribe with the ElevenLabs
  connector (`creative_transcribe_audio`) or `npx hyperframes transcribe`, and
  **always have Benny proofread Hebrew transcripts** (names, places, slang).
- RTL is handled by libass (this ffmpeg has libfribidi + libharfbuzz). Hebrew
  goes in captions, not in `overlay.py --text`, on any machine you haven't checked.

## Step 5 — render

One command does frame → captions → hook title → logo → loudness → export → check:
```
python3 $FF/scripts/render.py --template reels  edit.mp4 \
  --srt subs.srt --brand $B/brand.json --logo $B/logo-reel.png \
  --title "<hook title>" -o "<name>.mp4"
```
- `--template all` → Reels + TikTok + Shorts in one go (+ a pack summary).
- Horizontal source? The 9:16 crop keeps ~32 % of the picture: check the
  subject stays in frame, else `fit.py --aspect 9:16 --fit blur` before render,
  or crop by hand with `fit.py --rect`.
- Music under the clip: `audio.py edit.mp4 --music track.mp3 --fade-out 2` before render
  (`--duck` only when someone talks).
- Use `logo-reel.png` (340 px wide), not `logo.png` — the template places the logo at native size.

## Step 6 — verify, then hand over

1. Frames at the hook, mid and CTA:
   `ffmpeg -ss T -i out.mp4 -frames:v 1 -vf scale=360:-1 fT.png` and **look**:
   captions readable, not covering faces or the action, inside the safe area,
   correct Hebrew (not reversed), logo not cut.
2. The render ends with `check: OK for reels`. Anything else → fix, re-render
   (max 3 rounds), then report what's still off.
3. `report.py --after out.mp4 --before raw.mp4 --platform reels` for a multi-clip job.
4. Send Benny the file(s) with: length, which clips were used, the caption text,
   and a suggested Instagram caption (Hebrew, 2–3 lines, hashtags like
   #טבעבייק #רכיבתשטח #אופנייםהרים #גרביטי).
   Never post to Instagram/TikTok yourself — Benny posts.

## Brand (fixed — don't improvise)

| Token | Value |
|---|---|
| Dark ground / outline | `#0C1814` |
| Text | `#F5F2EE` (off-white) |
| Accent (karaoke highlight, CTA) | `#D4288A` (Teva Bike pink) |
| Font | Heebo ExtraBold (`brand/Heebo-ExtraBold.ttf`, family "Heebo TevaBike", OFL) |
| Logo | `brand/logo.png` (white TEVA + pink BIKE, transparent) — needs dark footage behind it |

Rugged MTB look: dark/earthy, real footage first, pink only as an accent.
No generic stock footage of other riders, no AI-generated riders presented as real ones.
