# usage: python3 build-v.py en|pt  -> ../deload-vertical-<lang>.mp4 (1080x1920, 30fps, h264+aac, narration over music)
import json, subprocess, sys
lang = sys.argv[1]; tl = json.load(open(f'tl-{lang}.json')); s, end = tl['TL'], tl['end']
inputs = ['-framerate', '30', '-i', f'frames-{lang}/f%04d.png', '-i', f'music-{lang}.wav'] + sum([['-i', f'vo2/{lang}{i}.mp3'] for i in range(1, 8)], [])
fc = [f'[1:a]volume=0.30,afade=t=out:st={end-1.2}:d=1.2[m]']
for i in range(7):
    ms = int(s[i] * 1000); fc.append(f'[{i+2}:a]volume=1.5,adelay={ms}|{ms}[v{i}]')
fc.append('[m]' + ''.join(f'[v{i}]' for i in range(7)) + f'amix=inputs=8:normalize=0,alimiter=limit=0.95,atrim=0:{end}[a]')
out = f'../deload-vertical-{lang}.mp4'
subprocess.run(['ffmpeg', '-y', *inputs, '-filter_complex', ';'.join(fc), '-map', '0:v', '-map', '[a]', '-t', str(end),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '160k', out], check=True)
print(out)
