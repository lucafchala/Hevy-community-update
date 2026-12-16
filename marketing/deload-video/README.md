# Launch videos

- `deload-vertical-en.mp4`, `deload-vertical-pt.mp4`: 1080x1920 (vertical), ~38 s, narrated (ElevenLabs), real app on demo data.
- `brag.mp4`: the first landscape video (old UI, kept for reference).
- `discord-message.md`: copy for the Discord server (Português and English).

## Rebuild the vertical videos

The page `work/video-v.html` runs the real app in an iframe and is driven frame by frame, so the video always matches the UI.

```
npm start                                   # dev server on :8000
cd marketing/deload-video/work
python3 music-v.py 37.61 29.79 music-en.wav # total length, outro start (see tl-en.json)
CHROMIUM_PATH=/path/to/chromium node render-v.cjs en   # frames-en/ (takes a few minutes); writes tl-en.json
python3 build-v.py en                       # ../deload-vertical-en.mp4
```

Narration clips are in `work/vo2/` (`en1..en7.mp3`, `pt1..pt7.mp3`). Scene timing comes from their lengths. Synthetic demo data only.
