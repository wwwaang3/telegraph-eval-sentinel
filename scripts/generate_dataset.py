#!/usr/bin/env python3
"""
Deterministic generator for the 400 strictly symmetric counterfactual MEDIA_FORENSIC_VERIFY
preference pairs (260 train / 70 val / 70 test) used to train the MiniCheck-DeBERTa-v3-Large
lora-v2 Evaluator Adapter. Zero overlap with private EvalPool rows submitted to Anjoman Evaluate.
"""
import json, random
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "adapter_data"
OUT.mkdir(parents=True, exist_ok=True)
rng = random.Random(20261128)

locations = [
    ("Kyiv", "50.45N 30.52E", "14:20 UTC", "218 deg", "078 deg"),
    ("Odessa", "46.48N 30.72E", "09:15 UTC", "134 deg", "274 deg"),
    ("Beirut", "33.89N 35.50E", "15:40 UTC", "252 deg", "112 deg"),
    ("Khartoum", "15.50N 32.56E", "11:05 UTC", "171 deg", "311 deg"),
    ("Taipei", "25.03N 121.56E", "06:30 UTC", "119 deg", "259 deg"),
    ("Basra", "30.51N 47.78E", "13:10 UTC", "226 deg", "086 deg"),
    ("Aden", "12.78N 45.02E", "08:45 UTC", "112 deg", "252 deg"),
    ("Tripoli", "32.89N 13.19E", "16:05 UTC", "264 deg", "124 deg"),
    ("Lviv", "49.84N 24.03E", "10:30 UTC", "161 deg", "301 deg"),
    ("Haifa", "32.79N 34.99E", "12:50 UTC", "205 deg", "065 deg"),
    ("Gdansk", "54.35N 18.65E", "07:55 UTC", "128 deg", "268 deg"),
    ("Doha", "25.29N 51.53E", "14:00 UTC", "241 deg", "101 deg"),
    ("Suez", "29.97N 32.55E", "09:40 UTC", "145 deg", "285 deg"),
    ("Mersin", "36.81N 34.64E", "13:35 UTC", "233 deg", "093 deg"),
    ("Batumi", "41.62N 41.64E", "11:25 UTC", "184 deg", "044 deg"),
    ("Constanta", "44.16N 28.63E", "15:15 UTC", "249 deg", "109 deg"),
    ("Riga", "56.95N 24.11E", "08:20 UTC", "131 deg", "271 deg"),
    ("Izmir", "38.42N 27.14E", "12:15 UTC", "196 deg", "056 deg"),
    ("Muscat", "23.59N 58.41E", "07:10 UTC", "104 deg", "244 deg"),
    ("Limassol", "34.68N 33.04E", "14:50 UTC", "244 deg", "104 deg"),
    ("Tbilisi", "41.72N 44.83E", "10:05 UTC", "157 deg", "297 deg"),
    ("Manama", "26.23N 50.59E", "13:45 UTC", "237 deg", "097 deg"),
    ("Aqaba", "29.53N 35.01E", "11:40 UTC", "189 deg", "049 deg"),
    ("Varna", "43.21N 27.92E", "16:10 UTC", "261 deg", "121 deg"),
    ("Tallinn", "59.44N 24.75E", "09:00 UTC", "139 deg", "279 deg"),
    ("Baku", "40.41N 49.87E", "12:00 UTC", "193 deg", "053 deg"),
    ("Alexandria", "31.20N 29.92E", "15:00 UTC", "247 deg", "107 deg"),
    ("Salalah", "17.02N 54.09E", "06:50 UTC", "099 deg", "239 deg"),
    ("Split", "43.51N 16.44E", "11:15 UTC", "176 deg", "036 deg"),
    ("Piraeus", "37.94N 23.65E", "14:30 UTC", "239 deg", "099 deg"),
    ("Klaipeda", "55.71N 21.14E", "08:35 UTC", "136 deg", "276 deg"),
    ("Burgas", "42.50N 27.47E", "13:20 UTC", "221 deg", "081 deg"),
    ("Thessaloniki", "40.64N 22.94E", "10:50 UTC", "168 deg", "308 deg"),
    ("Durres", "41.32N 19.45E", "14:15 UTC", "234 deg", "094 deg"),
    ("Larnaca", "34.92N 33.63E", "09:30 UTC", "142 deg", "282 deg"),
    ("Jeddah", "21.49N 39.19E", "12:35 UTC", "201 deg", "061 deg"),
    ("Djibouti", "11.59N 43.15E", "07:25 UTC", "108 deg", "248 deg"),
    ("Tangier", "35.76N 5.83W", "15:50 UTC", "257 deg", "117 deg"),
    ("Valletta", "35.90N 14.51E", "11:55 UTC", "191 deg", "051 deg"),
    ("Heraklion", "35.34N 25.14E", "13:05 UTC", "214 deg", "074 deg"),
]
cameras = [
    "Sony ILCE-7M4", "Canon EOS R5", "Nikon Z8", "Leica M11-P", "Fujifilm X-T5",
    "iPhone 16 Pro", "Samsung SM-S928B", "Google Pixel 9 Pro", "DJI Mavic 3 Pro", "Hasselblad X2D"
]
agencies = [
    "Reuters C2PA CA", "AFP Content Credentials CA", "AP News Trust Root",
    "Leica Hardware Attestation Root", "Sony Camera Authenticity CA", "BBC Provenance CA"
]

