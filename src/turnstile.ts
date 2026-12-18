interface Turnstile {
  render(container: HTMLElement): string | undefined;
  reset(widget: HTMLElement): void;
  remove(widget: string): void;
}

const ORIGIN = 'https://challenges.cloudflare.com/turnstile/';

// Midfielder answers these before it checks the token with Cloudflare, so
// the token can be sent again. After anything else it's used up.
const KEEPS_TOKEN = new Set([
  'invalid',
  'rate_limited',
  'closed',
  'not_accepted',
  'not_found',
  'invalid_body',
]);

export interface Widget {
  /** Gets a new token if the last one was used up by an answer with `code`. */
  answered(code: string): void;
  remove(): void;
}

/**
 * Sees to a form's Turnstile widget: the `.cf-turnstile` element in it, or
 * one added before the submit button when there's a `siteKey`. Loads
 * Cloudflare's script if the page doesn't, and renders the widget if
 * Cloudflare's script hasn't.
 */
export function setUpTurnstile(form: HTMLFormElement, siteKey?: string): Widget | null {
  const own = form.querySelector<HTMLElement>('.cf-turnstile');
  if (!own && !siteKey) return null;

  const container = own ?? addContainer(form, siteKey!);
  let rendered: string | undefined;
  let removed = false;

  whenLoaded((turnstile) => {
    // Cloudflare's script renders widgets with the class cf-turnstile in a
    // timer it starts when it loads; this one runs after it.
    setTimeout(() => {
      if (!removed && container.childElementCount === 0) rendered = turnstile.render(container);
    });
  });

  return {
    answered(code) {
      if (!KEEPS_TOKEN.has(code) && container.childElementCount > 0) api()?.reset(container);
    },
    remove() {
      removed = true;
      if (rendered) api()?.remove(rendered);
      if (!own) container.remove();
    },
  };
}

const api = () => (window as { turnstile?: Turnstile }).turnstile;

function addContainer(form: HTMLFormElement, siteKey: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'midfielder-turnstile';
  container.dataset.sitekey = siteKey;

  const button = form.querySelector('button:not([type=button], [type=reset]), input[type=submit]');
  if (button) button.before(container);
  else form.append(container);
  return container;
}

function whenLoaded(callback: (turnstile: Turnstile) => void) {
  const turnstile = api();
  if (turnstile) return callback(turnstile);

  let script = document.querySelector<HTMLScriptElement>(`script[src^="${ORIGIN}"]`);
  if (!script) {
    script = document.createElement('script');
    script.src = `${ORIGIN}v0/api.js?render=explicit`;
    script.async = true;
    document.head.append(script);
  }
  script.addEventListener('load', () => {
    const turnstile = api();
    if (turnstile) callback(turnstile);
  });
}
