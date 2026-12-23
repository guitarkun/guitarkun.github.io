"""Run from the site root with Python 3 and ffmpeg. Keep original PCM and attack."""
import base64
import json
import math
from pathlib import Path
import struct
import subprocess
import tempfile

# Roots used by the voicings in scene.js, including alternate takes.
# 48, 55, 59, 64 and their alternate takes (60, 65) also play in the tone preview.
lengths = {48: 1.65, 52: 1.06, 53: 1.06, 55: 1.65, 59: 1.65,
           60: 1.65, 64: 1.65, 65: 1.65, 66: 1.06, 67: 1, 68: 1}

def decode(data):
    return subprocess.check_output(['ffmpeg', '-v', 'error', '-i', 'pipe:0',
                                    '-f', 's16le', 'pipe:1'], input=data)

source = json.loads(Path('strat.json').read_text())
pack = bytearray()
with tempfile.TemporaryDirectory() as tmp:
    target = Path(tmp, 'take.flac')
    for key, seconds in lengths.items():
        take = source[str(key)]
        data = base64.b64decode(take['data'])
        info = int.from_bytes(data[18:26], 'big')
        assert data[:4] == b'fLaC' and info >> 36 == (44100 << 8) + 15
        # Preserve up to 100 ms of handling noise before pickStart, plus resampling margin.
        pcm = decode(data)[:2 * math.ceil((seconds + .115) * 44100)]
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', '44100',
                        '-ac', '1', '-i', 'pipe:0', '-compression_level', '12',
                        '-metadata_header_padding', '0', str(target)], input=pcm, check=True)
        encoded = target.read_bytes()
        assert decode(encoded) == pcm
        pack.extend(struct.pack('>BBI', key, take['wire'], len(encoded)))
        pack.extend(encoded)
Path('strat-live.bin').write_bytes(pack)
print('Verified', len(lengths), 'lossless takes,', len(pack), 'bytes')
