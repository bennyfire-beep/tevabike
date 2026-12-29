---
name: teva-reel-edit
description: Finish a Teva Bike talking reel (Hebrew captions, louder clean voice, less background noise, original music, b-roll laid over the talking). Use when the user sends a reel or riding clips to edit, caption, clean up or schedule.
---

# Teva Bike reel edit

Working example: `videos/berms-rain-reel/` (`render.sh`, `scripts/`, `captions.json`). Copy it for a new reel.

1. **Transcribe** with `ivrit-ai/whisper-large-v3-ct2` (faster-whisper, word timestamps). Hugging Face weights are blocked in this container; the Higgsfield `sandbox_exec` machine can run it. Give it riding words as `initial_prompt` (ברם, גריזי, גלגל קדמי, מבט החוצה) and compare a run without the prompt. Never guess an unclear phrase in a caption: leave it out and ask the user.
2. **Captions**: 2-5 words a phrase, Heebo Black, white with the spoken word in purple `#B46BFF` (the user's standing choice since 2026-12-29, for every video; never yellow), about 70% down the frame (clear of the app buttons). Times go in `captions.json`.
3. **Voice**: split with Higgsfield `separate_stems`, then `mix.py` levels every phrase, keeps little of the room, ducks the music. Target -14 LUFS, peak -1.5 dB. The `keep` curve and the opening `tyres` curve in `mix.py` are per video: reset them for each reel.
4. **Music**: `make-music.py` synthesizes it from scratch, no samples, so there is no third-party recording. Change key, tempo, riff and seed for each reel.
5. **B-roll overlay** (the user wants this whenever they explain something on camera): keep the voice running and cut the picture to riding footage exactly on the word it shows (e.g. "הגלגל האחורי מחליק" shows the rear wheel sliding). 1.5-3 s a shot, start on the talking face, return to it between shots, never cover the hook or the closing line. Mute the b-roll's own sound or keep it very low. Use only the user's footage; if a shot is missing, list what to film.
   **Ride / training reel (no explanation)**: keep it simple. Open on the user talking, lay only the fast riding shots over the voice, close on the user's reaction line. Plain cuts and captions only: no flashes, flashy transitions, or added titles and graphics. 30-40 s at most.
6. **Check**: transcribe the final mix again, view a contact sheet, then send the video. Schedule only after the user approves the edit.
7. **Posting times**: Metricool `getBestTimeToPostByNetwork` (Instagram, Facebook, TikTok) and vidIQ `best_time_to_post` (YouTube). Fetch fresh, in Asia/Jerusalem.
