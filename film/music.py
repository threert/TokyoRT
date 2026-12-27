# python3 film/music.py <out.wav>: the film's music, written and played here from nothing but sines, saws and noise, so
# that nobody else has a right in it. 112.5 beats a minute: a beat is 32 frames of the film at 60 a second, a bar 128.
import sys
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR, BEAT, BARS = 48000, 32 / 60, 42
BAR, N = 4 * BEAT, int((BARS * 4 * BEAT + 3) * SR)
rng = np.random.default_rng(7)
bus = {k: np.zeros((2, N)) for k in ("keys", "pad", "bass", "drums", "kick", "pluck", "lead", "fx")}
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
NAMES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
def note(s): return NAMES[s[0]] + (1 if "#" in s else -1 if "b" in s else 0) + 12 * (int(s[-1]) + 1)
def add(to, at, x, gain=1.0, pan=0.0):
    i = int(at * SR); x = np.atleast_2d(x); n = min(x.shape[1], N - i)
    if n <= 0 or i < 0: return
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    if x.shape[0] == 1: bus[to][0, i:i + n] += x[0, :n] * gain * l * 1.41; bus[to][1, i:i + n] += x[0, :n] * gain * r * 1.41
    else: bus[to][:, i:i + n] += x[:, :n] * gain
def T(d): return np.arange(int(d * SR)) / SR
def env(t, d, a=0.005, r=0.08): return np.minimum(1, t / a) * np.clip((d - t) / r, 0, 1)
def low(x, f, order=2): return sosfilt(butter(order, min(f, SR * 0.45), "low", fs=SR, output="sos"), x)
def high(x, f, order=2): return sosfilt(butter(order, f, "high", fs=SR, output="sos"), x)
def band(x, a, b, order=2): return sosfilt(butter(order, [a, b], "band", fs=SR, output="sos"), x)
def saw(f, t, phase=0.0):
    # Added up from sines: no harsh mirror tones.
    k = np.arange(1, max(2, min(60, int(15000 / f)))); p = 2 * np.pi * (f * t + phase); out = np.zeros_like(t)
    for h in k: out += np.sin(h * p) / h * (0.985 ** h)
    return out * 0.6

def epiano(n, d, v=0.7):
    f, t = hz(n), T(d + 0.5); tine = np.sin(2 * np.pi * f * 14 * t) * np.exp(-t * 9) * 0.35 * v; body = np.sin(2 * np.pi * f * t) * np.exp(-t * 1.6)
    x = np.sin(2 * np.pi * f * t + (1.5 * v * np.exp(-t * 3.2) + 0.25) * body + tine) * np.exp(-t * 1.25) * env(t, d + 0.5, 0.003, 0.45); trem = 0.16 * np.sin(2 * np.pi * 4.7 * t)
    return np.stack([x * (1 + trem), x * (1 - trem)]) * v
def pad(notes, d, bright=1800):
    t = T(d + 1.2); out = np.zeros((2, t.size))
    for n in notes:
        for k, c in enumerate((-9, -4, 0, 5, 10)):
            f = hz(n) * 2 ** (c / 1200); s = saw(f, t + 0.0009 * np.sin(2 * np.pi * (0.23 + 0.07 * k) * t), rng.random()); out[k % 2] += s; out[1 - k % 2] += s * 0.45
    e = np.clip(t / 0.5, 0, 1) ** 1.5 * np.clip((d + 1.2 - t) / 1.2, 0, 1); return np.stack([low(o, bright) for o in out]) * e * 0.05
def bass(n, d, v=1.0, snap=1.0):
    f, t = hz(n), T(d + 0.06); s = saw(f, t); wah = np.exp(-t * 11) * snap; x = low(s, 320) * (1 - wah) + low(s, 1900) * wah * 0.9 + np.sin(2 * np.pi * f * t) * 0.75
    return np.tanh(x * 1.5) * env(t, d + 0.06, 0.004, 0.05) * v * 0.5
