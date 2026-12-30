// Wait only for the shell, not for a changing tint, rotating record or lyrics.
// An interrupted CSS transition may finish well before its nominal duration.
export function waitForFold(element: HTMLElement, deadline: number, finish: () => void) {
  const transitions = deadline === 0 ? [] : element.getAnimations?.().filter(animation =>
    "transitionProperty" in animation &&
    ["opacity", "transform", "clip-path", "height"].includes(String(animation.transitionProperty)));
  let active = true;
  function cancel() {
    active = false;
    window.clearTimeout(timer);
  }
  function complete() {
    if (!active) return;
    cancel();
    finish();
  }
  const timer = window.setTimeout(complete, transitions?.length === 0 ? 0 : deadline);
  if (transitions?.length) void Promise.allSettled(transitions.map(item => item.finished)).then(complete);
  return cancel;
}
