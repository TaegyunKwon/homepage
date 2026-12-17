'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createPiano, isBlack, scoreIndex } from './piano';
import styles from '../styles/Home.module.css';

const keys = Array.from({ length: 39 }, (_, i) => i + 48);
const pitches = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
type Sound = 'ready' | 'loading' | 'blocked' | 'playing' | 'off' | 'error';

export default function Performance({ names }: { names: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef<HTMLDivElement>(null);
  const piano = useRef<ReturnType<typeof createPiano>>();
  const progress = useRef(0);
  const sound = useRef<Sound>('ready');
  const volume = useRef(0.65);
  const strikes = useRef(new Map<number, number>());
  const [status, setStatus] = useState<Sound>('ready');
  const [chapter, setChapter] = useState(0);
  const [open, setOpen] = useState(false);

  const change = useCallback((value: Sound) => {
    sound.current = value;
    setStatus(value);
  }, []);

  const stop = useCallback(() => {
    piano.current?.close();
    piano.current = undefined;
    change('off');
  }, [change]);

  const start = useCallback(
    (key?: number) => {
      if (piano.current) {
        if (sound.current === 'blocked') void piano.current.resume().catch(stop);
        if (key != null) piano.current.manual(key);
        return;
      }
      change('loading');
      try {
        const instrument = createPiano((note, strength) => {
          strikes.current.set(note, performance.now());
          const visible = note < 48 ? note + 12 * Math.ceil((48 - note) / 12) : note;
          const button = keysRef.current?.children[visible - 48];
          button?.animate([{ backgroundColor: strength > 0.35 ? '#5affb4' : '#3ab589' }, {}], {
            duration: 540,
          });
        });
        piano.current = instrument;
        const timeout = window.setTimeout(() => {
          if (piano.current === instrument && sound.current === 'loading' && instrument.blocked())
            change('blocked');
        }, 500);
        instrument
          .start(scoreIndex(progress.current), volume.current, key)
          .then(() => {
            if (piano.current === instrument) change('playing');
          })
          .catch(() => {
            if (piano.current === instrument) {
              stop();
              change('error');
            }
          })
          .finally(() => window.clearTimeout(timeout));
      } catch {
        stop();
        change('error');
      }
    },
    [change, stop],
  );

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let cancelled = false;
    const sections = Array.from(document.querySelectorAll<HTMLElement>('.' + styles.chapter));
    function update() {
      const height = Math.max(1, sections[1].offsetTop - sections[0].offsetTop);
      const p = Math.max(0, Math.min(sections.length - 1, window.scrollY / height));
      progress.current = p;
      piano.current?.move(scoreIndex(p));
      setChapter(Math.round(p));
      sections.forEach((item, i) => {
        const distance = Math.abs(p - i);
        item.style.setProperty('--fade', Math.round(p) === i ? String(1 - distance ** 3 * 2) : '0');
        item.style.setProperty('--offset', (i - p) * 7 + 'svh');
        item.inert = Math.round(p) !== i;
      });
    }
    function gesture() {
      if (sound.current === 'ready') start();
    }
    function wheel(e: WheelEvent) {
      if (e.deltaY && !e.ctrlKey) gesture();
    }
    function key(e: KeyboardEvent) {
      if (
        ['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End', ' '].includes(e.key) &&
        !(e.target instanceof HTMLButtonElement) &&
        !(e.target instanceof HTMLInputElement)
      )
        gesture();
    }
    function unlock(event: TouchEvent) {
      // The sound button handles its own click after touchend. Resuming here
      // would change its action to mute before that click arrives.
      if (event.target instanceof Element && event.target.closest('.' + styles.sound)) return;
      if (sound.current === 'blocked' || sound.current === 'loading')
        void piano.current?.resume().catch(stop);
    }
    function visibility() {
      if (document.hidden && piano.current) stop();
    }
    update();
    import('./stage')
      .then(({ createStage }) => {
        if (!cancelled && canvas.current) dispose = createStage(canvas.current, progress, strikes.current);
      })
      .catch(() => {
        /* Keep the rendered poster if 3D is unavailable. */
      });
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    window.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('keydown', key);
    window.addEventListener('touchend', unlock);
    window.addEventListener('touchmove', gesture, { passive: true });
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelled = true;
      dispose?.();
      piano.current?.close();
      piano.current = undefined;
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('touchmove', gesture);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [start, stop]);

  const next = (chapter + 1) % names.length;
  const soundText = {
    ready: 'Sound on',
    loading: 'Loading',
    playing: 'Sound on',
    off: 'Sound off',
    blocked: 'Tap to play',
    error: 'Retry audio',
  };
  const enabled = ['ready', 'loading', 'playing'].includes(status);
  return (
    <>
      <canvas className={styles.canvas} ref={canvas} aria-hidden="true" />
      <header className={styles.header}>
        <a className={styles.logo} href="#intro" aria-label="Taegyun Kwon home">
          tk<span>.</span>
        </a>
        <nav aria-label="Main navigation">
          {names.slice(1).map((name) => (
            <Link href={'/' + name.toLowerCase()} key={name}>
              {name}
            </Link>
          ))}
          <a href="/pdf/TGK_Resume.pdf" target="_blank" rel="noopener noreferrer">
            CV ↗
          </a>
        </nav>
        <div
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
                <i key={i} style={{ height: enabled ? h : 3, animationDelay: '-' + i * 0.175 + 's' }} />
              ))}
            </span>
            {soundText[status]}
          </button>
          <button
            className={styles.expand}
            aria-label="Volume and piano credits"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path stroke="currentColor" d="m2 5 5 5 5-5" />
            </svg>
          </button>
          {open && (
            <div className={styles.popover}>
              <label>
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
              <a href="/piano/credits.txt" target="_blank" rel="noopener noreferrer">
                Piano by Alexander Holm ↗
              </a>
            </div>
          )}
        </div>
      </header>
      <div className={styles.dock}>
        <a
          className={styles.scroll}
          href={'#' + names[next].toLowerCase()}
          onClick={() => {
            if (sound.current !== 'off') start();
          }}
        >
          <span style={{ transform: next ? '' : 'rotate(180deg)' }}>↓</span>
          {!next ? 'Back to top' : chapter ? names[next] : 'Scroll to play'}
        </a>
        <div className={styles.keyboard} ref={keysRef} role="group" aria-label="Play piano">
          {keys.map((note) => (
            <button
              key={note}
              className={isBlack(note) ? styles.black : styles.white}
              aria-label={pitches[note % 12] + (Math.floor(note / 12) - 1)}
              onPointerDown={(e) => {
                if (e.button === 0) start(note);
              }}
              onPointerEnter={(e) => {
                if (e.buttons === 1 && e.pointerType === 'mouse') start(note);
              }}
              onClick={(e) => {
                if (!e.detail) start(note);
              }}
            />
          ))}
        </div>
        <div className={styles.count}>
          <strong>0{chapter + 1}</strong>
          <span />0{names.length}
        </div>
      </div>
    </>
  );
}