def pluck(n, d=1.8, v=1.0):
    # A plucked string: a burst of noise that goes round in a loop as long as the string.
    f = hz(n); p = int(SR / f); m = int(d * SR); burst = low(rng.uniform(-1, 1, p), 6500) * v; x = np.zeros(m); x[:p] = burst
    x = lfilter([1], np.r_[1, np.zeros(p - 1), -0.4985, -0.4985], x); t = T(d)[:m]; return high(x, 160) * env(t, d, 0.0008, 0.3) * 0.55
def lead(n, d, v=1.0, slide=None):
    t = T(d + 0.18); f0 = hz(n); vib = 1 + 0.0055 * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - 0.22) / 0.3, 0, 1); f = f0 * vib
    if slide is not None: f = f * (hz(slide) / f0) ** np.exp(-t * 38)
    ph = np.cumsum(f) / SR; k = range(1, max(2, min(26, int(12000 / f0)))); x = sum(np.sin(2 * np.pi * h * ph) / h * np.exp(-0.1 * h) * (1 if h % 2 else 0.55) for h in k); y = sum(np.sin(2 * np.pi * h * ph * 1.0045) / h * np.exp(-0.12 * h) for h in k)
    e = env(t, d + 0.18, 0.02, 0.16) * (0.75 + 0.25 * np.exp(-t * 3)); return np.stack([x + 0.5 * y, 0.5 * x + y]) * e * v * 0.22

def kick(v=1.0): t = T(0.42); return np.tanh((np.sin(2 * np.pi * (48 * t + 30 * (1 - np.exp(-t * 32)) / 8)) * np.exp(-t * 8.5) + high(rng.normal(size=t.size), 2500) * np.exp(-t * 260) * 0.25) * 1.7) * v * 0.85
def snare(v=1.0):
    t = T(0.34); n = rng.normal(size=t.size); clap = sum(np.exp(-np.maximum(t - o, 0) * 210) * (t >= o) for o in (0, 0.011, 0.023)) * 0.35
    return (band(n, 900, 8500) * (np.exp(-t * 17) * 0.55 + clap * 0.5) + np.sin(2 * np.pi * (185 * t + 6 * (1 - np.exp(-t * 60)) / 6)) * np.exp(-t * 24) * 0.7) * v * 0.62
def hat(v=1.0, d=0.05): t = T(d * 5); return high(rng.normal(size=t.size), 7800, 4) * np.exp(-t / d) * v * 0.26
def crash(v=1.0): t = T(3.2); n = rng.normal(size=(2, t.size)); return np.stack([high(x, 4200) for x in n]) * np.exp(-t * 1.5) * v * 0.2
def tom(f, v=1.0): t = T(0.4); return np.sin(2 * np.pi * (f * t + f * 0.12 * (1 - np.exp(-t * 20)) / 2)) * np.exp(-t * 9) * v * 0.6
def riser(d): t = T(d); n = rng.normal(size=t.size); out = np.zeros_like(t); k = 24; w = t.size // k
def sweep(d, up=True):
    t = T(d); n = rng.normal(size=(2, t.size)); out = np.zeros_like(n); steps = 40; w = t.size // steps + 1
    for i in range(steps):
        a, b = i * w, min((i + 1) * w, t.size); q = (i + 0.5) / steps; q = q if up else 1 - q; lo = max(0, a - 2000); f = 300 * 24 ** q
        for c in (0, 1): out[c, a:b] = band(n[c, lo:b], f * 0.6, min(f * 1.6, 18000))[a - lo:]
    return out * ((t / d) ** 2 if up else (1 - t / d) ** 2) * 0.35

CH = { # bass, then the chord
    "F": ("F2", "A3 C4 E4 G4"), "G": ("G2", "B3 D4 E4 A4"), "Em": ("E2", "G3 B3 D4 G4"), "Am": ("A2", "G3 C4 E4 B4"), "Dm": ("D2", "F3 A3 C4 E4"), "Gs": ("G2", "F3 A3 C4 D4"), "C": ("C2", "G3 B3 D4 E4"), "E7": ("E2", "G#3 D4 F4 B4"), "Fm": ("F2", "Ab3 C4 D4 G4"), "AmG": ("G2", "G3 C4 E4 A4") }
