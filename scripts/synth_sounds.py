#!/usr/bin/env python3
"""สร้างเสียงทั้งหมดของ Class+ ด้วยโค้ด (ต้นฉบับของโปรเจกต์เอง ไม่ใช้ไฟล์เสียงจากที่อื่น).

ใช้: python scripts/synth_sounds.py            (ต้องมี numpy และ ffmpeg ใน PATH)
ผลลัพธ์: public/sounds/**  — สุ่มด้วย seed คงที่ รันซ้ำได้เสียงเดิม
"""
import os
import subprocess
import wave

import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "sounds")
RNG = np.random.default_rng(0)


def silence(sec):
    return np.zeros(int(round(sec * SR)))


def t_of(sec):
    return np.arange(int(round(sec * SR))) / SR


def env(n, attack=0.005, release=0.05, decay=0.0):
    e = np.ones(n)
    a = min(n, int(attack * SR))
    r = min(n, int(release * SR))
    if a:
        e[:a] = np.linspace(0, 1, a)
    if decay:
        e *= np.exp(-np.arange(n) / SR * decay)
    if r:
        e[-r:] *= np.linspace(1, 0, r)
    return e


def osc(freq, sec, shape="sine"):
    """freq เป็นค่าคงที่หรืออาร์เรย์ความถี่รายตัวอย่าง"""
    n = int(round(sec * SR))
    f = np.broadcast_to(freq, (n,))
    ph = np.cumsum(f) / SR
    if shape == "sine":
        return np.sin(2 * np.pi * ph)
    if shape == "square":
        return np.tanh(4 * np.sin(2 * np.pi * ph))
    if shape == "tri":
        return 2 * np.abs(2 * (ph % 1) - 1) - 1
    if shape == "saw":
        return 2 * (ph % 1) - 1
    raise ValueError(shape)


def tone(freq, sec, shape="sine", decay=6.0, attack=0.005, release=0.03):
    x = osc(freq, sec, shape)
    return x * env(len(x), attack, release, decay)


