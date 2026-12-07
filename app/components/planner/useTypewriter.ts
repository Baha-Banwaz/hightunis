"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

/**
 * Types each phrase out, holds it, deletes it and moves on to the next, for a
 * placeholder that shows what to write. Starts from the first phrase in full,
 * which is also what renders on the server and while `enabled` is false.
 *
 * Pass a stable array (a module constant). Pause it with `enabled` while the
 * field cannot be seen or already has text: nothing runs then. With reduced
 * motion, whole phrases swap every few seconds instead of being typed.
 */
export function useTypewriter(phrases: readonly string[], enabled: boolean): string {
  const reduceMotion = useReducedMotion();
  const [text, setText] = useState(phrases[0] ?? "");

  useEffect(() => {
    if (!enabled || phrases.length === 0) return;
    let index = 0;

    if (reduceMotion) {
      const id = setInterval(() => {
        index = (index + 1) % phrases.length;
        setText(phrases[index]!);
      }, 4000);
      return () => clearInterval(id);
    }

    let length = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const phrase = phrases[index]!;
      if (!deleting) {
        length += 1;
        setText(phrase.slice(0, length));
        if (length >= phrase.length) {
          deleting = true;
          timer = setTimeout(tick, 2200);
        } else {
          // A little unevenness reads as typing rather than a ticker.
          timer = setTimeout(tick, 40 + Math.random() * 45);
        }
      } else {
        length -= 1;
        setText(phrase.slice(0, length));
        if (length <= 0) {
          deleting = false;
          index = (index + 1) % phrases.length;
          timer = setTimeout(tick, 380);
        } else {
          timer = setTimeout(tick, 20);
        }
      }
    };
    timer = setTimeout(tick, 500);
    return () => clearTimeout(timer);
  }, [enabled, reduceMotion, phrases]);

  return text;
}
