#!/usr/bin/env python3
"""Synthesize the Tidy demo soundtrack: warm pad + soft plucks, key ticks, clear chimes.
Reads /tmp/tidy-demo/timeline.json (written by capture.mjs) and writes /tmp/tidy-demo/audio.wav.
"""
import hashlib
import json
import math
import sys
import wave

import numpy as np

SR = 48000
TL = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/tidy-demo/timeline.json'))
OUT_WAV = sys.argv[2] if len(sys.argv) > 2 else '/tmp/tidy-demo/audio.wav'
DUR = TL['duration']
N = int(round(DUR * SR))
L = np.zeros(N)
R = np.zeros(N)
rng = np.random.default_rng(7)


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


def add(sig, t0, pan=0.0, gain=1.0):
    i0 = int(round(t0 * SR))
    if i0 >= N:
        return
    if i0 < 0:
        sig = sig[-i0:]
        i0 = 0
    n = min(len(sig), N - i0)
    if n <= 0:
        return
    gl = math.cos((pan + 1) * math.pi / 4) * gain
    gr = math.sin((pan + 1) * math.pi / 4) * gain
    L[i0:i0 + n] += sig[:n] * gl
    R[i0:i0 + n] += sig[:n] * gr


# ------------------------------------------------------------------ music: pad chords
BAR = 4.0
CHORDS = [
    # (root bass midi, pad notes)
    (41, [53, 57, 60, 64]),  # Fmaj7
    (45, [57, 60, 64, 67]),  # Am7
    (38, [50, 57, 60, 65]),  # Dm7
    (46, [46, 53, 57, 62]),  # Bbmaj7
    (41, [53, 57, 60, 64]),  # Fmaj7
    (45, [57, 60, 64, 67]),  # Am7
]


def pad_note(f, hold, attack=1.5, release=2.2):
    n = int((hold + release) * SR)
    t = np.arange(n) / SR
    env = np.ones(n)
    a = int(attack * SR)
    r = int(release * SR)
    env[:a] = 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, a))
    env[n - r:] = 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, r))
    sig = np.zeros(n)
    for det in (-0.0014, 0.0, 0.0014):
        ff = f * (1 + det)
        sig += np.sin(2 * math.pi * ff * t + det * 900)
        sig += 0.26 * np.sin(2 * math.pi * ff * 2 * t + 0.7)
        sig += 0.08 * np.sin(2 * math.pi * ff * 3 * t + 1.3)
    sig /= 3.0
    sig *= 1 + 0.07 * np.sin(2 * math.pi * 0.11 * t + f)
    return sig * env


def bass_note(f, hold, attack=0.6, release=1.8):
    n = int((hold + release) * SR)
    t = np.arange(n) / SR
    env = np.ones(n)
    a = int(attack * SR)
    r = int(release * SR)
    env[:a] = 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, a))
    env[n - r:] = 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, r))
    return (np.sin(2 * math.pi * f * t) + 0.15 * np.sin(2 * math.pi * 2 * f * t)) * env


for i, (bass, notes) in enumerate(CHORDS):
    t0 = i * BAR - 0.55
    if t0 > DUR:
        break
    add(bass_note(midi(bass), BAR + 0.5), t0, pan=0.0, gain=0.05)
    for j, m in enumerate(notes):
        pan = (-0.35, 0.25, -0.15, 0.35)[j % 4]
        add(pad_note(midi(m), BAR + 0.55), t0, pan=pan, gain=0.062)

# ------------------------------------------------------------------ music: soft plucks
MOTIF = [
    (0, 0.00, 69), (0, 0.75, 72), (0, 1.50, 76), (0, 2.50, 74), (0, 3.25, 72),
    (1, 0.00, 67), (1, 0.75, 72), (1, 1.50, 76), (1, 2.75, 74),
    (2, 0.00, 69), (2, 0.75, 74), (2, 1.50, 77), (2, 2.50, 76), (2, 3.25, 74),
    (3, 0.00, 69), (3, 0.75, 70), (3, 1.50, 74), (3, 2.50, 72), (3, 3.00, 69),
    (4, 0.00, 72), (4, 0.75, 76), (4, 1.50, 79), (4, 2.50, 77), (4, 3.25, 74),
    (5, 0.00, 72), (5, 0.85, 76), (5, 1.70, 79),
]


def pluck(f, tau=0.85):
    n = int(min(tau * 5.5, 2.8) * SR)
    t = np.arange(n) / SR
    env = np.exp(-t / tau) * (1 - np.exp(-t / 0.004))
    sig = np.sin(2 * math.pi * f * t)
    sig += 0.32 * np.sin(2 * math.pi * 2 * f * t) * np.exp(-t / (tau * 0.55))
    sig += 0.10 * np.sin(2 * math.pi * 3 * f * t) * np.exp(-t / (tau * 0.3))
    return sig * env


for k, (bar, beat, m) in enumerate(MOTIF):
    t = bar * BAR + beat
    if t > DUR - 0.4:
        continue
    pan = -0.28 if k % 2 == 0 else 0.28
    add(pluck(midi(m)), t, pan=pan, gain=0.052)