A, B = "F G Em Am Dm Gs C E7".split(), "F G Em Am F G Am AmG".split()
SONG = "F F Am Am F G Am Gs".split() + A + B[:4] + "F Em Dm Dm Fm Fm Gs Gs".split() + B + "F G Em Am Dm Gs".split()
SONG = (SONG + ["C"] * BARS)[:BARS]
# intro 0-7 | day 8-19 | rain 20-23 | the sun goes down 24-27 | night 28-41
at = lambda bar, beat=0.0: (bar * 4 + beat) * BEAT
swing = lambda b: b + (0.045 if abs(b * 2 % 1 - 0.5) < 1e-6 else 0)
MOTIF = [(0, "E5"), (0.75, "D5"), (1.5, "C5"), (2.25, "A4"), (3, "C5"), (3.5, "D5")]; MOTIF2 = [(0, "E5"), (0.75, "G5"), (1.5, "A5"), (2.5, "E5"), (3.25, "D5")]
MELODY = [[(0, 1.5, "E5"), (1.5, .5, "D5"), (2, 1, "C5"), (3, 1, "A4")], [(0, 1.5, "B4"), (1.5, 1.5, "D5"), (3, 1, "G5")], [(0, 1, "G5"), (1, 1, "E5"), (2, .5, "D5"), (2.5, 1.5, "E5")], [(0, .5, "C5"), (.5, 2, "A4"), (3, .5, "C5"), (3.5, .5, "D5")],
          [(0, 1.5, "E5"), (1.5, .5, "D5"), (2, 1, "C5"), (3, 1, "E5")], [(0, 1.5, "G5"), (1.5, .5, "A5"), (2, 1, "G5"), (3, 1, "D5")], [(0, 2, "E5"), (2, .5, "C5"), (2.5, .5, "D5"), (3, 1, "E5")], [(0, 3, "A5"), (3, .5, "G5"), (3.5, .5, "E5")]]
