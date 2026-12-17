'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { usePlayer } from './usePlayer';
import FuguePanel from './FuguePanel';
import { harmony } from './fugue';
import { scoreIndex } from './piano';
import styles from '../styles/Header.module.css';

export default function Header() {
  const pathname = usePathname();
  return pathname === '/' ? null : <ReadingHeader />;
}

function lightNotes(pitch: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll(`[data-midi="${pitch}"]`).forEach((note) => {
    note.animate([{ fill: '#fff', opacity: 1 }, {}], { duration: 650 });
  });
}

function ReadingHeader() {
  const player = usePlayer('off', lightNotes);
  const pathname = usePathname();
  const { piano, progress } = player;
  useEffect(() => {
    function scroll() {
      const max = document.documentElement.scrollHeight - innerHeight;
      progress.current = max > 0 ? 4 * Math.min(1, Math.max(0, scrollY / max)) : 0;
      piano.current?.move(scoreIndex(progress.current));
    }
    scroll();
    window.addEventListener('scroll', scroll, { passive: true });
    return () => window.removeEventListener('scroll', scroll);
  }, [pathname, piano, progress]);
  return <SiteHeader player={player} />;
}

export function SiteHeader({ player }: { player: ReturnType<typeof usePlayer> }) {
  const { status, step, start, stop } = player;
  const pathname = usePathname();
  const home = pathname === '/';
  const [open, setOpen] = useState(false);
  const controls = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function close(e: PointerEvent) {
      if (!controls.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const soundText = {
    ready: 'Sound on',
    loading: 'Loading',
    playing: 'Sound on',
    off: home ? 'Sound off' : 'Play piano',
    blocked: 'Tap to play',
    error: 'Retry audio',
  };
  const enabled = ['ready', 'loading', 'playing'].includes(status);
  return (
    <header className={styles.header} data-home={home}>
      <Link className={styles.logo} href={home ? '#intro' : '/'} aria-label="Taegyun Kwon home">
        tk<span>.</span>
      </Link>
      <nav aria-label="Main navigation">
        {['About', 'Publications', 'Projects', 'Art'].map((name) => (
          <Link
            href={'/' + name.toLowerCase()}
            aria-current={pathname.startsWith('/' + name.toLowerCase()) ? 'page' : undefined}
            key={name}
          >
            {name}
          </Link>
        ))}
        <a href="/pdf/TGK_Resume.pdf" target="_blank" rel="noopener noreferrer">
          CV ↗
        </a>
      </nav>
      <div
        ref={controls}
        className={styles.controls}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        <button
          className={styles.sound}
          aria-pressed={enabled}
          onClick={() => (enabled ? stop() : start())}
        >
          <span className={styles.bars} data-playing={status === 'playing'} aria-hidden="true">
            {[6, 13, 20, 10, 15, 6].map((h, i) => (
              <i
                key={i}
                style={{ height: enabled || !home ? h : 3, animationDelay: '-' + i * 0.175 + 's' }}
              />
            ))}
          </span>
          {soundText[status]}
        </button>
        <button
          className={styles.expand}
          aria-label="Fugue analysis, playback and volume"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span className={styles.now}>
            {status === 'playing' ? `m. ${Math.floor(step / 8) + 1} · ${harmony(step).symbol}` : 'Op. 87/7'}
          </span>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path stroke="currentColor" d="m2 5 5 5 5-5" />
          </svg>
        </button>
        {open && <FuguePanel player={player} close={() => setOpen(false)} />}
      </div>
    </header>
  );
}
