// How the page and the SoulTree component talk to each other.

/** Dispatch on `window` to open the Soul Tree control panel. */
export const OPEN_CONTROLS_EVENT = 'soul-tree:open-controls';

/** On <body> while the control panel is open (the home page fades out its
 *  frame and links). */
export const CONTROLS_OPEN_CLASS = 'soul-tree-controls-open';
