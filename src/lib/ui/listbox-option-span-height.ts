function optionTopInList(list: HTMLElement, opt: HTMLElement): number {
  const listRect = list.getBoundingClientRect();
  const optRect = opt.getBoundingClientRect();
  return optRect.top - listRect.top + list.scrollTop;
}

function optionBottomInList(list: HTMLElement, opt: HTMLElement): number {
  return optionTopInList(list, opt) + opt.offsetHeight;
}

/**
 * Largest list viewport height that (a) does not exceed {@link availableHeight}
 * and (b) equals the distance from the top edge of some option to the bottom
 * edge of the last option. If the full content fits without scrolling, returns
 * the natural content height so no empty gap remains below the last row.
 */
export function computeFittedListHeight(list: HTMLElement, availableHeight: number): number {
  const available = Math.max(0, availableHeight);
  const options = [...list.querySelectorAll<HTMLElement>('[role="option"]')];

  if (options.length === 0) {
    return Math.min(list.scrollHeight, available);
  }

  const last = options[options.length - 1]!;
  const lastBottom = optionBottomInList(list, last);
  const fullContent = list.scrollHeight;

  if (fullContent <= available) {
    return fullContent;
  }

  let best = 0;
  for (const opt of options) {
    const span = lastBottom - optionTopInList(list, opt);
    if (span <= available && span > best) {
      best = span;
    }
  }

  return best > 0 ? best : available;
}

/** Apply inline height so {@link list}.clientHeight matches `targetClientHeight`. */
export function applyListClientHeight(
  list: HTMLElement,
  targetClientHeight: number,
): { clientHeight: number; styleHeight: number } {
  let styleHeight = targetClientHeight;
  list.style.height = `${styleHeight}px`;
  let clientHeight = list.clientHeight;
  if (clientHeight !== targetClientHeight) {
    styleHeight += targetClientHeight - clientHeight;
    list.style.height = `${styleHeight}px`;
    clientHeight = list.clientHeight;
  }
  return { clientHeight, styleHeight };
}
