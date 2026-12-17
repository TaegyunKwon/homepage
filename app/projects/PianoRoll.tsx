import { melody } from '../../components/piano';
import styles from '../../styles/Projects.module.css';

// The same pitches that drive the home page, laid out as a piano roll.
export default function PianoRoll() {
  return (
    <svg className={styles.roll} viewBox="0 0 500 198" aria-hidden="true">
      <defs>
        <pattern id="beats" width="60" height="9" patternUnits="userSpaceOnUse">
          <path d="M0 9V0H60" fill="none" stroke="#9eedc5" opacity=".24" />
        </pattern>
      </defs>
      <rect width="500" height="198" fill="url(#beats)" />
      {melody.map((note, i) => (
        <rect
          key={i}
          data-midi={note}
          x={i * 15 + 2}
          y={(87 - note) * 9 + 1}
          width={i === 32 ? 18 : 13}
          height="7"
          rx="1.2"
          fill="currentColor"
        />
      ))}
      {[60, 55, 52, 48, 57, 52, 55, 48].map((note, i) => (
        <rect
          key={i}
          data-midi={note}
          x={i * 60 + 2}
          y={(74 - note) * 4 + 72}
          width={i % 2 ? 42 : 54}
          height="6"
          rx="1"
          fill="currentColor"
          opacity=".36"
        />
      ))}
    </svg>
  );
}
