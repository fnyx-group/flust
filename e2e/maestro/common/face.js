/* global http, FACE, ANSWER */
// Shows a face, `match` or `nomatch`, to the simulator's Face ID (scripts/simulator-face.ts).
const shown = http.post(FACE, { body: ANSWER });
if (!shown.ok) throw new Error(`No face was shown: ${shown.status}`);
