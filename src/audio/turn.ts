// A leaf was turned: the sound control answers with a soft rustle when sound is on. An event keeps the reader
// free of the sound engine, which loads only after the first tap (D-028).
export const TURN_EVENT = 'betal-pachisi:turn';

export function announceTurn() {
  window.dispatchEvent(new Event(TURN_EVENT));
}
