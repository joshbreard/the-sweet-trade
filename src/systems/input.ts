/**
 * Central keyboard state. Systems poll `down()`; one-shot presses use
 * `consume()` so two systems never react to the same tap.
 */
export function createInput(): {
  down: (code: string) => boolean;
  consume: (code: string) => boolean;
} {
  const held = new Set<string>();
  const pressed = new Set<string>();

  window.addEventListener('keydown', (e) => {
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
    pressed.clear();
  });

  return {
    down: (code) => held.has(code),
    consume: (code) => {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
  };
}

export type Input = ReturnType<typeof createInput>;
