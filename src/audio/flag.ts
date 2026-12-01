// Sound is a trial feature: hidden for everyone unless this browser was given `?sound=1` (and `?sound=0` takes it away
// again). The choice is kept on this device, so a tester opens the link once. Nothing about sound loads otherwise.
const KEY = 'betal-pachisi:sound-enabled';

/** Reads the address once at start-up (the query is lost when the reader moves between pages). */
export function captureSoundFlag(search: string = window.location.search): void {
  const asked = new URLSearchParams(search).get('sound');
  try {
    if (asked === '1') window.localStorage.setItem(KEY, '1');
    else if (asked === '0') window.localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the flag then lasts only while it is in the address */
  }
}

export function soundEnabled(search: string = window.location.search): boolean {
  const asked = new URLSearchParams(search).get('sound');
  if (asked === '0') return false;
  try {
    return window.localStorage.getItem(KEY) === '1' || asked === '1';
  } catch {
    return asked === '1';
  }
}
