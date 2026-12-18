import { afterAll, afterEach, beforeAll } from 'vitest';
import { Endpoint } from './endpoint';

/** Starts a fake endpoint for the tests of a file. */
export function useEndpoint(): Endpoint {
  const endpoint = new Endpoint();
  beforeAll(() => endpoint.start());
  afterAll(() => endpoint.stop());
  afterEach(() => {
    endpoint.received = [];
    endpoint.preflights = 0;
    document.body.innerHTML = '';
  });
  return endpoint;
}

/** Puts `html` in the page and returns its form. */
export function page(html: string): HTMLFormElement {
  document.body.innerHTML = html;
  return document.querySelector('form')!;
}

/** Resolves with the next event called `name` on `target`. */
export function next<T = any>(target: EventTarget, name: string): Promise<CustomEvent<T>> {
  return new Promise((resolve) =>
    target.addEventListener(name, (event) => resolve(event as CustomEvent<T>), { once: true }),
  );
}

/** Lets listeners that run after ours, and the default handling, finish. */
export const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Submits the form as a person would and waits for the answer. */
export async function send(form: HTMLFormElement): Promise<CustomEvent> {
  const done = Promise.race([next(form, 'midfielder:success'), next(form, 'midfielder:error')]);
  form.requestSubmit();
  const event = await done;
  await settled();
  return event;
}

/**
 * Puts files in what `form` sends. jsdom can't fill in a file input, so
 * they join the FormData the way a page could add them itself.
 */
export function attach(form: HTMLFormElement, field: string, files: File[]) {
  form.addEventListener('midfielder:submit', ({ detail: { data } }) => {
    data.delete(field);
    for (const file of files) data.append(field, file);
  });
}

export function file(name: string, bytes: number): File {
  return new File([new Uint8Array(bytes)], name);
}
