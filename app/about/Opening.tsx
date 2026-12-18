'use client';

import { usePerformance } from '../../components/Performance';
import { score } from '../../components/fugue';
import styles from '../../styles/About.module.css';

const lines = ['Subject', 'Answer'].map((label, part) => {
  const start = part * 32;
  const notes = score.filter((n) => n.part === part && n.step >= start && n.step < start + 32);
  return { label, start, notes };
});

export default function Opening() {
  const { listen, status, step, stop } = usePerformance();
  return (
    <div className={styles.opening} role="group" aria-label="Compare the opening of the fugue">
      {lines.map(({ label, start, notes }) => {
        const bar = start / 8 + 1;
        const active = status === 'playing' && step >= start && step < start + 32;
        return (
          <button
            key={label}
            aria-label={active ? `Stop playback of the ${label}` : `Play from bar ${bar}, ${label}`}
            onClick={() => (active ? stop() : listen(bar))}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path fill="currentColor" d={active ? 'M2 2h8v8H2z' : 'M2 1l9 5-9 5z'} />
            </svg>
            {label}
            <svg viewBox="0 0 328 36" aria-hidden="true">
              {notes.map(({ step: at, pitch, duration }) => {
                const playing = active && step >= at && step < at + duration;
                return (
                  <circle
                    key={at}
                    cx={9 + (at - start) * 10}
                    cy={18 - (pitch - 70) * 1.15}
                    r={playing ? 4 : 2.1}
                    data-playing={playing || undefined}
                  />
                );
              })}
            </svg>
            <span>m. {bar}</span>
          </button>
        );
      })}
    </div>
  );
}
