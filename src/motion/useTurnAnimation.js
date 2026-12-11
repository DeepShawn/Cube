import { useLayoutEffect, useRef, useState } from 'react';

export function useTurnAnimation(transition) {
  const pending = useRef([]), request = useRef(0), active = useRef(null);
  const previous = useRef(transition);
  const [frame, setFrame] = useState(null);
  useLayoutEffect(() => {
    if (previous.current === transition) return;
    previous.current = transition;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    function clear() {
      cancelAnimationFrame(request.current);
      request.current = 0;
      pending.current = [];
      active.current = null;
      setFrame(null);
    }
    if (!transition || preference.matches || (Array.isArray(transition) && !transition.length)) {
      clear();
      return;
    }
    pending.current.push(...(Array.isArray(transition) ? transition : [transition]));
    function tick(now) {
      if (!active.current) {
        const next = pending.current.shift();
        if (!next) {
          request.current = 0;
          setFrame(null);
          return;
        }
        active.current = {...next, start: now};
      }
      const {start, duration = 240, ...turn} = active.current;
      const time = Math.min(1, (now - start) / Math.max(80, duration / (1 + pending.current.length * .32)));
      setFrame({...turn, progress: time * time * (3 - 2 * time)});
      if (time === 1) active.current = null;
      request.current = requestAnimationFrame(tick);
    }
    if (!request.current) {
      const first = pending.current[0];
      setFrame({...first, progress: 0});
      request.current = requestAnimationFrame(tick);
    }
    const update = () => { if (preference.matches) clear(); };
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, [transition]);
  useLayoutEffect(() => () => cancelAnimationFrame(request.current), []);
  return frame;
}

export function useReplayTurn(step, moves, state, invert, revision = moves) {
  const last = useRef(null);
  const [turn, setTurn] = useState(null);
  useLayoutEffect(() => {
    const previous = last.current;
    last.current = {step, state, revision};
    if (!previous || previous.revision !== revision || Math.abs(step - previous.step) !== 1) {
      setTurn(null);
    } else {
      const move = step > previous.step ? moves[step - 1] : invert(moves[step]);
      setTurn({from: previous.state, to: state, move});
    }
  }, [step, revision]);
  return turn;
}
