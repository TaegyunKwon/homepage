import { useCallback, useEffect, useRef, useState } from 'react';
import { defaultReverb } from './room';
import { createPiano } from './piano';
type Sound = 'ready' | 'loading' | 'blocked' | 'playing' | 'off' | 'error';

export function usePlayer(
  initial: 'ready' | 'off',
  onNote: Parameters<typeof createPiano>[0],
  reset?: () => void,
) {
  const [step, setStep] = useState(0);
  const [follow, setFollow] = useState(true);
  const [focus, setFocus] = useState<number | null>(null);
  const focusedPart = useRef<number | null>(null);
  const mode = useRef(true);
  const piano = useRef<ReturnType<typeof createPiano>>();
  const progress = useRef(0);
  const sound = useRef<Sound>(initial);
  const reverb = useRef(defaultReverb);
  const volume = useRef(0.65);
  const [status, setStatus] = useState<Sound>(initial);
  const change = useCallback((value: Sound) => {
    sound.current = value;
    setStatus(value);
  }, []);

  const stop = useCallback(() => {
    piano.current?.close();
    piano.current = undefined;
    reset?.();
    change('off');
  }, [change, reset]);

  const start = useCallback(
    (slot?: number, target?: number) => {
      if (piano.current) {
        if (sound.current === 'blocked') void piano.current.resume().catch(stop);
        if (target != null) piano.current.seek(target);
        if (slot != null) piano.current.manual(slot);
        return;
      }
      change('loading');
      try {
        const instrument = createPiano(onNote, setStep, reset);
        instrument.reverb(reverb.current);
        instrument.follow(mode.current);
        instrument.focus(focusedPart.current);
        piano.current = instrument;
        const timeout = window.setTimeout(() => {
          if (piano.current === instrument && sound.current === 'loading' && instrument.blocked())
            change('blocked');
        }, 500);
        instrument
          .start(target ?? 0, volume.current, slot)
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
    [change, stop, onNote, reset],
  );

  useEffect(() => {
    let previous = window.scrollY;
    function scroll() {
      const position = window.scrollY;
      piano.current?.move(Math.abs(position - previous) / Math.max(1, innerHeight));
      previous = position;
    }
    window.addEventListener('scroll', scroll, { passive: true });
    function visibility() {
      if (document.hidden && piano.current) stop();
    }
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('scroll', scroll);
      document.removeEventListener('visibilitychange', visibility);
      piano.current?.close();
      piano.current = undefined;
    };
  }, [stop]);
  function toggleFollow(enabled: boolean) {
    setFollow(enabled);
    mode.current = enabled;
    piano.current?.follow(enabled);
  }
  function listen(bar: number) {
    start(undefined, (bar - 1) * 8);
  }
  function toggleFocus(part: number) {
    const selected = focus === part ? null : part;
    focusedPart.current = selected;
    setFocus(selected);
    piano.current?.focus(selected);
  }
  return {
    focus,
    toggleFocus,
    step,
    follow,
    toggleFollow,
    listen,
    piano,
    progress,
    sound,
    volume,
    reverb,
    status,
    stop,
    start,
  };
}
