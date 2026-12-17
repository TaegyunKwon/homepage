import { useCallback, useEffect, useRef, useState } from 'react';
import { createPiano, scoreIndex } from './piano';
type Sound = 'ready' | 'loading' | 'blocked' | 'playing' | 'off' | 'error';

export function usePlayer(initial: 'ready' | 'off', onNote: (note: number, strength: number) => void) {
  const piano = useRef<ReturnType<typeof createPiano>>();
  const progress = useRef(0);
  const sound = useRef<Sound>(initial);
  const volume = useRef(0.65);
  const [status, setStatus] = useState<Sound>(initial);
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
        const instrument = createPiano(onNote);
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
    [change, stop, onNote],
  );

  useEffect(() => {
    function visibility() {
      if (document.hidden && piano.current) stop();
    }
    document.addEventListener('visibilitychange', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      piano.current?.close();
      piano.current = undefined;
    };
  }, [stop]);
  return { piano, progress, sound, volume, status, stop, start };
}
