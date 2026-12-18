// The build for a plain script tag: enhances the page's forms by itself and
// offers the functions as `window.Midfielder`.
import { enhanceAll } from './enhance-all';

export * from './index';

if (document.readyState === 'loading')
  document.addEventListener('DOMContentLoaded', () => enhanceAll(), { once: true });
else enhanceAll();
