import { enhance, type Handle } from './enhance';
import { endpoint } from './form';
import type { Options } from './options';

const HOST = 'midfielder.app';

/**
 * Enhances the forms inside `root` that post to Midfielder, and those with
 * a `data-midfielder` attribute. `data-midfielder="false"` leaves a form
 * alone. Forms that are already enhanced keep their options, unless there
 * are new `options`.
 */
export function enhanceAll(root: ParentNode = document, options?: Options): Handle[] {
  return Array.from(root.querySelectorAll('form'))
    .filter((form) => {
      const marked = form.getAttribute('data-midfielder');
      return marked === null ? postsToMidfielder(form) : marked !== 'false';
    })
    .map((form) => enhance(form, options));
}

function postsToMidfielder(form: HTMLFormElement): boolean {
  try {
    const { hostname, pathname } = endpoint(form);
    return hostname === HOST && /^\/f\/[^/]+\/?$/.test(pathname);
  } catch {
    return false; // An action that isn't a URL.
  }
}
