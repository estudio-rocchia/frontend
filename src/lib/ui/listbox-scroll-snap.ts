/** Lists being adjusted programmatically — ignore their scroll events. */
const programmaticScroll = new WeakSet<HTMLElement>();

function topPartialPeek(list: HTMLElement, options: HTMLElement[]) {
  const lr = list.getBoundingClientRect();
  for (const opt of options) {
    const r = opt.getBoundingClientRect();
    if (r.bottom <= lr.top + 1) continue;
    if (r.top >= lr.bottom - 1) break;
    const clipTop = lr.top - r.top;
    if (clipTop > 1 && clipTop < r.height - 1) {
      return { peek: r.bottom - lr.top, clipTop };
    }
    return null;
  }
  return null;
}

function applyScrollTop(list: HTMLElement, next: number) {
  if (list.scrollTop === next) return;
  programmaticScroll.add(list);
  list.scrollTop = next;
  requestAnimationFrame(() => programmaticScroll.delete(list));
}

/**
 * After the user stops scrolling a listbox, align so the topmost visible
 * option is either fully visible or fully hidden (never clipped by a few px).
 */
export function snapListboxScrollToWholeItems(list: HTMLElement) {
  const options = [...list.querySelectorAll<HTMLElement>('[role="option"]')];
  if (options.length === 0) return;

  const maxScroll = Math.max(0, list.scrollHeight - list.clientHeight);
  const current = list.scrollTop;

  if (current >= maxScroll - 2) {
    applyScrollTop(list, maxScroll);
    return;
  }

  const partial = topPartialPeek(list, options);
  if (!partial) return;

  const hideTarget = Math.min(maxScroll, Math.max(0, current + partial.peek));
  const showTarget = Math.min(maxScroll, Math.max(0, current - partial.clipTop));
  const next =
    Math.abs(hideTarget - current) <= Math.abs(showTarget - current)
      ? hideTarget
      : showTarget;
  applyScrollTop(list, next);
}

const SNAP_IDLE_MS = 120;

/** Returns an onScroll handler that snaps whole items after scroll idle. */
export function createListboxScrollSnapOnScroll() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (list: HTMLElement) => {
    if (programmaticScroll.has(list)) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (programmaticScroll.has(list)) return;
      snapListboxScrollToWholeItems(list);
    }, SNAP_IDLE_MS);
  };
}