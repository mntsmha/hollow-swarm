#!/usr/bin/env python3
"""
Procedural studio-warm audio synthesizer for Deep Swarm (Godot 4).
Generates:
  - cavern_theme.wav (~28.8s seamless looping rhythmic cavern soundtrack)
  - 29 clean, ear-friendly tactile combat & UI SFX .wav files
Uses only Python stdlib (math, random, struct, wave) for 100% deterministic offline synthesis.
"""

from __future__ import annotations

import math
import random
import struct
import wave
from pathlib import Path

SR = 22050
OUT_DIR = Path(__file__).resolve().parents[1] / "assets" / "audio"


def midi_freq(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def lowpass(samples: list[float], cutoff_hz: float) -> list[float]:
    rc = 1.0 / (2.0 * math.pi * max(40.0, cutoff_hz))
    dt = 1.0 / SR
    alpha = dt / (rc + dt)
    out = [0.0] * len(samples)
    prev = 0.0
    for i, x in enumerate(samples):
        prev = prev + alpha * (x - prev)
        out[i] = prev
    return out


def soft_clip(samples: list[float], gain: float = 0.88) -> list[float]:
    peak = max((abs(s) for s in samples), default=1.0)
    scale = (gain / peak) if peak > 1e-6 else 1.0
    return [math.tanh(s * scale * 1.15) * gain for s in samples]


def save_wav(filename: str, samples: list[float], gain: float = 0.86) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cooked = soft_clip(samples, gain)
    # Apply tiny 4ms fade-in/out to guarantee zero clicks
    fade_n = min(len(cooked) // 8, int(SR * 0.004))
    for i in range(fade_n):
        w = i / max(1, fade_n)
        cooked[i] *= w
        cooked[-1 - i] *= w
    pcm = bytearray()
    for s in cooked:
        val = max(-32767, min(32767, int(s * 32767.0)))
        pcm.extend(struct.pack("<h", val))
    with wave.open(str(OUT_DIR / filename), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(bytes(pcm))


def make_cavern_theme() -> None:
    # 16 bars at 100 BPM (2.4s/bar -> 38.4s? Let's do 12 bars at 100 BPM = 28.8s seamless loop!)
    bpm = 100.0
    step_s = 60.0 / bpm / 4.0  # 0.15s per 16th note
    bars = 12
    total_steps = bars * 16
    total_s = total_steps * step_s  # Exact 28.80 seconds!
    n = int(round(total_s * SR))
    buf = [0.0] * n

    # Chord progression (D minor -> Bb -> F -> C | Gm -> Dm -> Eb -> A7 | Dm -> F -> Gm -> A)
    chords = [
        (38, [50, 53, 57]), (34, [46, 50, 53]), (41, [53, 57, 60]), (36, [48, 52, 55]),
        (43, [55, 58, 62]), (38, [50, 53, 57]), (39, [51, 55, 58]), (33, [45, 49, 55]),
        (38, [50, 53, 57]), (41, [53, 57, 60]), (43, [55, 58, 62]), (33, [45, 49, 52]),
    ]
    melody = [
        62, None, None, 65, 69, None, None, None, 67, None, 65, None, 62, None, None, None,
        62, None, None, 65, 67, None, 65, None, 62, None, 58, None, None, None, None, None,
        65, None, None, 69, 72, None, 70, None, 69, None, 65, None, None, None, None, None,
        67, None, None, 64, 60, None, None, None, 64, None, 67, None, 64, None, None, None,
        67, None, None, 70, 69, None, 67, None, 65, None, 62, None, None, None, None, None,
        65, None, None, 62, 57, None, 62, None, 65, None, 64, None, 62, None, None, None,
        63, None, None, 62, 58, None, 62, None, 63, None, 62, None, 58, None, None, None,
        61, None, None, None, 64, None, None, None, 57, None, None, None, 60, None, 62, None,
        69, None, None, 65, 62, None, 65, None, 69, None, 72, None, 70, None, 69, None,
        69, None, None, 72, 74, None, 72, None, 69, None, 65, None, 69, None, None, None,
        70, None, None, 67, 62, None, 67, None, 70, None, 69, None, 67, None, 65, None,
        64, None, None, 61, 57, None, 61, None, 64, None, None, None, None, None, None, None,
    ]

    def add_wrapped(start_idx: int, vals: list[float]) -> None:
        for k, v in enumerate(vals):
            buf[(start_idx + k) % n] += v

    # 1. Lush warm cavern pad across each bar
    for b_idx, (bass_m, triad) in enumerate(chords):
        bar_start = int(b_idx * 16 * step_s * SR)
        bar_len = int(16 * step_s * SR)
        pad_len = int(bar_len * 1.18)
        pad = [0.0] * pad_len
        freqs = [midi_freq(m) for m in triad]
        for i in range(pad_len):
            t = i / SR
            env = math.sin(math.pi * min(1.0, i / pad_len)) ** 1.2
            s = 0.0
            for f in freqs:
                s += math.sin(2.0 * math.pi * f * t) * 0.55 + math.sin(2.0 * math.pi * f * 2.0 * t) * 0.12
            pad[i] = s * env * 0.12
        add_wrapped(bar_start, pad)

        # 2. Rhythmic warm subterranean bass + soft frame drum
        bass_pattern = [0, 6, 10, 12]
        for st in bass_pattern:
            s_idx = int((b_idx * 16 + st) * step_s * SR)
            note_m = bass_m + (7 if st == 6 else (3 if st == 10 else 0))
            f = midi_freq(note_m)
            dur_n = int(0.42 * SR)
            note = []
            for i in range(dur_n):
                t = i / SR
                env = min(1.0, t / 0.015) * math.exp(-t * 5.2)
                w = math.sin(2.0 * math.pi * f * t) * 0.72 + math.sin(2.0 * math.pi * f * 2.0 * t) * 0.28
                note.append(w * env * 0.34)
            add_wrapped(s_idx, note)

        for st in (0, 8):
            k_idx = int((b_idx * 16 + st) * step_s * SR)
            dur_n = int(0.16 * SR)
            kick = []
            ph = 0.0
            for i in range(dur_n):
                t = i / SR
                f = 98.0 * math.exp(-t * 24.0) + 42.0
                ph += 2.0 * math.pi * f / SR
                kick.append(math.sin(ph) * math.exp(-t * 16.0) * 0.28)
            add_wrapped(k_idx, kick)

        # Soft cave shaker on offbeats
        for st in (4, 12):
            h_idx = int((b_idx * 16 + st) * step_s * SR)
            dur_n = int(0.06 * SR)
            rng = random.Random(b_idx * 31 + st)
            hat = [(rng.random() * 2.0 - 1.0) * math.exp(-(i / SR) * 45.0) * 0.08 for i in range(dur_n)]
            add_wrapped(h_idx, hat)

    # 3. Expressive echoing cavern kalimba / bell melody
    for st, m in enumerate(melody):
        if m is None:
            continue
        s_idx = int(st * step_s * SR)
        f = midi_freq(m)
        dur_n = int(0.75 * SR)
        pluck = []
        for i in range(dur_n):
            t = i / SR
            env = min(1.0, t / 0.008) * math.exp(-t * 4.4)
            w = math.sin(2.0 * math.pi * f * t) * 0.72 + math.sin(2.0 * math.pi * f * 2.0 * t) * 0.18 + math.sin(2.0 * math.pi * f * 3.0 * t) * 0.06
            pluck.append(w * env * 0.24)
        add_wrapped(s_idx, pluck)
        # Subtle subterranean echo repeat (+3 steps)
        echo_idx = int((st + 3) * step_s * SR)
        add_wrapped(echo_idx, [v * 0.34 for v in pluck])

    buf = lowpass(buf, 2200.0)
    save_wav("cavern_theme.wav", buf, gain=0.78)


def synth_sweep(dur: float, f0: float, f1: float, noise_amt: float = 0.0, lp_hz: float = 2800.0, seed: int = 1) -> list[float]:
    n = int(dur * SR)
    rng = random.Random(seed)
    out = [0.0] * n
    ph = 0.0
    for i in range(n):
        t = i / SR
        p = i / max(1, n - 1)
        f = f0 * ((f1 / max(1.0, f0)) ** p)
        ph += 2.0 * math.pi * f / SR
        env = min(1.0, t / 0.006) * ((1.0 - p) ** 1.55)
        tone = math.sin(ph) * 0.75 + math.sin(ph * 2.0) * 0.20
        nz = (rng.random() * 2.0 - 1.0) * noise_amt
        out[i] = (tone * (1.0 - noise_amt * 0.5) + nz) * env
    return lowpass(out, lp_hz)


def synth_chord(notes: list[float], dur: float, stagger: float = 0.055, lp_hz: float = 3400.0) -> list[float]:
    total_dur = dur + stagger * len(notes)
    n = int(total_dur * SR)
    out = [0.0] * n
    for idx, m in enumerate(notes):
        f = midi_freq(m)
        start = int(idx * stagger * SR)
        ln = int(dur * SR)
        for i in range(ln):
            if start + i >= n:
                break
            t = i / SR
            env = min(1.0, t / 0.008) * math.exp(-t * (4.2 / max(0.25, dur)))
            out[start + i] += (math.sin(2.0 * math.pi * f * t) * 0.75 + math.sin(2.0 * math.pi * f * 2.0 * t) * 0.22) * env
    return lowpass(out, lp_hz)


def main() -> None:
    print("Synthesizing Deep Swarm Godot 4 audio assets...")
    make_cavern_theme()

    # Combat Melee & Ranged
    save_wav("melee_swing.wav", synth_sweep(0.14, 420, 145, 0.45, 2200, 11))
    save_wav("scythe_sweep.wav", synth_sweep(0.20, 310, 95, 0.52, 1800, 12))
    save_wav("shot_spine.wav", synth_sweep(0.10, 740, 260, 0.18, 3200, 13))
    save_wav("shot_ember.wav", synth_sweep(0.18, 280, 78, 0.55, 1600, 14))
    save_wav("shot_venom.wav", synth_sweep(0.16, 460, 190, 0.32, 2000, 15))

    # Hits & Deaths
    save_wav("hit_soft.wav", synth_sweep(0.085, 260, 105, 0.25, 1650, 16))
    save_wav("hit_heavy.wav", synth_sweep(0.14, 195, 62, 0.40, 1300, 17))
    save_wav("enemy_death.wav", synth_sweep(0.18, 340, 82, 0.38, 1700, 18))
    save_wav("elite_death.wav", synth_chord([50, 57, 62, 69], 0.42, 0.04, 2800))

    # Movement, Dash, Perfect Dodge
    save_wav("dash.wav", synth_sweep(0.16, 520, 180, 0.60, 2100, 19))
    save_wav("perfect_dodge.wav", synth_chord([62, 69, 74, 81], 0.36, 0.032, 4200))

    # Pickups, Explosions, Hazards
    save_wav("shard_pickup.wav", synth_chord([74, 81], 0.16, 0.03, 4000))
    save_wav("explosion.wav", synth_sweep(0.38, 160, 38, 0.78, 1100, 20))
    save_wav("mega_bomb.wav", synth_sweep(0.62, 135, 28, 0.85, 950, 21))
    save_wav("meteor_warn.wav", synth_sweep(0.24, 340, 480, 0.12, 2000, 22))
    save_wav("meteor_impact.wav", synth_sweep(0.34, 145, 42, 0.72, 1050, 23))
    save_wav("laser_charge.wav", synth_sweep(0.36, 220, 680, 0.18, 2800, 24))
    save_wav("laser_tick.wav", synth_sweep(0.11, 310, 240, 0.35, 2200, 25))

    # Power-ups, Progression, UI
    save_wav("powerup.wav", synth_chord([62, 65, 69, 74], 0.30, 0.045, 3600))
    save_wav("shield_block.wav", synth_sweep(0.18, 620, 280, 0.15, 3200, 26))
    save_wav("level_up.wav", synth_chord([62, 66, 69, 74, 78], 0.38, 0.055, 3800))
    save_wav("evolve.wav", synth_chord([57, 62, 66, 69, 74, 81], 0.52, 0.055, 4200))
    save_wav("chest_open.wav", synth_chord([65, 69, 72, 77], 0.36, 0.05, 3600))
    save_wav("player_hurt.wav", synth_sweep(0.22, 185, 68, 0.48, 1200, 27))
    save_wav("revive.wav", synth_chord([57, 62, 69, 74], 0.46, 0.06, 3500))
    save_wav("ui_click.wav", synth_sweep(0.065, 580, 340, 0.10, 2800, 28))
    save_wav("ui_buy.wav", synth_chord([67, 74], 0.18, 0.04, 3400))
    save_wav("wave_clear.wav", synth_chord([62, 65, 69, 74], 0.45, 0.07, 3600))
    save_wav("gameover.wav", synth_chord([62, 60, 57, 50], 0.55, 0.12, 2200))

    wavs = sorted(OUT_DIR.glob("*.wav"))
    total_kb = sum(p.stat().st_size for p in wavs) / 1024.0
    print(f"Generated {len(wavs)} WAV audio assets ({total_kb:.1f} KB total) in {OUT_DIR}")


if __name__ == "__main__":
    main()
