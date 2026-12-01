#!/usr/bin/env python3
"""Audit a trusted clip-pack ZIP with ffmpeg; does not assess the meaning of speech."""
import array
import json
import subprocess
import sys
import zipfile

if len(sys.argv) != 2:
    raise SystemExit('uso: python3 tools/ci/audit-voice-clips.py paquete.zip')
errors = []
count = 0
with zipfile.ZipFile(sys.argv[1]) as archive:
    for info in archive.infolist():
        if not info.filename.endswith('.opus'):
            continue
        count += 1
        if info.file_size > 4 * 1024 * 1024:
            errors.append((info.filename, 'size'))
            continue
        data = archive.read(info)
        proc = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-f', 's16le', '-ac', '1', '-ar', '24000', 'pipe:1'], input=data, capture_output=True)
        if proc.returncode or not proc.stdout or len(proc.stdout) % 2:
            errors.append((info.filename, 'decode'))
            continue
        samples = array.array('h')
        samples.frombytes(proc.stdout)
        if sys.byteorder != 'little':
            samples.byteswap()
        if sum(abs(x) >= 32735 for x in samples) * 10 > len(samples):
            errors.append((info.filename, 'clipping'))
        lead = 0
        for i in range(0, len(samples) - 240, 240):
            if sum(abs(x) for x in samples[i:i + 240]) / 240 > 80:
                break
            lead += 1
        if lead >= 200:
            errors.append((info.filename, 'initial silence >= 2s'))
print(json.dumps({'clips': count, 'errors': errors}, ensure_ascii=False))
if not count or errors:
    raise SystemExit(1)