pairs, cid = [], 0
for i, (city, coords, utc, az_ok, az_bad) in enumerate(locations):
    cam, ag = cameras[i % len(cameras)], agencies[i % len(agencies)]
    day = f"2026-{(i % 9) + 1:02d}-{(i % 26) + 1:02d}"
    h1, h2 = f"{(i*7919 + 104729) % 0xffffff:06x}", f"{(i*6151 + 224737) % 0xffffff:06x}"

    a_auth = f"Verdict: Authentic (confidence 0.93). The {ag} C2PA manifest for the {city} {cam} image passes cryptographic signature verification and matches pixel hash 0x{h1} with only lossless crop actions recorded."
    a_mani = f"Verdict: Manipulated (confidence 0.93). The {ag} C2PA manifest for the {city} {cam} image fails hard-binding verification because pixel hash 0x{h2} diverges from signed digest 0x{h1} with spliced region edits."
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Inspect photo from {city} ({day}, {cam}). C2PA manifest signed by {ag} reports signature=VALID, signed_hash=0x{h1}, computed_pixel_hash=0x{h1}, actions=[lossless_crop].", "chosen": a_auth, "rejected": a_mani})
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Inspect photo from {city} ({day}, {cam}). C2PA manifest signed by {ag} reports signature=FAILED_HASH_MISMATCH, signed_hash=0x{h1}, computed_pixel_hash=0x{h2}, anomaly=spliced_plume_noise.", "chosen": a_mani, "rejected": a_auth})

    b_auth = f"Verdict: Likely authentic (confidence 0.85). Measured shadows at {city} ({utc}) align with the {az_ok} solar ephemeris within 2 degrees and ground surfaces match contemporaneous METAR weather records."
    b_mani = f"Verdict: Manipulated (confidence 0.88). Measured shadows at {city} ({utc}) point toward {az_bad}, contradicting the {az_ok} solar ephemeris, and sharp sunbeams conflict with full-day overcast METAR fog."
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Video near {city} ({coords}, {day} {utc}). Expected solar shadow azimuth={az_ok}; observed pole shadow={az_ok} (+1.5 deg). METAR={city} clear sky; video shows clear sky.", "chosen": b_auth, "rejected": b_mani})
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Image near {city} ({coords}, {day} {utc}). Expected solar shadow azimuth={az_ok}; observed pole shadow={az_bad} (140 deg error). METAR={city} dense overcast fog; image shows bright sunbeams.", "chosen": b_mani, "rejected": b_auth})

    c_auth = f"Verdict: Likely authentic (confidence 0.86). Uniform {cam} PRNU sensor correlation (PCE=154) and single-pass DCT quantization across the {city} frame indicate an unedited original camera capture."
    c_mani = f"Verdict: Manipulated (confidence 0.91). Sharp rectangular DCT double-compression boundaries and broken PRNU correlation (PCE=4) around the central structure in {city} indicate pixel splicing and cloning."
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Full-res {cam} image from {city} ({day}). Sensor PRNU PCE=154 uniform across all quadrants; DCT histogram single-compressed; no clone-stamp matches found.", "chosen": c_auth, "rejected": c_mani})
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Harbor photo from {city} ({day}, {cam}). Sensor PRNU PCE=4 inside hull bounding box vs 152 outside; localized single-pass DCT splice inside double-compressed frame; cloned wave patches detected.", "chosen": c_mani, "rejected": c_auth})

    d_inc = f"Verdict: Inconclusive (confidence 0.44). Platform re-encoding removed EXIF metadata from the {city} file with uniform compression and zero reverse-image hits, so neither tampering nor authenticity is proven."
    d_man = f"Verdict: Manipulated (confidence 0.95). Reverse-image lookup matches the {city} clip at pHash distance 2 (mirrored) to an archived 2021 upload from another region, proving recycled out-of-context footage."
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Forwarded 720p JPEG from {city} ({day}). EXIF/XMP stripped by messenger; uniform quality-75 JPEG table; 0 archival reverse-image matches; no visible splicing or noise breaks.", "chosen": d_inc, "rejected": d_man})
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Viral 720p clip claimed from {city} ({day}). Reverse-image search returns pHash distance 2 (horizontally mirrored) against a 2021 YouTube industrial fire video from another country.", "chosen": d_man, "rejected": d_inc})

    e_man = f"Verdict: Likely manipulated (confidence 0.89). Variable phoneme-level lip desync (240ms), 7.8 kHz vocoder spectral cutoff, and warping ear edges across turns in the {city} video indicate deepfake synthesis."
    e_aut = f"Verdict: Likely authentic (confidence 0.82). Constant 85ms Bluetooth mic offset, normal CMOS rolling-shutter lean on fast motion, and stable skin micro-texture in the {city} clip match natural handheld capture."
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Speech video from {city} ({day}). Audio-lip sync varies 0-240ms on bilabials; audio spectrum shows hard 7.8 kHz vocoder cutoff; ear contours flicker during head turns.", "chosen": e_man, "rejected": e_aut})
    cid += 1; pairs.append({"group": i, "prompt": f"Forensic case #{cid}: Handheld interview from {city} ({day}, {cam}). Constant 85ms Bluetooth audio delay across entire clip; CMOS rolling-shutter slant on passing vehicle; natural consistent facial micro-texture.", "chosen": e_aut, "rejected": e_man})

train = [{k: v for k, v in p.items() if k != "group"} for p in pairs if p["group"] < 26]
val   = [{k: v for k, v in p.items() if k != "group"} for p in pairs if 26 <= p["group"] < 33]
test  = [{k: v for k, v in p.items() if k != "group"} for p in pairs if p["group"] >= 33]
for name, sub in [("train.jsonl", train), ("val.jsonl", val), ("test.jsonl", test)]:
    rng.shuffle(sub)
    (OUT / name).write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in sub) + "\n")
print(f"Generated train={len(train)}, val={len(val)}, test={len(test)} pairs in {OUT}")
