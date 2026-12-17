'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { harmony } from './fugue';
import { createLight } from './light';
import { SiteHeader } from './Header';
import header from '../styles/Header.module.css';
import { usePlayer } from './usePlayer';
import { createStage, type Strike } from './stage';
import styles from '../styles/Home.module.css';

export default function Performance({ names }: { names: string[] }) {
  const surface = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [spectrum] = useState(createLight);
  const strikes = useRef(new Map<number, Strike>());
  const [chapter, setChapter] = useState(0);
  const measure = useRef(0);
  const reset = useCallback(() => strikes.current.clear(), []);
  const onNote = useCallback(
    (note: number, part: number, seconds: number, level: number) => {
      const start = performance.now();
      // Deposit every onset, even if two voices strike the same note in one frame.
      spectrum.expose(note, level, seconds, start);
      strikes.current.set(note, { part, start, until: start + seconds * 1000 });
    },
    [spectrum],
  );
  const player = usePlayer('ready', onNote, reset);
  const { piano, sound, start, stop, step } = player;
  useEffect(() => {
    measure.current = step;
  }, [step]);
  useEffect(() => {
    const dispose = createStage(
      surface.current!,
      canvas.current!,
      measure,
      spectrum,
      strikes.current,
      start,
      () => piano.current?.spectrum(),
      () => piano.current?.position(),
    );
    const sections = Array.from(document.querySelectorAll<HTMLElement>('.' + styles.chapter));
    function update() {
      const height = Math.max(1, sections[1].offsetTop - sections[0].offsetTop);
      const p = Math.max(0, Math.min(sections.length - 1, window.scrollY / height));
      setChapter(Math.round(p));
      sections.forEach((item, i) => {
        item.style.setProperty('--fade', Math.round(p) === i ? '1' : '0');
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
        !e.defaultPrevented &&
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
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    window.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('keydown', key);
    window.addEventListener('touchend', unlock);
    window.addEventListener('touchmove', gesture, { passive: true });

    return () => {
      dispose();

      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('touchmove', gesture);
    };
  }, [start, stop, piano, sound, spectrum]);

  const next = (chapter + 1) % names.length;
  return (
    <>
      <canvas className={styles.canvas} ref={surface} aria-hidden="true" />
      <canvas
        ref={canvas}
        className={styles.canvas}
        tabIndex={0}
        role="button"
        aria-label="Play along with the fugue. Drag across the notes or strings or use keys 1 to 9."
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
          if (e.repeat) return;
          if (/^[1-9]$/.test(e.key)) start(Number(e.key) - 1);
          if (e.key === 'Enter' || e.key === ' ') start(4);
        }}
        onClick={(e) => {
          if (e.detail === 0) start(4);
        }}
      />
      <SiteHeader player={player} />
      <div className={styles.dock}>
        <a
          className={styles.scroll}
          href={'#' + names[next].toLowerCase()}
          onClick={() => {
            if (sound.current === 'ready' || sound.current === 'blocked') start();
          }}
        >
          <svg
            viewBox="0 0 13 40"
            width="13"
            height="40"
            fill="none"
            stroke="currentColor"
            style={{ transform: next ? '' : 'rotate(180deg)' }}
            aria-hidden="true"
          >
            <path d="M6.5 1V38M1 31L6.5 38L12 31" />
          </svg>
          {!next
            ? 'Back to top'
            : chapter || player.status === 'ended'
              ? names[next]
              : 'Scroll to play'}
        </a>
        <div className={styles.prompt}>
          <span>{harmony(step).labels.join(' · ')}</span>
          <i />
          {player.status === 'ended' ? 'Free play' : 'Drag to play along'}
        </div>
        <div className={styles.count} aria-label={`Section ${chapter + 1} of ${names.length}`}>
          {names.map((name, i) => (
            <a
              href={'#' + name.toLowerCase()}
              key={name}
              aria-label={name}
              aria-current={chapter === i ? 'step' : undefined}
            >
              {['I', 'II', 'III', 'IV', 'V'][i]}
            </a>
          ))}
        </div>
      </div>
    </>
  );
}
