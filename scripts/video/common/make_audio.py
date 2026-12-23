#!/usr/bin/env python3
"""Synthesize a Typpy demo soundtrack from a timeline.json (same warm bed as the Tidy demo).

Usage: python3 make_audio.py <timeline.json> <out.wav>

Events understood (each has 't' in seconds and 'type'):
  key   - soft typing tick (optional 'key')
  blip  - short bell; optional 'freq', 'amp', 'tau', 'pan'
  chime - bell arpeggio; 'freqs' list; optional 'step' (0.075), 'tau' (0.36), 'amp' (0.05), 'pan'
  jump  - soft upward gliss (ladder)
  wrong - soft low double thud
  clear - generic: copies>=10 -> big arpeggio, copies>=2 -> 3-note, else 2-note
"""
import hashlib
import json
import math
import sys
import wave

import numpy as np

SR = 48000
TL = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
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
N_BARS = int(math.ceil(DUR / BAR)) + 1
PROG = [
    (41, [53, 57, 60, 64]),  # Fmaj7
    (45, [57, 60, 64, 67]),  # Am7
    (38, [50, 57, 60, 65]),  # Dm7
    (46, [46, 53, 57, 62]),  # Bbmaj7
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


for i in range(N_BARS):
    bass, notes = PROG[i % len(PROG)]
    t0 = i * BAR - 0.55
    if t0 > DUR:
        break
    add(bass_note(midi(bass), BAR + 0.5), t0, pan=0.0, gain=0.05)
    for j, m in enumerate(notes):
        pan = (-0.35, 0.25, -0.15, 0.35)[j % 4]
        add(pad_note(midi(m), BAR + 0.55), t0, pan=pan, gain=0.062)

# soft plucks (same motif as the Tidy demo)
MOTIF = [
    (0, 0.00, 69), (0, 0.75, 72), (0, 1.50, 76), (0, 2.50, 74), (0, 3.25, 72),
    (1, 0.00, 67), (1, 0.75, 72), (1, 1.50, 76), (1, 2.75, 74),
    (2, 0.00, 69), (2, 0.75, 74), (2, 1.50, 77), (2, 2.50, 76), (2, 3.25, 74),
    (3, 0.00, 69), (3, 0.75, 70), (3, 1.50, 74), (3, 2.50, 72), (3, 3.00, 69),
    (4, 0.00, 72), (4, 0.75, 76), (4, 1.50, 79), (4, 2.50, 77), (4, 3.25, 74),
    (5, 0.00, 72), (5, 0.85, 76), (5, 1.70, 79),
    (6, 0.00, 69), (6, 0.75, 72), (6, 1.50, 76),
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


def swell(t0, t1, amp=0.03):
    n = int((t1 - t0) * SR)
    if n <= 0:
        return
    noise = rng.standard_normal(n)
    kern = np.hanning(1800)
    kern /= kern.sum()
    noise = np.convolve(noise, kern, mode='same')
    noise = np.convolve(noise, kern, mode='same')
    env = np.hanning(n) ** 1.5
    noise = noise / (np.max(np.abs(noise)) + 1e-9) * env * amp
    add(noise, t0, pan=0.0, gain=1.0)


# swells at the title dissolve and at every clip boundary
swell(2.05, 2.75, 0.035)
clips = TL.get('clips', [])
for i, c in enumerate(clips):
    if i == 0:
        continue
    ts = c['start'] / TL['fps']
    if c.get('name') == 'endcard':
        swell(ts - 0.3, ts + 0.5, 0.035)
    else:
        swell(ts - 0.35, ts + 0.45, 0.03)


# ------------------------------------------------------------------ sfx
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


def bell(f, tau=0.32, amp=0.055):
    n = int(min(tau * 5.5, 2.4) * SR)
    t = np.arange(n) / SR
    env = np.exp(-t / tau) * (1 - np.exp(-t / 0.004))
    sig = np.sin(2 * math.pi * f * t)
    sig += 0.22 * np.sin(2 * math.pi * 2.0 * f * t) * np.exp(-t / (tau * 0.5))
    sig += 0.07 * np.sin(2 * math.pi * 3.01 * f * t) * np.exp(-t / (tau * 0.3))
    return sig * env * amp


def blip(f=880.0, tau=0.16, amp=0.04):
    n = int(min(tau * 5.5, 1.2) * SR)
    t = np.arange(n) / SR
    env = np.exp(-t / tau) * (1 - np.exp(-t / 0.003))
    sig = np.sin(2 * math.pi * f * t) + 0.25 * np.sin(2 * math.pi * 2 * f * t) * np.exp(-t / (tau * 0.5))
    return sig * env * amp


def jump_sound(amp=0.055):
    dur = 0.42
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 420 + (980 - 420) * (t / dur) ** 0.8
    phase = 2 * math.pi * np.cumsum(f) / SR
    env = np.sin(np.linspace(0, math.pi, n)) ** 0.9
    sig = np.sin(phase) + 0.3 * np.sin(2 * phase)
    return sig * env * amp


def wrong_sound(amp=0.05):
    n = int(0.42 * SR)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for d in (0.0, 0.13):
        s = int(d * SR)
        tt = t[:n - s]
        sig[s:] += np.sin(2 * math.pi * 165 * tt) * np.exp(-tt / 0.07) * (1 - np.exp(-tt / 0.004))
    return sig * amp


PENTA = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0]
n_keys = 0
for e in TL['events']:
    typ = e['type']
    t = e['t']
    if typ == 'key':
        idx = n_keys
        n_keys += 1
        pitch = 1500 + (int(hashlib.md5(f"{idx}-{e.get('key','')}".encode()).hexdigest(), 16) % 700)
        add(tick(pitch, 0.05), t, pan=-0.18 if idx % 2 else 0.18)
    elif typ == 'blip':
        add(blip(e.get('freq', 880.0), e.get('tau', 0.16), e.get('amp', 0.04)), t, pan=e.get('pan', 0.0))
    elif typ == 'chime':
        freqs = e['freqs']
        step = e.get('step', 0.075)
        tau = e.get('tau', 0.36)
        amp = e.get('amp', 0.05)
        pan0 = e.get('pan', -0.15)
        for j, f in enumerate(freqs):
            add(bell(f, tau=tau, amp=amp), t + j * step, pan=pan0 + 0.18 * j)
    elif typ == 'jump':
        add(jump_sound(e.get('amp', 0.055)), t, pan=0.0)
    elif typ == 'wrong':
        add(wrong_sound(e.get('amp', 0.05)), t, pan=0.0)
    elif typ == 'clear':
        copies = e.get('copies', 1)
        seed = int(hashlib.md5(e.get('word', '').encode()).hexdigest(), 16)
        if copies >= 10:
            for j, f in enumerate([698.5, 880.0, 1046.5, 1396.9, 1760.0, 2093.0]):
                add(bell(f, tau=0.55, amp=0.050), t + j * 0.085, pan=-0.3 + 0.12 * j)
            swell(t - 0.05, t + 1.4, 0.035)
        elif copies >= 2:
            base = PENTA[(seed // 17) % 4]
            seq = [base, base * 1.5, base * 2.0][:min(3, copies + 1)]
            for j, f in enumerate(seq):
                add(bell(f, tau=0.36, amp=0.050), t + j * 0.075, pan=-0.2 + 0.2 * j)
        else:
            base = PENTA[seed % len(PENTA)]
            add(bell(base, tau=0.32, amp=0.050), t, pan=0.1)
            add(bell(base * 1.5, tau=0.34, amp=0.042), t + 0.07, pan=-0.1)

# ------------------------------------------------------------------ master
mix_l = np.tanh(L * 1.4) / 1.4
mix_r = np.tanh(R * 1.4) / 1.4
fade_n = int(1.1 * SR)
fade = 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, fade_n))
mix_l[-fade_n:] *= fade
mix_r[-fade_n:] *= fade
fi = int(0.15 * SR)
mix_l[:fi] *= np.linspace(0, 1, fi)
mix_r[:fi] *= np.linspace(0, 1, fi)
peak = max(np.max(np.abs(mix_l)), np.max(np.abs(mix_r)))
g = 0.55 / peak
mix_l *= g
mix_r *= g
rms = math.sqrt((np.mean(mix_l ** 2) + np.mean(mix_r ** 2)) / 2)
print(f'{sys.argv[1]}: {DUR:.2f}s peak {peak * g:.2f} rms {20 * math.log10(rms + 1e-9):.1f} dBFS')

out = np.empty(N * 2, dtype=np.int16)
out[0::2] = np.clip(mix_l * 32767, -32768, 32767).astype(np.int16)
out[1::2] = np.clip(mix_r * 32767, -32768, 32767).astype(np.int16)
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(out.tobytes())
print('wrote', OUT)
