#!/usr/bin/env python3
"""
Clean, warm, ear-friendly offline audio synthesizer for Deep Swarm (Godot 4).
Generates:
  - cavern_theme.wav (~32.0s seamless deep atmospheric cavern pad — ZERO clicks, drums, or bubbles)
  - 29 short, muffled, tactile combat & UI SFX .wav files (ZERO sine-sweep quacks or water bloops)
Uses only Python stdlib (math, random, struct, wave) for 100% deterministic synthesis.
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


def biquad_lowpass(samples: list[float], cutoff_hz: float, q: float = 0.707) -> list[float]:
    fc = max(35.0, min(SR * 0.45, cutoff_hz))
    w0 = 2.0 * math.pi * fc / SR
    cw = math.cos(w0)
    sw = math.sin(w0)
    alpha = sw / (2.0 * max(0.15, q))
    b0 = (1.0 - cw) * 0.5
    b1 = 1.0 - cw
    b2 = (1.0 - cw) * 0.5
    a0 = 1.0 + alpha
    a1 = -2.0 * cw
    a2 = 1.0 - alpha
    b0 /= a0
    b1 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0

    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1 = x1, x0
        y2, y1 = y1, y0
        out[i] = y0
    return out


def biquad_bandpass(samples: list[float], center_hz: float, q: float = 1.2) -> list[float]:
    fc = max(50.0, min(SR * 0.44, center_hz))
    w0 = 2.0 * math.pi * fc / SR
    cw = math.cos(w0)
    sw = math.sin(w0)
    alpha = sw / (2.0 * max(0.2, q))
    b0 = alpha
    b1 = 0.0
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * cw
    a2 = 1.0 - alpha
    b0 /= a0
    b1 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0

    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1 = x1, x0
        y2, y1 = y1, y0
        out[i] = y0
    return out


def pink_noise(n: int, seed: int) -> list[float]:
    rng = random.Random(seed)
    b0 = b1 = b2 = b3 = b4 = b5 = b6 = 0.0
    out = [0.0] * n
    for i in range(n):
        w = rng.random() * 2.0 - 1.0
        b0 = 0.99886 * b0 + w * 0.0555179
        b1 = 0.99332 * b1 + w * 0.0750759
        b2 = 0.96900 * b2 + w * 0.1538520
        b3 = 0.86650 * b3 + w * 0.3104856
        b4 = 0.55000 * b4 + w * 0.5329522
        b5 = -0.7616 * b5 - w * 0.0168980
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.14
        b6 = w * 0.115926
    return out


def normalize_and_save(filename: str, samples: list[float], gain: float = 0.72, fade_ms: float = 5.0, loop_seamless: bool = False) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    peak = max((abs(s) for s in samples), default=1.0)
    scale = (gain / peak) if peak > 1e-6 else 1.0
    cooked = [math.tanh(s * scale * 1.08) * gain for s in samples]

    if not loop_seamless:
        fade_in = min(len(cooked) // 6, max(12, int(SR * (fade_ms * 0.001))))
        fade_out = min(len(cooked) // 4, max(24, int(SR * (fade_ms * 0.002))))
        for i in range(fade_in):
            cooked[i] *= i / float(fade_in)
        for i in range(fade_out):
            cooked[-1 - i] *= i / float(fade_out)
    else:
        # Smooth crossfade tail into head so looping has zero seam click
        xf = min(len(cooked) // 8, int(SR * 0.35))
        for i in range(xf):
            w = 0.5 * (1.0 - math.cos(math.pi * i / float(xf)))
            cooked[i] = cooked[i] * w + cooked[-xf + i] * (1.0 - w)
        cooked = cooked[:-xf]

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
    """
    Deep, serene, velvety subterranean cavern ambience (32.0s seamless loop).
    Pure slow-breathing warm minor chords + ultra-soft low cavern breeze.
    ZERO drums, ZERO shakers, ZERO kalimba pops, ZERO clicking or bubbling!
    """
    chord_sec = 4.0
    # 8 slow breathing cavern chords (D minor atmospheric progression)
    chords = [
        [38, 45, 50, 53],  # Dm
        [34, 41, 46, 53],  # Bbmaj7
        [41, 48, 53, 57],  # F
        [33, 40, 45, 50],  # Asus4
        [43, 50, 55, 58],  # Gm
        [38, 45, 50, 57],  # Dm (open)
        [39, 46, 51, 55],  # Eb
        [33, 40, 45, 52],  # Am
    ]
    total_sec = len(chords) * chord_sec + 0.35  # +0.35s tail for seamless loop crossfade
    n = int(round(total_sec * SR))
    buf = [0.0] * n

    def add_wrapped(start_idx: int, vals: list[float]) -> None:
        for k, v in enumerate(vals):
            buf[(start_idx + k) % n] += v

    # 1. Lush silky slow-breathing chord pads (overlapping Hann windows -> zero rhythmic pulsing!)
    pad_dur = chord_sec * 1.45
    pad_n = int(round(pad_dur * SR))
    for idx, notes in enumerate(chords):
        start_idx = int(round(idx * chord_sec * SR))
        freqs = [midi_freq(m) for m in notes]
        chunk = [0.0] * pad_n
        for i in range(pad_n):
            t = i / SR
            p = i / float(pad_n - 1)
            # Smooth raised-cosine envelope (zero attack transients)
            env = 0.5 * (1.0 - math.cos(2.0 * math.pi * p))
            env = env ** 1.15
            # Ultra-gentle slow organic chorus shimmer
            lfo = 1.0 + 0.0018 * math.sin(2.0 * math.pi * 0.18 * t + idx)
            s = 0.0
            for j, f in enumerate(freqs):
                w = 0.42 if j == 0 else (0.28 if j == 1 else 0.17)
                # Pure warm fundamental + faint soft octave (zero nasal harmonics)
                s += w * (
                    math.sin(2.0 * math.pi * f * t) * 0.86
                    + math.sin(2.0 * math.pi * f * lfo * t + 0.7) * 0.14
                )
            chunk[i] = s * env * 0.36
        add_wrapped(start_idx, chunk)

    # 2. Very quiet distant cavern air breeze (deep pink noise low-passed at 260 Hz)
    breeze = biquad_lowpass(pink_noise(n, seed=701), 260.0, q=0.65)
    for i in range(n):
        t = i / SR
        swell = 0.65 + 0.35 * math.sin(2.0 * math.pi * t / 10.6)
        buf[i] += breeze[i] * 0.16 * swell

    # Master velvet low-pass at 740 Hz for warm, non-fatiguing mobile speakers
    buf = biquad_lowpass(buf, 740.0, q=0.65)
    normalize_and_save("cavern_theme.wav", buf, gain=0.46, loop_seamless=True)


def synth_whoosh(dur: float, center_hz: float, q: float, seed: int, sub_hz: float = 0.0, sub_amt: float = 0.0) -> list[float]:
    """Filtered pink-noise air swipe — clean blade/dash/flame swoosh with ZERO rubber-duck sine sweep."""
    n = int(round(dur * SR))
    raw = pink_noise(n, seed)
    filt = biquad_bandpass(raw, center_hz, q=q)
    filt = biquad_lowpass(filt, min(2200.0, center_hz * 2.2), q=0.707)
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        p = i / max(1.0, float(n - 1))
        # Asymmetric smooth wind bell (quick soft rise, silky decay)
        env = math.sin(math.pi * (p ** 0.72)) ** 1.35
        s = filt[i] * env
        if sub_hz > 0.0 and sub_amt > 0.0:
            s += math.sin(2.0 * math.pi * sub_hz * t) * math.exp(-t * (14.0 / max(0.08, dur))) * sub_amt
        out[i] = s
    return out


def synth_thud(dur: float, f_start: float, f_end: float, noise_lp: float, noise_amt: float, seed: int) -> list[float]:
    """Short, cushioned, low muffled impact thump (NO nasal harmonics, NO duck quack)."""
    n = int(round(dur * SR))
    nz = biquad_lowpass(pink_noise(n, seed), noise_lp, q=0.707)
    out = [0.0] * n
    ph = 0.0
    for i in range(n):
        t = i / SR
        p = i / max(1.0, float(n - 1))
        # Fast damped low-bass body (drops quickly in first 25ms, never sweeps audibly through midrange)
        f = f_end + (f_start - f_end) * math.exp(-t * 65.0)
        ph += 2.0 * math.pi * f / SR
        body_env = min(1.0, t / 0.005) * math.exp(-t * (5.8 / max(0.04, dur)))
        nz_env = min(1.0, t / 0.003) * ((1.0 - p) ** 2.6)
        out[i] = math.sin(ph) * body_env * 0.78 + nz[i] * nz_env * noise_amt
    return biquad_lowpass(out, max(320.0, noise_lp * 1.15), q=0.707)


def synth_soft_pluck(dur: float, freq_hz: float, noise_center: float, noise_amt: float, seed: int) -> list[float]:
    """Crisp, muffled acoustic flick (bowstring or wood UI click) with steady pitch (ZERO pitch quack)."""
    n = int(round(dur * SR))
    nz = biquad_bandpass(pink_noise(n, seed), noise_center, q=1.1)
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        env = min(1.0, t / 0.003) * math.exp(-t * (7.2 / max(0.03, dur)))
        nz_env = min(1.0, t / 0.002) * math.exp(-t * (16.0 / max(0.03, dur)))
        tone = math.sin(2.0 * math.pi * freq_hz * t) * 0.72 + math.sin(2.0 * math.pi * freq_hz * 1.5 * t) * 0.12
        out[i] = tone * env + nz[i] * nz_env * noise_amt
    return biquad_lowpass(out, 1850.0, q=0.707)


def synth_warm_chime(notes: list[float], note_dur: float, stagger: float = 0.048, lp_hz: float = 2000.0) -> list[float]:
    """Soft, round, muffled harmonic chime (pure sine + gentle soft attack — ZERO harsh bell ping)."""
    total_dur = note_dur + stagger * max(0, len(notes) - 1)
    n = int(round(total_dur * SR))
    out = [0.0] * n
    for idx, m in enumerate(notes):
        f = midi_freq(m)
        start = int(round(idx * stagger * SR))
        ln = int(round(note_dur * SR))
        for i in range(ln):
            if start + i >= n:
                break
            t = i / SR
            env = min(1.0, t / 0.012) * math.exp(-t * (4.6 / max(0.10, note_dur)))
            # Pure mellow fundamental + tiny warm 2nd harmonic
            w = math.sin(2.0 * math.pi * f * t) * 0.88 + math.sin(2.0 * math.pi * f * 2.0 * t) * 0.10
            out[start + i] += w * env
    return biquad_lowpass(out, lp_hz, q=0.707)


def synth_boom(dur: float, f_sub: float, lp_hz: float, seed: int) -> list[float]:
    """Deep cushioned subterranean explosion — warm low rumble, comfortable on mobile speakers."""
    n = int(round(dur * SR))
    nz = biquad_lowpass(pink_noise(n, seed), lp_hz, q=0.707)
    out = [0.0] * n
    ph = 0.0
    for i in range(n):
        t = i / SR
        p = i / max(1.0, float(n - 1))
        f = max(28.0, f_sub * math.exp(-t * 4.5) + 32.0)
        ph += 2.0 * math.pi * f / SR
        sub_env = min(1.0, t / 0.010) * math.exp(-t * (5.0 / max(0.18, dur)))
        nz_env = min(1.0, t / 0.008) * ((1.0 - p) ** 2.1)
        out[i] = math.sin(ph) * sub_env * 0.65 + nz[i] * nz_env * 0.95
    return biquad_lowpass(out, lp_hz * 1.15, q=0.707)


def synth_soft_pulse(dur: float, f0: float, f1: float, lp_hz: float) -> list[float]:
    """Subdued low-passed hum for telegraphs/warnings (gentle, non-piercing)."""
    n = int(round(dur * SR))
    out = [0.0] * n
    ph = 0.0
    for i in range(n):
        t = i / SR
        p = i / max(1.0, float(n - 1))
        f = f0 + (f1 - f0) * p
        ph += 2.0 * math.pi * f / SR
        env = math.sin(math.pi * p) ** 1.1
        out[i] = math.sin(ph) * env
    return biquad_lowpass(out, lp_hz, q=0.707)


def mix_lists(a: list[float], b: list[float], wa: float = 1.0, wb: float = 1.0) -> list[float]:
    ln = max(len(a), len(b))
    out = [0.0] * ln
    for i in range(len(a)):
        out[i] += a[i] * wa
    for i in range(len(b)):
        out[i] += b[i] * wb
    return out


def main() -> None:
    print("Synthesizing clean, muffled Deep Swarm Godot 4 audio assets...")
    make_cavern_theme()

    # 1. Melee & Ranged Weapons (filtered air swipes & clean muted releases — ZERO quacks!)
    normalize_and_save("melee_swing.wav", synth_whoosh(0.105, 620.0, 1.05, 101), gain=0.58)
    normalize_and_save("scythe_sweep.wav", synth_whoosh(0.155, 420.0, 0.95, 102, sub_hz=110.0, sub_amt=0.14), gain=0.64)
    normalize_and_save("shot_spine.wav", synth_soft_pluck(0.068, 390.0, 1050.0, 0.55, 103), gain=0.54)
    normalize_and_save("shot_ember.wav", synth_whoosh(0.135, 320.0, 0.80, 104, sub_hz=92.0, sub_amt=0.22), gain=0.62)
    normalize_and_save("shot_venom.wav", synth_whoosh(0.105, 860.0, 1.15, 105), gain=0.52)

    # 2. Impacts & Defeats (soft cushioned muffled thuds)
    normalize_and_save("hit_soft.wav", synth_thud(0.055, 130.0, 74.0, 420.0, 0.35, 106), gain=0.56)
    normalize_and_save("hit_heavy.wav", synth_thud(0.088, 112.0, 52.0, 480.0, 0.48, 107), gain=0.66)
    normalize_and_save("enemy_death.wav", mix_lists(
        synth_thud(0.085, 120.0, 58.0, 460.0, 0.38, 108),
        synth_whoosh(0.095, 580.0, 1.1, 109),
        0.75, 0.45,
    ), gain=0.58)
    normalize_and_save("elite_death.wav", mix_lists(
        synth_boom(0.26, 78.0, 420.0, 110),
        synth_warm_chime([50, 57, 62], 0.30, 0.04, 1500.0),
        0.65, 0.55,
    ), gain=0.68)

    # 3. Movement, Dash & Perfect Dodge
    normalize_and_save("dash.wav", synth_whoosh(0.125, 840.0, 0.90, 111), gain=0.58)
    normalize_and_save("perfect_dodge.wav", mix_lists(
        synth_whoosh(0.14, 1150.0, 1.25, 112),
        synth_warm_chime([62, 69], 0.22, 0.035, 1950.0),
        0.48, 0.72,
    ), gain=0.60)

    # 4. Pickups, Explosions & Cave Hazards
    normalize_and_save("shard_pickup.wav", synth_warm_chime([74, 81], 0.075, 0.020, 2100.0), gain=0.40, fade_ms=4.0)
    normalize_and_save("explosion.wav", synth_boom(0.27, 74.0, 440.0, 113), gain=0.68)
    normalize_and_save("mega_bomb.wav", synth_boom(0.44, 62.0, 380.0, 114), gain=0.74)
    normalize_and_save("meteor_warn.wav", synth_soft_pulse(0.17, 250.0, 295.0, 820.0), gain=0.42)
    normalize_and_save("meteor_impact.wav", synth_boom(0.24, 70.0, 460.0, 115), gain=0.68)
    normalize_and_save("laser_charge.wav", synth_soft_pulse(0.23, 210.0, 320.0, 880.0), gain=0.44)
    normalize_and_save("laser_tick.wav", synth_whoosh(0.068, 760.0, 1.3, 116), gain=0.42)

    # 5. Power-ups, Progression & UI
    normalize_and_save("powerup.wav", synth_warm_chime([62, 65, 69], 0.22, 0.045, 1900.0), gain=0.58)
    normalize_and_save("shield_block.wav", mix_lists(
        synth_thud(0.075, 145.0, 88.0, 520.0, 0.30, 117),
        synth_warm_chime([69, 74], 0.13, 0.015, 1850.0),
        0.55, 0.60,
    ), gain=0.58)
    normalize_and_save("level_up.wav", synth_warm_chime([62, 66, 69, 74], 0.26, 0.052, 2000.0), gain=0.60)
    normalize_and_save("evolve.wav", synth_warm_chime([57, 62, 66, 69, 74], 0.34, 0.055, 2100.0), gain=0.64)
    normalize_and_save("chest_open.wav", synth_warm_chime([65, 69, 72, 77], 0.24, 0.048, 2000.0), gain=0.58)
    normalize_and_save("player_hurt.wav", synth_thud(0.135, 96.0, 44.0, 340.0, 0.45, 118), gain=0.68)
    normalize_and_save("revive.wav", synth_warm_chime([57, 62, 69, 74], 0.30, 0.055, 1850.0), gain=0.60)
    normalize_and_save("ui_click.wav", synth_soft_pluck(0.038, 520.0, 1150.0, 0.35, 119), gain=0.48, fade_ms=2.5)
    normalize_and_save("ui_buy.wav", synth_warm_chime([67, 74], 0.15, 0.038, 1950.0), gain=0.54)
    normalize_and_save("wave_clear.wav", synth_warm_chime([62, 65, 69, 74], 0.30, 0.065, 1900.0), gain=0.58)
    normalize_and_save("gameover.wav", synth_warm_chime([62, 60, 57, 50], 0.38, 0.105, 1300.0), gain=0.58)

    wavs = sorted(OUT_DIR.glob("*.wav"))
    total_kb = sum(p.stat().st_size for p in wavs) / 1024.0
    print(f"Generated {len(wavs)} clean WAV audio assets ({total_kb:.1f} KB total) in {OUT_DIR}")


if __name__ == "__main__":
    main()
