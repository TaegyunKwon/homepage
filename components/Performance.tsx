'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { harmony } from './fugue';
import { createMemory } from './memory';
import { createLight } from './light';
import { SiteHeader } from './Header';
import header from '../styles/Header.module.css';
import type { KeyGate } from './piano';
import { usePlayer } from './usePlayer';
import { createStage, type Strike } from './stage';
import styles from '../styles/Home.module.css';

const Player = createContext<ReturnType<typeof usePlayer> | null>(null);

// The layout owns the audio device, light history and gesture surface.
// Route changes move the instrument but never restart the performance.
export default function Performance({ children }: { children: React.ReactNode }) {
  const home = usePathname() === '/';
  const surface = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pitchLabel = useRef<HTMLDivElement>(null);
  const [memory] = useState(createMemory);
  const [spectrum] = useState(createLight);
  const strikes = useRef(new Map<number, Strike>());
  const measure = useRef(0);
  const reset = useCallback(() => {
    memory.clear();
    strikes.current.clear();
    spectrum.releaseKeys(performance.now());
  }, [spectrum, memory]);
  const onNote = useCallback(
    (
      note: number,
      part: number,
      seconds: number,
      level: number,
      pedal: number,
      index?: number,
      gate?: KeyGate,
    ) => {
      const start = performance.now();
      // Deposit every onset, even if two voices strike the same note in one frame.
      if (index != null) memory.record(index, level, start);
      const voice = spectrum.expose(note, level, seconds, start, pedal);
      const strike = { part, start, until: start + seconds * 1000 };
      if (gate)
        gate.shorten = (duration) => {
          voice.held = Math.min(voice.held, duration);
          strike.until = start + voice.held * 1000;
        };
      const roll = document.querySelector('[data-piano-roll]');
      if (roll && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        roll.querySelectorAll(`[data-midi="${note}"]`).forEach((key) => {
          key.animate([{ fill: '#fff', opacity: 1 }, {}], { duration: 650 });
        });
      }
      strikes.current.set(note, strike);
    },
    [spectrum, memory],
  );
  const player = usePlayer('ready', onNote, reset);
  const { piano, start, step } = player;
  useEffect(() => {
    measure.current = step;
  }, [step]);
  useEffect(() => {
    return createStage(
      surface.current!,
      canvas.current!,
      pitchLabel.current!,
      measure,
      spectrum,
      memory,
      strikes.current,
      start,
      () => piano.current?.spectrum(),
      () => piano.current?.position(),
    );
  }, [start, piano, spectrum, memory]);
  return (
    <Player.Provider value={player}>
      <div className={styles.instrument} data-reading={!home}>
        <canvas className={styles.canvas} ref={surface} aria-hidden="true" />
        <canvas
          ref={canvas}
          className={styles.canvas}
          tabIndex={0}
          role="button"
          aria-label="Play along with the fugue. Drag across the notes or particles or use keys 1 to 9."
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
        <div ref={pitchLabel} className={styles.pitchLabel} aria-hidden="true">
          <span>
            <em />
            <small />
          </span>
          <div>
            <span /> Hz<i>·</i>
            <span /> nm
          </div>
        </div>
      </div>
      <SiteHeader player={player} />
      {children}
    </Player.Provider>
  );
}

export function usePerformance() {
  return useContext(Player)!;
}

export function HomeNavigation({ names }: { names: string[] }) {
  const player = usePerformance();
  const { step, piano, sound, start, stop } = player;
  const [chapter, setChapter] = useState(0);
  useEffect(() => {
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
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('touchmove', gesture);
    };
  }, [start, stop, piano, sound]);

  const next = (chapter + 1) % names.length;
  function visit(e: React.MouseEvent<HTMLAnchorElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (sound.current === 'ready' || sound.current === 'blocked') start();
    document.getElementById(e.currentTarget.hash.slice(1))?.scrollIntoView();
  }
  return (
    <>
      <div className={styles.dock}>
        <Link
          className={styles.scroll}
          href={'#' + names[next].toLowerCase()}
          scroll={false}
          onClick={visit}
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
        </Link>
        <div className={styles.prompt}>
          <span>{harmony(step).labels.join(' · ')}</span>
          <i />
          {player.status === 'ended' ? 'Free play' : 'Drag to play along'}
        </div>
        <div className={styles.count} aria-label={`Section ${chapter + 1} of ${names.length}`}>
          {names.map((name, i) => (
            <Link
              scroll={false}
              onClick={visit}
              href={'#' + name.toLowerCase()}
              key={name}
              aria-label={name}
              aria-current={chapter === i ? 'step' : undefined}
            >
              {['I', 'II', 'III', 'IV', 'V'][i]}
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
