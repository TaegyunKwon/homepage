'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { colors } from './fugue';
import { SiteHeader } from './Header';
import header from '../styles/Header.module.css';
import { usePlayer } from './usePlayer';
import { isBlack, scoreIndex } from './piano';
import styles from '../styles/Home.module.css';

const keys = Array.from({ length: 56 }, (_, i) => i + 36);
const pitches = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export default function Performance({ names }: { names: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef<HTMLDivElement>(null);
  const strikes = useRef(new Map<number, { until: number; part: number }>());
  const [chapter, setChapter] = useState(0);
  const reset = useCallback(() => {
    strikes.current.clear();
    keysRef.current?.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  }, []);
  const onNote = useCallback((note: number, part: number, seconds: number) => {
    const duration = seconds * 1000;
    strikes.current.set(note, { part, until: performance.now() + duration });
    const button = keysRef.current?.children[note - 36];
    button?.getAnimations().forEach((a) => a.cancel());
    const backgroundColor = colors[part] ?? '#ffffff';
    button?.animate([{ backgroundColor }, { backgroundColor, offset: duration / (duration + 160) }, {}], {
      duration: duration + 160,
    });
  }, []);
  const player = usePlayer('ready', onNote, reset);
  const { progress, piano, sound, start, stop } = player;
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
    function gesture(event?: Event) {
      if (event?.target instanceof Element && event.target.closest('header')) return;
      if (sound.current === 'ready') start();
    }
    function wheel(e: WheelEvent) {
      if (e.target instanceof Element && e.target.closest('header')) return;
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
      if (event.target instanceof Element && event.target.closest('.' + header.sound)) return;
      if (sound.current === 'blocked' || sound.current === 'loading')
        void piano.current?.resume().catch(stop);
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

    return () => {
      cancelled = true;
      dispose?.();

      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('touchmove', gesture);
    };
  }, [start, stop, piano, progress, sound]);

  const next = (chapter + 1) % names.length;
  return (
    <>
      <canvas className={styles.canvas} ref={canvas} aria-hidden="true" />
      <SiteHeader player={player} />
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
