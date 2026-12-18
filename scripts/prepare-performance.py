"""Convert a SORI expressive S2P render to a compact score-indexed browser part."""
import argparse
import json
import math
from pathlib import Path

data = Path(__file__).resolve().parents[1] / "data"
score = [
    [4 * bar + offset / 2, pitch, duration / 2, bar]
    for bar, measure in enumerate(json.loads((data / "fugue.json").read_text()))
    for offset, voice, pitch, duration, velocity in measure["notes"]
]
parser = argparse.ArgumentParser()
parser.add_argument("render", type=Path, nargs="?", help="regression output from expressive_infer")
args = parser.parse_args()
if not args.render:
    print(json.dumps(dict(score_notes=score, bpm=128, method="reg", seed=1208)))
    raise SystemExit

result = json.loads(args.render.read_text())
if result["method"] != "reg" or result["nominal_bpm"] != 128:
    raise ValueError("Expected the regression take at 128 quarter notes per minute")
rows = sorted(result["notes"])
if [r[0] for r in rows] != list(range(len(score))):
    raise ValueError("Every written note must have exactly one prediction")
packed = []
for i, pitch, onset, velocity, release, end in rows:
    if not (pitch == score[i][1] and 0 <= onset < release <= end and
            math.isfinite(end) and 1 <= velocity <= 127):
        raise ValueError(f"Invalid performance at note {i}")
    packed.append([round(onset * 1000), velocity, round((release-onset)*1000), round((end-release)*1000)])
(data / 'performance.json').write_text('[\n' + ',\n'.join(
    json.dumps(row, separators=(',', ':')) for row in packed
) + '\n]\n')