kicks = []
for bar in range(BARS):
    root, notes = CH[SONG[bar]]; chord = [note(x) for x in notes.split()]; b0 = note(root); part = "intro" if bar < 8 else "day" if bar < 20 else "rain" if bar < 24 else "dusk" if bar < 28 else "night" if bar < 40 else "end"
    # ---- pad, everywhere
    bright = {"intro": 700 + 130 * bar, "day": 1500, "rain": 900, "dusk": 900 + 600 * (bar - 24), "night": 2400, "end": 1500}[part]; add("pad", at(bar), pad([b0 + 12] + chord, BAR, bright), {"intro": 1.0, "rain": 1.1, "dusk": 1.0}.get(part, 0.75))
    # ---- electric piano
    if part in ("intro", "rain"):
        for k, n in enumerate([chord[0], chord[1], chord[2], chord[3], chord[2] + 12, chord[3], chord[2], chord[1]]): add("keys", at(bar, k * 0.5), epiano(n + (12 if part == "rain" else 0), 0.9, 0.5 if k % 2 else 0.62), 0.32)
    elif part != "end":
        for beat, d in ((0, 0.9), (1.5, 0.35), (2.5, 0.6), (3.5, 0.3)):
            for k, n in enumerate(chord): add("keys", at(bar, swing(beat)) + 0.006 * k, epiano(n, d * BEAT * 1.4, 0.78 if beat == 0 else 0.62), 0.27)
    else:
        for k, n in enumerate(chord + [chord[1] + 12]): add("keys", at(bar) + 0.05 * k, epiano(n, 3.5, 0.6), 0.34)
    # ---- plucked string
    if part == "intro" and bar >= 2 or part == "rain" or part == "day" and bar % 4 in (3,) or part == "end" and bar == 40:
        for beat, n in (MOTIF2 if bar % 2 else MOTIF): add("pluck", at(bar, beat), pluck(note(n) + (0 if part != "rain" else 0), 2.0, 0.9), 0.5, 0.25 if beat % 1 else -0.25)
    # ---- bass
    if part in ("day", "night"):
        for beat, d, o, v in ((0, 0.7, 0, 1), (0.75, 0.2, 12, 0.7), (1.5, 0.45, 0, 0.9), (2, 0.4, 7, 0.8), (2.5, 0.45, 12, 0.85), (3, 0.3, 0, 0.8), (3.5, 0.4, 10 if SONG[bar] not in ("F", "C") else 12, 0.8)): add("bass", at(bar, swing(beat)), bass(b0 + (0 if b0 >= 40 else 12) - 0 + o - (12 if b0 + o > 52 else 0), d * BEAT, v), 0.8)
    elif part == "dusk" or bar in (6, 7):
        for k in range(8): add("bass", at(bar, k * 0.5), bass(b0 if b0 >= 40 else b0 + 12, 0.36 * BEAT, 0.55 + 0.05 * (bar % 4), 0.5), 0.75)
    elif part in ("rain", "end"): add("bass", at(bar), bass(b0 if b0 >= 40 else b0 + 12, BAR * 0.9, 0.7, 0.2), 0.7)
    # ---- drums
    if part in ("day", "night"):
        last = bar in (19, 35, 39)
        for beat in ((0, 1.75, 2) if part == "day" else (0, 1, 2, 3)) + ((3.5,) if bar % 2 else ()): kicks.append(at(bar, beat)); add("kick", at(bar, beat), kick(1 if beat % 1 == 0 else 0.75))
        for beat in (1, 3): add("drums", at(bar, beat), snare(1.0))
        for k in range(16):
            if last and k >= 12: continue
            add("drums", at(bar, k / 4 + (0.02 if k % 2 else 0)), hat((0.95 if k % 4 == 2 else 0.5 if k % 2 == 0 else 0.32) * rng.uniform(0.85, 1.1), 0.035 if k % 4 != 2 or part == "day" else 0.11), 1, 0.2)
        if last:
            for k, f in enumerate((210, 180, 150, 110)): add("drums", at(bar, 3 + k / 4), tom(f), 0.8, -0.5 + 0.33 * k)
        if bar % 4 == 3 and not last: add("drums", at(bar, 3.75), snare(0.45))
        if part == "night":
            for k in range(8): add("drums", at(bar, k / 2 + 0.25), hat(0.35, 0.02), 1, -0.45)
    if part == "dusk":
        n = {24: 4, 25: 4, 26: 8, 27: 16}[bar]
        for k in range(n): add("drums", at(bar, k * 4 / n), snare(0.22 + 0.5 * ((bar - 24) + k / n) / 4), 1)
        if bar < 27:
            for beat in range(4): kicks.append(at(bar, beat)); add("kick", at(bar, beat), kick(0.7))
    if part == "rain":
        for beat in (0, 2.5): kicks.append(at(bar, beat)); add("kick", at(bar, beat), kick(0.55))
        add("drums", at(bar, 2), snare(0.4))
    if bar in (8, 16, 28, 36, 40): add("fx", at(bar), crash(1.1 if bar == 28 else 0.8))
    # ---- the tune
    if part == "night" or bar in (16, 17, 18, 19):
        m = MELODY[(bar - 28) % 8 if part == "night" else bar - 16]; before = None
        for beat, d, n in m: add("lead", at(bar, beat), lead(note(n), d * BEAT * 0.94, 0.85 if part == "night" else 0.62, before), 1); before = note(n)
        if part == "night" and bar >= 36:
            for beat, d, n in m: add("lead", at(bar, beat), lead(note(n) + 12 if note(n) < 76 else note(n), d * BEAT * 0.9, 0.35), 1)
add("lead", at(40), lead(note("E5"), 3.6, 0.6), 1); add("fx", at(6), sweep(2 * BAR), 0.5); add("fx", at(24), sweep(4 * BAR), 1.0); add("fx", at(20), sweep(BAR * 1.5, False), 0.5)
# Rain, while it rains in the picture.
t = T(4.6 * BAR); drops = np.stack([band(rng.normal(size=t.size), 1200, 9000) for _ in range(2)]) * 0.035 + np.stack([high(rng.normal(size=t.size) * (rng.random(t.size) < 0.0016), 1500) for _ in range(2)]) * 0.5
add("fx", at(19.7), drops * np.clip(t / 1.2, 0, 1) * np.clip((t[-1] - t) / 1.6, 0, 1), 0.7)