def noise(sec, lo=0, hi=SR / 2):
    n = int(round(sec * SR))
    spec = np.fft.rfft(RNG.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spec[(f < lo) | (f > hi)] = 0
    x = np.fft.irfft(spec, n)
    return x / (np.max(np.abs(x)) + 1e-9)


def put(buf, x, at, gain=1.0):
    i = int(round(at * SR))
    if i >= len(buf):
        return
    j = min(len(buf), i + len(x))
    buf[i:j] += x[: j - i] * gain


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def bell(freq, sec, decay=5.0):
    x = sum(a * tone(freq * k, sec, decay=decay * (1 + k / 4)) for k, a in ((1, 1), (2.01, 0.4), (3.02, 0.18)))
    return x / 1.6


def kick():
    t = t_of(0.18)
    return tone(45 + 110 * np.exp(-t * 35), 0.18, decay=14)


def snare():
    return noise(0.14, 900, 8000) * env(int(0.14 * SR), 0.001, 0.02, 28) + 0.4 * tone(190, 0.14, decay=30)


def hat(sec=0.05):
    return noise(sec, 7000, 16000) * env(int(round(sec * SR)), 0.001, 0.01, 70)


def sweep_noise(sec, f0, f1, width=700, steps=48):
    """เสียงหวือ: ตัดแถบความถี่ของ noise แล้วเลื่อนจาก f0 ไป f1 ทีละช่วงสั้น ๆ"""
    buf = silence(sec)
    seg = sec / steps
    for i in range(steps):
        c = f0 + (f1 - f0) * i / (steps - 1)
        x = noise(seg * 2, max(40, c - width / 2), c + width / 2)
        put(buf, x * np.hanning(len(x)), i * seg)
    return buf


def arpeggio(sec, notes, step, shape="tri", hold=0.35, decay=5.0):
    buf = silence(sec)
    for i, m in enumerate(notes):
        put(buf, tone(midi(m), hold, shape, decay=decay), i * step)
    return buf


def chord(notes, sec, shape="saw", decay=1.5, attack=0.02):
    x = sum(tone(midi(m), sec, shape, decay=decay, attack=attack, release=0.12) for m in notes)
    return x / len(notes)


def music(bpm, bars, progression, lead, style):
    """เพลงวนซ้ำ: กลอง + เบส + คอร์ด + ทำนองสุ่มจากโน้ตในคอร์ด (ยาวพอดี bars ห้อง)"""
    beat = 60 / bpm
    buf = silence(bars * 4 * beat)
    motif = [int(RNG.integers(0, 4)) for _ in range(16)]
    for bar in range(bars):
        root, kind = progression[bar % len(progression)]
        triad = [root, root + (3 if kind == "m" else 4), root + 7, root + 12]
        t0 = bar * 4 * beat
        for b in range(4):
            at = t0 + b * beat
            if style == "carnival":
                if b % 2 == 0:
                    put(buf, tone(midi(root - 24 + (7 if b == 2 else 0)), beat * 0.8, "tri", decay=5), at, 0.55)
                else:
                    put(buf, chord(triad[:3], beat * 0.5, "square", decay=9), at, 0.28)
                put(buf, hat(), at + beat / 2, 0.25)
                if b % 2:
                    put(buf, snare(), at, 0.18)
            else:
                put(buf, kick(), at, 0.8 if style != "suspense" or b % 2 == 0 else 0.35)
                if b % 2:
                    put(buf, snare(), at, 0.35)
                put(buf, hat(), at + beat / 2, 0.22)
                for h in (0, 0.5):
                    put(buf, tone(midi(root - 24), beat * 0.42, "saw", decay=8), at + h * beat, 0.3)
        if style != "carnival":
            put(buf, chord(triad[:3], 4 * beat * 0.98, "tri", decay=0.6, attack=0.08), t0, 0.22)
        for s in range(8):
            if style == "suspense" and s % 2:
                continue
            n = triad[motif[(bar % 2) * 8 + s]] + 12
            shape = "square" if lead == "square" else "tri"
            put(buf, tone(midi(n), beat * 0.42, shape, decay=7), t0 + s * beat / 2, 0.16)
    return buf


def crowd(sec):
    buf = noise(sec, 500, 3500) * 0.35
    for _ in range(26):
        d = float(RNG.uniform(0.5, 1.6))
        at = float(RNG.uniform(0, sec - 0.5))
        base = float(RNG.uniform(260, 620))
        f = base * (1 + 0.15 * np.linspace(0, 1, int(round(d * SR))) + 0.03 * np.sin(2 * np.pi * 6 * t_of(d)))
        v = osc(f, d, "saw") * np.hanning(int(round(d * SR)))
        put(buf, v, at, 0.07)
    for _ in range(int(sec * 22)):
        put(buf, noise(0.02, 1000, 6000) * env(int(0.02 * SR), 0.001, 0.005, 120), float(RNG.uniform(0, sec - 0.05)), 0.5)
    return buf * env(len(buf), 0.25, 0.8)


def explosion(sec):
    x = noise(sec, 30, 900) * env(len(silence(sec)), 0.002, 0.3, 2.2)
    x += noise(sec, 900, 6000) * env(len(x), 0.001, 0.1, 9) * 0.6
    t = t_of(sec)
    x += tone(30 + 90 * np.exp(-t * 6), sec, decay=2.5) * 0.9
    return np.tanh(1.8 * x)


def drumroll(sec):
    buf = silence(sec)
    at, end = 0.0, sec - 0.7
    while at < end:
        put(buf, snare(), at, 0.25 + 0.6 * at / end)
        at += 0.048
    put(buf, kick(), end, 1.0)
    put(buf, noise(0.7, 3000, 14000) * env(int(round(0.7 * SR)), 0.001, 0.2, 5), end, 0.8)
    return buf


def ticks(sec, count, f0=1500, f1=2400, accel=1.6):
    buf = silence(sec)
    for i in range(count):
        p = i / max(1, count - 1)
        at = (sec - 0.1) * (1 - (1 - p) ** accel)
        put(buf, tone(f0 + (f1 - f0) * p, 0.04, "tri", decay=90), at)
    return buf


def at_start(sec, *parts):
    buf = silence(sec)
    for x, at, gain in parts:
        put(buf, x, at, gain)
    return buf


def build():
    t = lambda sec: t_of(sec)
    fanfare = at_start(
        4.0,
        (chord([60, 64, 67], 0.22), 0.0, 1),
        (chord([60, 64, 67], 0.22), 0.25, 1),
        (chord([60, 64, 67], 0.22), 0.5, 1),
        (chord([65, 69, 72], 0.5), 0.8, 1),
        (chord([67, 71, 74], 0.4), 1.35, 1),
        (chord([72, 76, 79, 84], 2.1, decay=1.0), 1.8, 1),
    )
    celebration = arpeggio(2.48, [72, 76, 79, 84, 79, 84, 88, 91], 0.12, hold=0.9, decay=4)
    boing_t = t(1.21)
    sounds = {
        "common/beep.mp3": at_start(0.48, (tone(880, 0.18, decay=4), 0, 1)),
        "common/pop.mp3": at_start(0.48, (tone(300 + 700 * np.minimum(1, t(0.1) / 0.08), 0.1, decay=25), 0, 1)),
        "common/hover.mp3": at_start(1.2, (tone(1250, 0.08, decay=40), 0, 0.5)),
        "common/tick-final.mp3": at_start(1.0, (tone(1900, 0.09, "tri", decay=35), 0, 1), (tone(2500, 0.16, "tri", decay=22), 0.14, 1)),
        "common/draw.mp3": at_start(1.0, (bell(midi(67), 0.4, 8), 0, 1), (bell(midi(67), 0.6, 6), 0.3, 1)),
        "common/lose.mp3": arpeggio(2.0, [67, 63, 60, 55], 0.32, "saw", hold=0.8, decay=3),
        "common/reveal.mp3": arpeggio(1.48, [67, 71, 74, 79, 83], 0.07, hold=1.0, decay=3.5),
        "common/save-chime.mp3": at_start(1.48, (bell(midi(79), 0.9), 0, 1), (bell(midi(86), 1.2), 0.18, 1)),
        "common/whoosh.mp3": sweep_noise(1.2, 300, 4200, 900),
        "common/drumroll.mp3": drumroll(3.0),
        "common/fanfare.mp3": fanfare,
        "common/celebration.mp3": celebration,
        "common/charge.mp3": tone(120 + 900 * (t(2.48) / 2.48) ** 2, 2.48, "saw", decay=0, attack=0.3, release=0.15),
        "timer/activity-end.mp3": at_start(2.48, *[(bell(midi(m), 0.7, 6), at, 1) for m, at in ((84, 0), (79, 0.28), (84, 0.56), (79, 0.84), (88, 1.12))]),
        "battle/fight.mp3": at_start(2.0, (chord([48, 55, 60], 0.25), 0, 1), (chord([53, 60, 65, 68], 1.5, decay=1.8), 0.3, 1), (explosion(1.2), 0.3, 0.45)),
        "battle/music.mp3": music(128, 32, [(57, "m"), (53, "M"), (48, "M"), (55, "M")], "square", "battle"),
        "activity/tick.mp3": at_start(1.05, (tone(1400, 0.05, "tri", decay=80), 0, 1), (noise(0.02, 2000, 8000), 0, 0.3)),
        "activity/cheer.mp3": crowd(4.83),
        "activity/reveal.mp3": at_start(2.0, (sweep_noise(0.5, 500, 5000), 0, 0.4), (chord([72, 76, 79, 84], 1.5, "tri", decay=2.2), 0.45, 1)),
        "activity/explosion.mp3": explosion(3.0),
        "activity/spin-music.mp3": music(128, 16, [(60, "M"), (57, "m"), (53, "M"), (55, "M")], "tri", "spin"),
        "activity/bomb-music.mp3": music(128, 32, [(50, "m"), (50, "m"), (46, "M"), (45, "M")], "square", "suspense"),
        "circus-wheel/tick.mp3": at_start(1.05, (tone(1700, 0.045, "tri", decay=90), 0, 1)),
        "circus-wheel/tick.wav": at_start(0.47, (tone(1700, 0.045, "tri", decay=90), 0, 1)),
        "circus-wheel/cheer.mp3": crowd(4.83),
        "circus-wheel/victory.mp3": arpeggio(1.95, [72, 76, 79, 84, 88], 0.11, "square", hold=0.9, decay=3.5),
        "circus-wheel/reveal.wav": arpeggio(1.45, [76, 79, 83, 88], 0.08, hold=1.0, decay=3.5),
        "circus-wheel/boing.wav": tone(180 + 160 * np.exp(-boing_t * 2) * np.sin(2 * np.pi * 11 * boing_t) + 60, 1.21, decay=3),
        "circus-wheel/slide.wav": tone(1200 - 800 * (t(2.0) / 2.0) + 15 * np.sin(2 * np.pi * 7 * t(2.0)), 2.0, decay=0.8, attack=0.05, release=0.2),
        "circus-wheel/rewind.wav": at_start(1.92, *[(tone(1600 - 1100 * t(0.12) / 0.12, 0.12, "saw", decay=6), i * 0.15, 0.7) for i in range(11)]),
        "circus-wheel/magnet.wav": tone(110 + 330 * (t(2.81) / 2.81) + 25 * np.sin(2 * np.pi * (5 + 6 * t(2.81)) * t(2.81)), 2.81, "tri", decay=0, attack=0.2, release=0.25),
        "circus-wheel/nudge.mp3": at_start(9.58, *[(tone(260, 0.09, "tri", decay=45), at, g) for at, g in ((0, 1), (0.22, 0.8), (0.55, 0.9))]),
        "circus-wheel/whoosh.mp3": sweep_noise(4.0, 200, 3000, 800, 96),
        "circus-wheel/kaching.mp3": at_start(2.44, (noise(0.06, 2000, 9000), 0, 0.5), (bell(2093, 1.0, 5), 0.07, 1), (bell(2637, 2.2, 2.5), 0.17, 1)),
        "circus-wheel/pointer-travel.wav": ticks(2.34, 22),
        "circus-wheel/pointer-lock.wav": at_start(1.99, (kick(), 0, 1), (noise(0.05, 1000, 5000), 0, 0.4), (bell(midi(84), 1.7, 3), 0.1, 0.8)),
        "circus-wheel/pointer-pop.mp3": at_start(0.97, (tone(250 + 900 * np.minimum(1, t(0.12) / 0.1), 0.12, decay=22), 0, 1)),
        "circus-wheel/aura-chase.wav": at_start(3.76, *[(tone(midi(60 + (i % 4) * 4 + i // 4), 0.16, "square", decay=14), 3.6 * (1 - (1 - i / 32) ** 1.4), 0.6) for i in range(32)]),
        "circus-wheel/final-two.wav": at_start(2.16, *[(kick(), at, g) for at, g in ((0, 1), (0.22, 0.7), (0.9, 1), (1.12, 0.7))], (chord([62, 63], 2.1, "tri", decay=0.5, attack=0.4), 0, 0.35)),
        "circus-wheel/slice-vanish.mp3": tone(2600 - 2000 * t(0.08) / 0.08, 0.08, "tri", decay=30),
        "circus-wheel/wheel-split.wav": noise(0.32, 400, 7000) * env(int(round(0.32 * SR)), 0.001, 0.05, 16) + tone(140, 0.32, decay=14),
        "circus-wheel/show-impact.wav": at_start(5.48, (explosion(2.5), 0, 0.8), (chord([48, 55, 60, 64], 5.2, "saw", decay=0.8), 0.05, 0.7), (bell(midi(84), 3.0, 1.5), 0.1, 0.4)),
        "circus-wheel/carnival-music.mp3": music(120, 16, [(60, "M"), (60, "M"), (55, "M"), (55, "M"), (55, "M"), (55, "M"), (60, "M"), (60, "M")], "square", "carnival"),
    }
    return sounds


def save(rel, x):
    peak = 0.5 if "music" in rel else 0.85
    x = x / (np.max(np.abs(x)) + 1e-9) * peak
    pcm = (x * 32767).astype("<i2").tobytes()
    path = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if rel.endswith(".wav"):
        with wave.open(path, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm)
        return
    rate = "96k" if "music" in rel else "128k"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", rate, "-map_metadata", "-1", path],
        input=pcm, check=True,
    )


if __name__ == "__main__":
    items = build()
    for rel, x in items.items():
        save(rel, x)
    print(f"wrote {len(items)} sounds to {os.path.normpath(OUT)}")