# ------------------------------------------------------------------ soft air swells
def swell(t0, t1, amp=0.03):
    n = int((t1 - t0) * SR)
    if n <= 0:
        return
    noise = rng.standard_normal(n)
    kern = np.hanning(1800)
    kern /= kern.sum()
    noise = np.convolve(noise, kern, mode='same')
    # second pass lowpass to make it airy
    noise = np.convolve(noise, kern, mode='same')
    env = np.hanning(n) ** 1.5
    noise = noise / (np.max(np.abs(noise)) + 1e-9) * env * amp
    add(noise, t0, pan=0.0, gain=1.0)


clips = {c['name']: c for c in TL['clips']}
fps = TL['fps']
main_end = (clips['main']['start'] + clips['main']['frames']) / fps
ending_end = (clips['ending']['start'] + clips['ending']['frames']) / fps
endcard0 = clips['endcard']['start'] / fps
swell(2.05, 2.75, 0.035)                 # title dissolves to reveal the room
swell(main_end - 0.55, main_end + 0.45, 0.03)  # into the ending
if 'es' in clips:                        # full version has the language cuts
    lang0 = clips['es']['start'] / fps
    swell(lang0 - 0.35, lang0 + 0.45, 0.03)
swell(endcard0 - 0.3, endcard0 + 0.5, 0.035)   # into the end card

# ------------------------------------------------------------------ sfx: key ticks
def tick(pitch=1800.0, amp=0.05):
    n = int(0.05 * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    noise = np.diff(np.concatenate([[0.0], noise]))
    noise = np.convolve(noise, np.ones(4) / 4, mode='same')
    noise /= (np.max(np.abs(noise)) + 1e-9)
    env = np.exp(-t / 0.010) * (1 - np.exp(-t / 0.0005))
    thock = np.sin(2 * math.pi * 250 * t) * np.exp(-t / 0.018)
    click = np.sin(2 * math.pi * pitch * t) * np.exp(-t / 0.006)
    return (0.45 * noise + 0.55 * thock + 0.45 * click) * env * amp


keys = [e for e in TL['events'] if e['type'] == 'key']
for i, e in enumerate(keys):
    pitch = 1500 + (int(hashlib.md5(f"{i}-{e['key']}".encode()).hexdigest(), 16) % 700)
    pan = -0.18 if i % 2 else 0.18
    add(tick(pitch, 0.05), e['t'], pan=pan)

# ------------------------------------------------------------------ sfx: clear chimes
PENTA = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0]


def bell(f, tau=0.32, amp=0.055):
    n = int(min(tau * 5.5, 2.4) * SR)
    t = np.arange(n) / SR
    env = np.exp(-t / tau) * (1 - np.exp(-t / 0.004))
    sig = np.sin(2 * math.pi * f * t)
    sig += 0.22 * np.sin(2 * math.pi * 2.0 * f * t) * np.exp(-t / (tau * 0.5))
    sig += 0.07 * np.sin(2 * math.pi * 3.01 * f * t) * np.exp(-t / (tau * 0.3))
    return sig * env * amp


for e in TL['events']:
    if e['type'] != 'clear':
        continue
    t0 = e['t'] + 0.03
    copies = e.get('copies', 1)
    seed = int(hashlib.md5(e['word'].encode()).hexdigest(), 16)
    if copies >= 10:
        # the last word: a rising arpeggio as the whole room empties
        for j, f in enumerate([698.5, 880.0, 1046.5, 1396.9, 1760.0, 2093.0]):
            add(bell(f, tau=0.55, amp=0.050), t0 + j * 0.085, pan=-0.3 + 0.12 * j)
        swell(t0 - 0.05, t0 + 1.4, 0.035)
    elif copies >= 2:
        base = PENTA[(seed // 17) % 4]
        seq = [base, base * 1.5, base * 2.0][:min(3, copies + 1)]
        for j, f in enumerate(seq):
            add(bell(f, tau=0.36, amp=0.050), t0 + j * 0.075, pan=-0.2 + 0.2 * j)
    else:
        base = PENTA[seed % len(PENTA)]
        add(bell(base, tau=0.32, amp=0.050), t0, pan=0.1)
        add(bell(base * 1.5, tau=0.34, amp=0.042), t0 + 0.07, pan=-0.1)

# ------------------------------------------------------------------ master
mix_l = L
mix_r = R
# gentle soft clip
mix_l = np.tanh(mix_l * 1.4) / 1.4
mix_r = np.tanh(mix_r * 1.4) / 1.4
# fade out last 1.1 s
fade_n = int(1.1 * SR)
fade = 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, fade_n))
mix_l[-fade_n:] *= fade
mix_r[-fade_n:] *= fade
# fade in first 0.15 s
fi = int(0.15 * SR)
mix_l[:fi] *= np.linspace(0, 1, fi)
mix_r[:fi] *= np.linspace(0, 1, fi)

peak = max(np.max(np.abs(mix_l)), np.max(np.abs(mix_r)))
rms = math.sqrt((np.mean(mix_l ** 2) + np.mean(mix_r ** 2)) / 2)
print(f'duration {DUR:.2f}s peak {peak:.3f} rms {rms:.4f} ({20 * math.log10(rms + 1e-9):.1f} dBFS)')
target_peak = 0.55
g = target_peak / peak
mix_l *= g
mix_r *= g
print('scaled by', round(g, 3))

out = np.empty(N * 2, dtype=np.int16)
out[0::2] = np.clip(mix_l * 32767, -32768, 32767).astype(np.int16)
out[1::2] = np.clip(mix_r * 32767, -32768, 32767).astype(np.int16)
with wave.open(OUT_WAV, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(out.tobytes())
print('wrote', OUT_WAV)
