"""Build the Op. 87/7 performance table. See analysis/fugue.md for source and method."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

import mido

parser = argparse.ArgumentParser()
parser.add_argument("midi", type=Path)
parser.add_argument("--sori", action="store_true", help="Check four-bar windows with piano_analysis")
args = parser.parse_args()
digest = hashlib.sha256(args.midi.read_bytes()).hexdigest()
assert digest == "894307c9bd3571c30677f804aaca27e2fddeb28e71dc754206b6a1be25899eaa"
source = mido.MidiFile(args.midi)
grid = source.ticks_per_beat // 2
bars = [[] for _ in range(99)]
for voice, track in enumerate(source.tracks[1:4]):
    ticks = 0
    held = {}
    for e in track:
        ticks += e.time
        if e.type == "note_on" and e.velocity:
            held[e.note] = (round(ticks/grid), e.velocity)
        elif e.type in ("note_on", "note_off"):
            start, velocity = held.pop(e.note)
            length = round(ticks/grid) - start
            assert length > 0
            bars[start//8].append([start % 8, voice, e.note, length, velocity])
    assert not held
for bar in bars:
    bar.sort()

# Chord changes on an eighth-note grid, not automatic claims about the local key.
# Prefer the longer context when a dyad alone permits multiple readings.
tones = "C C# D Eb E F F# G G# A Bb B".split()
changes = {
    1:"A",5:"E",9:"D 4A",10:"D 4A",11:"A",15:"E 4D",16:"E 4D",
    17:"C#m 4Bm",18:"C#m 4Bm",19:"A 6Bm",20:"A 2E 4A 6E",21:"F#m",25:"C#m",
    29:"Bm 4F#m",30:"Bm 4F#m",31:"C#m 4Bm",32:"C#m 4Bm 6A",33:"A",37:"E",
    41:"D 4A",42:"D 4A",43:"Am 2F 4Bb",44:"Dm 2F",45:"F 6Gm",46:"Dm 2C 4Bb 6C",
    47:"F",51:"Bb",55:"Eb 4Bb",56:"Eb 4Dm",57:"Eb 4Bb",58:"Cm",59:"Eb 1Gm 2Bb",
    60:"Eb",61:"C# 2F#m 6D",62:"A",66:"C 4A",67:"E 4C",68:"A",69:"A 4E",
    70:"A",76:"D",79:"A",83:"C",84:"A",85:"C# 6Bbm",86:"F# 6F#m",87:"F#m 4D",
    88:"F# 4D",89:"A 4F#m 6A",90:"A",91:"E",92:"A",93:"A 2C#m 4A 6C#m",
    94:"A",95:"A 2C#m 4A 6C#m",96:"A",
}

def triad(symbol):
    root = tones.index(symbol.rstrip("m"))
    return {(root+i)%12 for i in (0,3 if symbol.endswith("m") else 4,7)}

harmony = []
sounding = [[] for _ in range(792)]
for i, bar in enumerate(bars):
    transitions = {}
    for token in changes.get(i+1,"").split():
        transitions[int(token[0]) if token[0].isdigit() else 0] = token.lstrip("01234567")
    for tick in range(8):
        harmony.append(transitions[tick] if tick in transitions else harmony[-1])
    for offset, voice, pitch, length, velocity in bar:
        for t in range(i*8+offset,i*8+offset+length):
            sounding[t].append(pitch)
for i, pitches in enumerate(sounding):
    assert {n%12 for n in pitches} <= triad(harmony[i]), (i,pitches,harmony[i])

def phrase(start, voice):
    return [(8*i+t, d, n) for i, bar in enumerate(bars[start-1:start+3])
            for t, v, n, d, _ in bar if v==voice]

theme = phrase(1,0)
assert len(theme)==23
for start, voice, shift in [(5,1,-5),(11,2,-12),(21,1,-3),(33,1,-12),(37,0,-5),
                             (51,2,-23),(62,0,0),(70,1,-12)]:
    assert phrase(start,voice)==[(t,d,n+shift-int(start==21 and n%12==1)) for t,d,n in theme]
    print(start, voice, shift, harmony[(start-1)*8])
print("Subject",Counter(n%12 for t,d,n in theme),Counter(d for t,d,n in theme))
print("Voices",Counter(n[1] for b in bars for n in b))
print("Single-triad bars",sum(len(set(harmony[t:t+8]))==1 for t in range(0,792,8)))
print("11–14",Counter(len({p%12 for p in pitches}) for pitches in sounding[80:112]))
if args.sori:
    import numpy as np
    from piano_analysis.syntax import match_chord
    for start in (1,5,11,21,25,33,37,47,51,62,70,72,79,96):
        t = (start-1)*8
        histogram = np.bincount([p%12 for slot in sounding[t:t+32] for p in slot],minlength=12)
        root, quality, _, _ = match_chord(histogram, min(sounding[t])%12)
        chord = tones[root]+("m" if quality=="min" else "")
        assert quality in ("maj","min") and chord==harmony[t]
        print("SDK",start,chord)
rows = []
for i, bar in enumerate(bars):
    rows.append(json.dumps({"chords":harmony[8*i:8*i+8],"notes":bar},separators=(',',':')))
output = Path(__file__).resolve().parents[1]/"data"/"fugue.json"
output.write_text("[\n"+",\n".join(rows)+"\n]\n")

# Preserve the source's tempo shape independently of the relaxed playback tempo.
tempo = []
ticks = 0
for event in source.tracks[0]:
    ticks += event.time
    if event.type == "set_tempo":
        assert ticks % grid == 0
        tempo.append([ticks // grid, round(mido.tempo2bpm(event.tempo))])
assert tempo[0] == [0, 200]
output.with_name("tempo.json").write_text(json.dumps(tempo) + "\n")
