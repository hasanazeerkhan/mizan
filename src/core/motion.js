// Motion helpers shared by the shell and the apps. The curves and durations live in styles.css
// (--ease-*, --dur-*); this file only decides *which* animation plays.
import { useRef } from 'react';
import { flushSync } from 'react-dom';

export const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const canViewTransition = () => typeof document !== 'undefined' && typeof document.startViewTransition === 'function';

// Change pages (home ⇄ an app ⇄ settings) with a shared-axis slide: forward = in from the right,
// back = in from the left. `before` (e.g. loading the app's code) finishes first, so the
// animation shows the real page instead of a loading line.
let navSeq = 0;
export async function navigate(update, { dir = 'forward', before } = {}) {
  if (before) {
    try { await before(); } catch { /* the lazy screen will retry and show its own fallback */ }
  }
  if (!canViewTransition() || reduceMotion()) {
    update();
    return;
  }
  const root = document.documentElement;
  const seq = ++navSeq;
  root.dataset.nav = dir;
  const t = document.startViewTransition(() => {
    flushSync(update);
    window.scrollTo(0, 0);
  });
  t.finished.finally(() => { if (seq === navSeq) delete root.dataset.nav; });
}

// Which way did a value move? Returns 'step-next' / 'step-prev' after it changes ('' at first),
// for content that should slide in from the side you're heading to (tabs, months, days).
// Works for numbers and for ISO dates / months (they sort as strings).
export function useStep(value) {
  const ref = useRef({ value, cls: '' });
  if (ref.current.value !== value) {
    ref.current = { value, cls: value > ref.current.value ? 'step-next' : 'step-prev' };
  }
  return ref.current.cls;
}

// Play an exit animation for an element React is about to remove: put a lifeless copy in its
// place with the `leaving` class, and drop it once the CSS animation is done. Call it from a
// layout-effect cleanup (the element is still on screen then).
export function leaveClone(el, ms = 240) {
  if (!el || !el.parentNode || reduceMotion()) return;
  const clone = el.cloneNode(true);
  // Keep what was on screen: typed values and scroll positions don't survive cloneNode.
  const from = el.querySelectorAll('*');
  const to = clone.querySelectorAll('*');
  from.forEach((n, i) => {
    const c = to[i];
    if (!c) return;
    if ('value' in n && (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT')) {
      c.value = n.value;
      if (n.type === 'checkbox' || n.type === 'radio') c.checked = n.checked;
    }
    c.removeAttribute('id');
  });
  clone.classList.add('leaving');
  clone.setAttribute('aria-hidden', 'true');
  clone.inert = true;
  el.parentNode.insertBefore(clone, el.nextSibling);
  if (el.scrollTop) clone.scrollTop = el.scrollTop;
  from.forEach((n, i) => { if (n.scrollTop && to[i]) to[i].scrollTop = n.scrollTop; });
  setTimeout(() => clone.remove(), ms);
}
