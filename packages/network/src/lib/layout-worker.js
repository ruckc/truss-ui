// The layout worker (#447): computes a layout off the main thread. Started by layout-client.ts through Vite's `?worker` import, as a
// same-origin script (no blob: URL, no eval), so a CSP with `worker-src 'self'` allows it. Plain JavaScript: the import's `external=.marko`
// parameter (see layout-client.ts) makes Vite's transform read the file as JavaScript, so it has no TypeScript syntax.
import { handle } from './layout.js';

self.onmessage = (e) => self.postMessage(handle(e.data));