# ---- the room, echoes, and the kick that everything makes way for
def reverb(x, secs, gain):
    n = int(secs * 2.2 * SR); tt = np.arange(n) / SR; ir = rng.normal(size=(2, n)) * np.exp(-6.9 * tt / secs); ir = np.stack([high(low(i, 6200), 220) for i in ir]); ir[:, :int(0.018 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(1, keepdims=True)); return np.stack([fftconvolve(x[c], ir[c])[:N] for c in (0, 1)]) * gain
def echo(x, beats, back, gain):
    d = int(beats * BEAT * SR); out = np.zeros_like(x); y = low(x, 3800)
    for k in range(1, 6): out[:, k * d:] += (y[::-1] if k % 2 else y)[:, :N - k * d] * back ** (k - 1)
    return out * gain
duck = np.ones(N); hole = 1 - 0.55 * np.exp(-T(0.4) * 9) * np.minimum(1, T(0.4) / 0.004 + 0.2)
for k in kicks: i = int(k * SR); n = min(hole.size, N - i); duck[i:i + n] = np.minimum(duck[i:i + n], hole[:n])
bus["lead"] += echo(bus["lead"], 0.75, 0.42, 0.34); bus["pluck"] += echo(bus["pluck"], 0.75, 0.45, 0.4)
bus["pad"] = np.stack([high(x, 260) for x in bus["pad"]]); bus["keys"] = np.stack([high(x, 170) for x in bus["keys"]])
wet = reverb(bus["pad"] * 0.5 + bus["keys"] * 0.35 + bus["pluck"] * 0.55 + bus["lead"] * 0.42 + bus["fx"] * 0.25, 2.6, 0.55) + reverb(bus["drums"] * 0.22, 1.1, 0.5)
mix = (bus["pad"] * 1.5 + bus["keys"] * 1.25 + wet) * duck + bus["bass"] * (0.35 + 0.65 * duck) * 0.62 + bus["kick"] * 0.72 + bus["drums"] * 0.75 + bus["pluck"] * 0.95 + bus["lead"] * 1.05 * (0.55 + 0.45 * duck) + bus["fx"] * 0.8
end = np.arange(N) / SR; mix = np.stack([high(m, 28) + 0.55 * high(m, 3500, 1) - 0.22 * band(m, 160, 420, 1) for m in mix]) * np.clip((N / SR - 0.2 - end) / 2.6, 0, 1)
# How loud each part is: quiet at first, back for the rain, all of it for the night.
mix = mix * np.interp(end, [0, at(4), at(7.9), at(8), at(19.9), at(20.2), at(23.9), at(24), at(27.9), at(28), at(40), at(41)], [0.34, 0.5, 0.6, 0.8, 0.84, 0.5, 0.52, 0.55, 0.85, 1, 1, 0.8])
peak = np.percentile(np.abs(mix), 99.7); mix = np.tanh(mix / peak * 0.82) * 0.93
import wave
with wave.open(sys.argv[1], "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix.T, -1, 1) * 32767).astype("<i2").tobytes())
for a, b, name in ((0, 8, "intro"), (8, 20, "day"), (20, 24, "rain"), (24, 28, "dusk"), (28, 40, "night"), (40, 42, "end")): s = mix[:, int(at(a) * SR):int(at(b) * SR)]; print(f"{name:6} {at(a):5.1f} s  rms {20 * np.log10(np.sqrt((s ** 2).mean()) + 1e-9):.1f} dB  peak {np.abs(s).max():.2f}")

s = mix[:, int(at(28) * SR):int(at(40) * SR)].mean(0); F = np.abs(np.fft.rfft(s)) ** 2; q = np.fft.rfftfreq(s.size, 1 / SR); print("night, by octave from 40 Hz:", " ".join(f"{10 * np.log10(F[(q >= f) & (q < 2 * f)].sum() / F.sum()):.0f}" for f in 40 * 2.0 ** np.arange(9)))
