import { score, colors } from '../../components/fugue';
import styles from '../../styles/Projects.module.css';

export default function PianoRoll() {
  return (
    <svg
      data-piano-roll=""
      className={styles.roll}
      viewBox="0 0 500 198"
      role="img"
      aria-label="Three voices entering in bars 1, 5 and 11 of Shostakovich’s Fugue in A major"
    >
      <defs>
        <pattern id="beats" width="35" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 10V0H35" fill="none" stroke="#9eedc5" opacity=".24" />
        </pattern>
      </defs>
      <rect width="500" height="198" fill="url(#beats)" />
      {score
        .filter((n) => n.step < 112)
        .map((n) => (
          <rect
            key={n.part + '-' + n.step}
            data-midi={n.pitch}
            x={n.step * 4.375}
            y={(90 - n.pitch) * 4.7}
            width={n.duration * 4.375 - 0.65}
            height="4.3"
            rx="1"
            fill={colors[n.part]}
          />
        ))}
    </svg>
  );
}
