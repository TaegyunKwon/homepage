import { pointOnCircle } from './triangle';
import { colors, entries, harmony, parts, sounding } from './fugue';
import { wavelength } from './light';
import type { usePlayer } from './usePlayer';
import styles from '../styles/Header.module.css';

function point(i: number, r: number) {
  const { x, y } = pointOnCircle(i, r);
  return [60 + x, 60 + y].map((x) => Number(x.toFixed(3)));
}

// Keep each outline at its pitch coordinates even during a transition.
// The labels and sounding rings still report the current beat immediately.
const outlines = Array.from({ length: 12 }, (_, root) =>
  [3, 4].map((third) => {
    const pcs = [root, (root + third) % 12, (root + 7) % 12];
    return { key: pcs.join(','), points: pcs.map((i) => point(i, 39).join(',')).join(' ') };
  }),
).flat();

export default function FuguePanel({
  player,
  close,
}: {
  player: ReturnType<typeof usePlayer>;
  close: () => void;
}) {
  const { step, listen, stop, volume, reverb, piano, follow, toggleFollow, status } = player;
  const playing = status === 'playing';
  const bar = Math.floor(step / 8) + 1;
  const entry = entries.filter((e) => e.bar <= bar).pop()!;
  const { pcs, labels, symbol, minor } = harmony(step);
  return (
    <section className={styles.popover} aria-label="Fugue listening guide">
      <div className={styles.row}>
        <div>
          <h2>Fugue in A major</h2>
          <p>Dmitri Shostakovich · Op. 87 No. 7</p>
        </div>
        <button onClick={close} aria-label="Close listening guide" className={styles.close}>
          ×
        </button>
      </div>
      <div className={styles.diagram}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="39" fill="none" stroke="#fff3" />
          {outlines.map(({ key, points }) => (
            <polygon
              key={key}
              points={points}
              opacity={key === pcs.join(',') ? 1 : 0}
              stroke="var(--mint)"
              fill="#eed6ad17"
              strokeWidth="1.25"
            />
          ))}
          {Array.from({ length: 12 }, (_, i) => {
            const [cx, cy] = point(i, 39),
              [x, y] = point(i, 53);
            const j = pcs.indexOf(i);
            return (
              <g key={i} fill={j >= 0 ? 'var(--mint)' : '#65716d'}>
                <circle cx={cx} cy={cy} r={j >= 0 ? 3 : 1.6} />
                {playing && sounding[step].has(i) && (
                  <circle cx={cx} cy={cy} r={5.7} fill="none" stroke="white" strokeWidth="1.3" />
                )}
                {j >= 0 && (
                  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="10">
                    {labels[j]}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div>
          <strong>{symbol}</strong>
          <p>{labels.join(' · ')}</p>
          <small>{pcs.map((pc) => Math.round(wavelength(60 + pc))).join(' · ')} nm</small>
          <small>{minor ? '{0, 3, 7}' : '{0, 4, 7}'} semitones</small>
        </div>
      </div>
      <div className={styles.voices} role="group" aria-label="Focus a voice">
        <span>Focus</span>
        {parts.map((part, i) => (
          <button
            key={part}
            style={{ color: colors[i] }}
            aria-pressed={player.focus === i}
            onClick={() => player.toggleFocus(i)}
          >
            <span aria-hidden="true">● </span>
            {part}
          </button>
        ))}
      </div>
      <div className={styles.transport}>
        <button onClick={() => (playing ? stop() : listen(status === 'ended' ? 1 : bar))}>
          {playing ? 'Stop' : status === 'ended' ? 'Replay' : 'Play'}
        </button>
        <input
          aria-label="Measure"
          type="range"
          min="1"
          max="99"
          value={bar}
          onChange={(e) => listen(Number(e.target.value))}
        />
        <span>{bar} / 99</span>
      </div>
      <div className={styles.row}>
        <select
          aria-label="Jump to entry"
          value={entry.bar}
          onChange={(e) => listen(Number(e.target.value))}
        >
          {entries.map((e) => (
            <option key={e.bar} value={e.bar}>
              m. {e.bar} · {e.label}
            </option>
          ))}
        </select>
        <button onClick={() => listen(1)}>↺ Start</button>
      </div>
      <p className={styles.note}>{entry.text}</p>
      <div className={styles.options}>
        <label className={styles.follow}>
          <input
            type="checkbox"
            checked={follow}
            onChange={(e) => toggleFollow(e.target.checked)}
          />
          Follow scroll tempo
        </label>
        <label
          className={styles.follow}
          title="Shape subject entries, balance overlapping voices and ease into the final chord"
        >
          <input
            type="checkbox"
            defaultChecked={player.phrasing.current}
            onChange={(e) => {
              player.phrasing.current = e.target.checked;
              piano.current?.phrase(e.target.checked);
            }}
          />
          Phrasing
        </label>
      </div>
      <label className={styles.row}>
        Volume
        <input
          type="range"
          min="0"
          max="1"
          step=".01"
          defaultValue={volume.current}
          onChange={(e) => {
            volume.current = Number(e.target.value);
            piano.current?.volume(volume.current);
          }}
        />
      </label>
      <label className={styles.row}>
        Reverb
        <input
          type="range"
          min="0"
          max="1"
          step=".01"
          defaultValue={reverb.current}
          onChange={(e) => {
            reverb.current = Number(e.target.value);
            piano.current?.reverb(reverb.current);
          }}
        />
      </label>
      <div className={styles.links}>
        <a
          href="https://qualifications.pearson.com/content/dam/pdf/A%20Level/Music/2013/Teaching%20and%20learning%20materials/music-set-works-unit-6-25-shostakovich-prelude-and-fugue-in-a-op-87-no-7.pdf"
          target="_blank"
          rel="noopener noreferrer"
        >
          Analysis ↗
        </a>
        <a
          href="https://www.alexanderpeppe.com/midi/320-shostakovich-op-87-fugue-07-bd446d1b/"
          target="_blank"
          rel="noopener noreferrer"
        >
          MIDI source ↗
        </a>
        <a href="/piano/credits.txt" target="_blank" rel="noopener noreferrer">
          Credits ↗
        </a>
      </div>
    </section>
  );
}
