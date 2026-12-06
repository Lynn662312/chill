"""Encode a record-demo.mjs capture into the final demo video.

python make-video.py <recDir> <voiceDir> <ffmpeg.exe> <out.mp4>

Frames (variable timing) -> constant 30 fps H.264, game scaled into a 1920x1080 frame with a caption band
underneath (step label + subtitle), narration clips placed at each scene's start time. Also writes <out>.srt.
"""
import json, os, re, subprocess, sys

rec, voice, ff, out = sys.argv[1:5]
frames = json.load(open(os.path.join(rec, 'frames.json')))
cues = json.load(open(os.path.join(rec, 'cues.json')))
t0 = frames[0]['t']
end_raw = max(frames[-1]['t'] - t0 + 0.5, max(c['start'] - t0 + c['dur'] for c in cues) + 1.0)

# Time remap: waiting periods (AI replies, scoring, office loads) outside the narration play at SPEED x.
SPEED = 3.0
waits_path = os.path.join(rec, 'waits.json')
waits = [(a - t0, b - t0) for a, b in json.load(open(waits_path))] if os.path.exists(waits_path) else []
spoken = [(c['start'] - t0 - 0.2, c['start'] - t0 + c['dur'] + 0.5) for c in cues]
fast = []
for a, b in sorted(waits):
    pieces = [(a + 0.3, b - 0.3)]          # keep a beat of real time at each end
    for sa, sb in spoken:
        pieces = [q for (pa, pb) in pieces for q in ((pa, min(pb, sa)), (max(pa, sb), pb)) if q[1] - q[0] > 0.6]
    fast += pieces
merged = []
for a, b in sorted(fast):
    if merged and a <= merged[-1][1]: merged[-1] = (merged[-1][0], max(merged[-1][1], b))
    else: merged.append((a, b))
def T(t):
    saved = 0.0
    for a, b in merged:
        if t <= a: break
        saved += (min(t, b) - a) * (1 - 1 / SPEED)
    return t - saved
end = T(end_raw)
print(f'sped up {len(merged)} waits: {end_raw:.1f}s -> {end:.1f}s')

# 1. Video timeline for the concat demuxer.
lst = os.path.join(rec, 'frames.txt')
with open(lst, 'w') as f:
    for i, fr in enumerate(frames):
        a = T(fr['t'] - t0)
        b = T(frames[i + 1]['t'] - t0) if i + 1 < len(frames) else end
        f.write(f"file 'frames/{fr['file']}'\nduration {max(b - a, 0.001):.4f}\n")
    f.write(f"file 'frames/{frames[-1]['file']}'\n")

# 2. Subtitles: sentence/clause chunks of at most ~84 characters, timed by length within each narration clip.
def chunks(text, dur, limit=84):
    parts = []
    # A full stop ends a sentence only before a space or the end (keeps "Three.js" whole).
    for sentence in re.findall(r'.+?[.!?:](?=\s|$)', text) or [text]:
        sentence = sentence.strip()
        pending = [sentence]
        while pending:
            piece = pending.pop(0)
            if len(piece) <= limit: parts.append(piece); continue
            # Break near the middle, preferring a comma, then "and"/"so"/"but", then any space.
            mid = len(piece) / 2
            commas = [m.end() for m in re.finditer(r', ', piece)]
            joins = [m.start() for m in re.finditer(r' (?:and|so|but|with|while) ', piece)]
            spaces = [m.start() for m in re.finditer(r' ', piece)]
            near = lambda xs: min(xs, key=lambda x: abs(x - mid)) if xs else None
            cut = next((c for c in (near(commas), near(joins)) if c is not None and abs(c - mid) < len(piece) * 0.3), near(spaces))
            pending[:0] = [piece[:cut].strip(), piece[cut:].strip()]
    merged = []
    for p in parts:
        if merged and len(merged[-1]) + len(p) < 60: merged[-1] += ' ' + p
        else: merged.append(p)
    total = sum(len(p) for p in merged)
    t, res = 0.0, []
    for p in merged:
        d = dur * len(p) / total
        res.append((t, t + d, p)); t += d
    return res

def ts(sec, srt=False):
    h, rem = divmod(max(sec, 0), 3600); m, s = divmod(rem, 60)
    return f"{int(h):02}:{int(m):02}:{s:06.3f}".replace('.', ',') if srt else f"{int(h)}:{int(m):02}:{s:05.2f}"

narr = {n['id']: n for n in json.load(open(os.path.join(os.path.dirname(__file__), 'narration.json'), encoding='utf-8'))}
ass = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1920", "PlayResY: 1080", "WrapStyle: 0", "",
       "[V4+ Styles]",
       "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
       "Style: Sub,Segoe UI,31,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,60,60,0,1",
       "Style: Step,Segoe UI Semibold,19,&H000B9EF5,&H000B9EF5,&H00000000,&H00000000,1,0,0,0,100,100,2.5,0,1,0,0,5,60,60,0,1",
       "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
srt, n = [], 1
for c in cues:
    start = T(c['start'] - t0)
    step = narr[c['id']]['step']
    if c['id'] not in ('intro', 'outro'):
        ass.append(f"Dialogue: 0,{ts(start)},{ts(start + c['dur'] + 0.4)},Step,,0,0,0,,{{\\pos(960,986)}}{step.upper()}")
    for a, b, text in chunks(narr[c['id']]['text'], c['dur']):
        ass.append(f"Dialogue: 0,{ts(start + a)},{ts(start + b)},Sub,,0,0,0,,{{\\pos(960,1034)}}{text}")
        srt += [str(n), f"{ts(start + a, True)} --> {ts(start + b, True)}", text, ""]; n += 1
open(os.path.join(rec, 'cues.ass'), 'w', encoding='utf-8').write('\n'.join(ass) + '\n')
open(os.path.splitext(out)[0] + '.srt', 'w', encoding='utf-8').write('\n'.join(srt))

# 3. Narration track and final encode.
args = [ff, '-hide_banner', '-y', '-f', 'concat', '-safe', '0', '-i', 'frames.txt']
filters, labels = [], []
for i, c in enumerate(cues):
    args += ['-i', os.path.join(voice, c['id'] + '.mp3')]
    ms = int(T(c['start'] - t0) * 1000) + 150
    filters.append(f"[{i + 1}:a]aresample=48000,adelay={ms}|{ms}[a{i}]"); labels.append(f"[a{i}]")
filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0:dropout_transition=0,apad,atrim=0:{end:.2f},loudnorm=I=-16:TP=-1.5[aout]")
filters.append("[0:v]scale=1708:960:flags=lanczos:in_range=pc:out_range=tv:out_color_matrix=bt709,setsar=1,pad=1920:1080:106:0:color=0x0c0a09,subtitles=cues.ass,format=yuv420p[vout]")
args += ['-filter_complex', ';'.join(filters), '-map', '[vout]', '-map', '[aout]', '-r', '30', '-fps_mode', 'cfr',
         '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
         '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart',
         '-t', f'{end:.2f}', os.path.abspath(out)]
subprocess.run(args, cwd=rec, check=True)
print('wrote', out, f'{end:.1f}s')
