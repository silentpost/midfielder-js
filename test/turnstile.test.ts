import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { enhance } from '../src/index';
import { attach, file, page, send, settled, useEndpoint } from './helpers';

const endpoint = useEndpoint();

// Cloudflare's script can't run here, so this stands in for it: a widget
// puts a hidden input with a one-time token in its container, and a reset
// makes a new token.
class FakeTurnstile {
  private tokens = 0;
  private widgets = new Map<string, HTMLElement>();

  render = (container: HTMLElement, options: { sitekey?: string } = {}) => {
    const sitekey = options.sitekey ?? container.dataset.sitekey;
    const id = `cf-${this.widgets.size + 1}`;
    this.widgets.set(id, container);
    container.innerHTML = `<input type="hidden" name="cf-turnstile-response" data-for="${sitekey}">`;
    this.issue(container);
    return id;
  };

  reset = (widget: string | HTMLElement) => {
    const container = typeof widget === 'string' ? this.widgets.get(widget) : widget;
    if (!container) throw new Error(`Nothing to reset found for ${widget}`);
    this.issue(container);
  };

  remove = (id: string) => {
    this.widgets.get(id)!.innerHTML = '';
  };

  private issue(container: HTMLElement) {
    container.querySelector('input')!.value = `token-${++this.tokens}`;
  }
}

const form = (extra = '', attributes = '') =>
  page(`
    <form action="${endpoint.url}" method="post" ${attributes}>
      <input name="email" value="x">
      ${extra}
      <button>Send</button>
    </form>`);
const widget = '<div class="cf-turnstile" data-sitekey="site-key"></div>';
const scripts = () => document.querySelectorAll('script[src*="challenges.cloudflare.com"]');
const tokens = () =>
  endpoint.received.map(
    ({ fields }) => fields.find(([name]) => name === 'cf-turnstile-response')?.[1],
  );

let turnstile: FakeTurnstile;
beforeEach(() => {
  turnstile = new FakeTurnstile();
});
afterEach(() => {
  delete (window as any).turnstile;
  scripts().forEach((script) => script.remove());
});

const loaded = () => ((window as any).turnstile = turnstile);

describe('the token', () => {
  test('is sent, kept after a 422, and replaced once it was used', async () => {
    const page = form(widget);
    loaded();
    enhance(page);
    await settled();

    endpoint.invalid({ email: 'email must be an email address.' });
    await send(page);
    await send(page);
    await send(page);

    expect(tokens()).toEqual(['token-1', 'token-1', 'token-2']);
  });

  test.each([
    [403, 'captcha_failed'],
    [403, 'limit_reached'],
    [413, 'too_large'],
    [500, 'server'],
  ])('is replaced after %i %s, when Cloudflare has seen it', async (status, code) => {
    const page = form(widget);
    loaded();
    enhance(page);
    await settled();

    endpoint.refuse(status, code);
    await send(page);
    await send(page);

    expect(tokens()).toEqual(['token-1', 'token-2']);
  });

  test.each([
    [429, 'rate_limited'],
    [403, 'not_accepted'],
    [410, 'closed'],
  ])('is kept after %i %s, refused before the check', async (status, code) => {
    const page = form(widget);
    loaded();
    enhance(page);
    await settled();

    endpoint.refuse(status, code);
    await send(page);
    await send(page);

    expect(tokens()).toEqual(['token-1', 'token-1']);
  });

  test('is kept when a file is refused before sending', async () => {
    const page = form(widget);
    loaded();
    enhance(page);
    await settled();

    attach(page, 'cv', [file('cv.pdf', 11 * 1024 * 1024)]);
    await send(page);
    attach(page, 'cv', []);
    await send(page);

    expect(tokens()).toEqual(['token-1']);
  });

  test('works with a widget the page rendered itself', async () => {
    const page = form(widget);
    loaded();
    turnstile.render(page.querySelector<HTMLElement>('.cf-turnstile')!);
    enhance(page);
    await settled();

    await send(page);
    await send(page);

    expect(tokens()).toEqual(['token-1', 'token-2']);
  });
});

describe('the widget', () => {
  test("is rendered when Cloudflare's script ran before the form was there", async () => {
    loaded();
    const page = form(widget);
    enhance(page);
    await settled();

    expect(page.querySelector('[name=cf-turnstile-response]')).not.toBeNull();
  });

  test("loads Cloudflare's script once when the page has none", async () => {
    const page = form(widget);
    enhance(page);
    const other = page.cloneNode(true) as HTMLFormElement;
    document.body.append(other);
    enhance(other);

    expect(scripts()).toHaveLength(1);

    loaded();
    scripts()[0]!.dispatchEvent(new Event('load'));
    await settled();

    expect(document.querySelectorAll('[name=cf-turnstile-response]')).toHaveLength(2);
  });

  test("is left to the page's own Turnstile script", async () => {
    const page = form(widget);
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    document.head.append(script);
    enhance(page);
    const container = page.querySelector<HTMLElement>('.cf-turnstile')!;

    // Cloudflare's script renders the widgets on the page in a timer that
    // it starts when it loads.
    loaded();
    let renders = 0;
    const render = turnstile.render;
    turnstile.render = (...args) => (renders++, render(...args));
    setTimeout(() => turnstile.render(container), 0);
    script.dispatchEvent(new Event('load'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(scripts()).toHaveLength(1);
    expect(renders).toBe(1);
  });

  test('is added before the button when the form has only a site key', async () => {
    loaded();
    const page = form('', 'data-midfielder-turnstile="my-key"');
    const handle = enhance(page);
    await settled();

    const input = page.querySelector<HTMLInputElement>('[name=cf-turnstile-response]')!;
    expect(input.dataset.for).toBe('my-key');
    expect(page.querySelector('button')!.previousElementSibling).toBe(input.parentElement);

    await send(page);
    expect(tokens()).toEqual(['token-1']);

    handle.destroy();
    expect(page.querySelector('[name=cf-turnstile-response]')).toBeNull();
  });

  test('takes the site key as an option', async () => {
    loaded();
    const page = form();
    enhance(page, { turnstileSiteKey: 'my-key' });
    await settled();

    expect(page.querySelector<HTMLElement>('[name=cf-turnstile-response]')!.dataset.for).toBe(
      'my-key',
    );
  });

  test('is added when the site key comes later', async () => {
    loaded();
    const page = form();
    const handle = enhance(page);

    handle.setOptions({ turnstileSiteKey: 'my-key' });
    handle.setOptions({ turnstileSiteKey: 'my-key', reset: false });
    await settled();

    expect(page.querySelectorAll('[data-for=my-key]')).toHaveLength(1);
  });

  test('a form without Turnstile loads nothing', () => {
    enhance(form());

    expect(scripts()).toHaveLength(0);
  });

  test('a script that never loads does not stop the form', async () => {
    const page = form(widget);
    enhance(page);
    scripts()[0]!.dispatchEvent(new Event('error'));

    expect((await send(page)).type).toBe('midfielder:success');
  });
});
