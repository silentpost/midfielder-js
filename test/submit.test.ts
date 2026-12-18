import { describe, expect, test, vi } from 'vitest';
import { enhance } from '../src/index';
import { next, page, send, settled, useEndpoint } from './helpers';

const endpoint = useEndpoint();

const contact = (attributes = '') => `
  <form action="${endpoint.url}" method="post" ${attributes}>
    <input name="email" value="ana@example.com">
    <input name="hobby_k7q2" value="" tabindex="-1">
    <button name="intent" value="quote">Send</button>
  </form>`;

describe('sending', () => {
  test('posts the fields, the spam trap included, and asks for JSON', async () => {
    const form = page(contact());
    enhance(form);

    const event = await send(form);

    expect(event.type).toBe('midfielder:success');
    expect(endpoint.received).toHaveLength(1);
    expect(endpoint.received[0]!.headers.accept).toBe('application/json');
    expect(endpoint.received[0]!.fields).toEqual([
      ['email', 'ana@example.com'],
      ['hobby_k7q2', ''],
    ]);
  });

  test('sends a filled-in spam trap as it is, so bots are caught', async () => {
    const form = page(contact());
    form.querySelector<HTMLInputElement>('[name=hobby_k7q2]')!.value = 'chess';
    enhance(form);

    await send(form);

    expect(endpoint.received[0]!.fields).toContainEqual(['hobby_k7q2', 'chess']);
  });

  test('includes the button that was clicked', async () => {
    const form = page(contact());
    enhance(form);

    const done = next(form, 'midfielder:success');
    form.querySelector('button')!.click();
    await done;

    expect(endpoint.received[0]!.fields).toContainEqual(['intent', 'quote']);
  });

  test('works on a form with a field called "action"', async () => {
    const form = page(contact());
    form.insertAdjacentHTML('beforeend', '<input name="action" value="call me">');
    enhance(form);

    await send(form);

    expect(endpoint.received[0]!.fields).toContainEqual(['action', 'call me']);
  });

  test.each(['style', 'dataset', 'elements'])('works on a form with a field called "%s"', async (name) => {
    const form = page(contact());
    form.insertAdjacentHTML('beforeend', `<input name="${name}" value="plain">`);
    // Browsers put a field in the place of the form's property of the same
    // name; jsdom doesn't.
    Object.defineProperty(form, name, { value: form.querySelector(`[name=${name}]`) });
    enhance(form);

    endpoint.invalid({ [name]: 'Not that one.' });
    await send(form);
    expect(document.activeElement!.getAttribute('name')).toBe(name);
    await send(form);

    expect(form.getAttribute('data-midfielder-state')).toBe('success');
    expect(form.querySelector('.midfielder-status')!.textContent).not.toBe('');
  });

  test('ignores a second submit while the first is on its way', async () => {
    const form = page(contact());
    enhance(form);

    const done = next(form, 'midfielder:success');
    form.requestSubmit();
    form.requestSubmit();
    expect(form.dataset.midfielderState).toBe('submitting');
    expect(form.getAttribute('aria-busy')).toBe('true');
    await done;
    await settled();

    expect(endpoint.received).toHaveLength(1);
    expect(form.hasAttribute('aria-busy')).toBe(false);
  });

  test('leaves a submit that the page already cancelled alone', async () => {
    const form = page(contact());
    form.addEventListener('submit', (event) => event.preventDefault());
    enhance(form);

    form.requestSubmit();

    expect(form.dataset.midfielderState).toBeUndefined();
  });

  test('leaves a button with its own formaction to the browser', () => {
    const form = page(contact());
    const button = form.querySelector('button')!;
    button.setAttribute('formaction', 'https://elsewhere.example/');
    enhance(form);

    let prevented: boolean | undefined;
    document.addEventListener(
      'submit',
      (event) => {
        prevented = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    button.click();

    expect(prevented).toBe(false);
  });

  test('midfielder:submit can change what is sent, or stop it', async () => {
    const form = page(contact());
    enhance(form);

    form.addEventListener('midfielder:submit', (event) => event.detail.data.set('page', '/contact'), {
      once: true,
    });
    await send(form);
    expect(endpoint.received[0]!.fields).toContainEqual(['page', '/contact']);

    form.addEventListener('midfielder:submit', (event) => event.preventDefault(), { once: true });
    form.requestSubmit();
    expect(form.dataset.midfielderState).not.toBe('submitting');
  });

  test('after destroy() the browser submits the form again', () => {
    const form = page(contact());
    const before = form.outerHTML;
    enhance(form).destroy();
    expect(form.outerHTML).toBe(before);

    let prevented: boolean | undefined;
    form.addEventListener('submit', (event) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    });
    form.requestSubmit();

    expect(prevented).toBe(false);
  });

  test('destroy() stops an upload that is on its way', async () => {
    const form = page(contact());
    const handle = enhance(form);
    let ended = false;
    for (const name of ['midfielder:success', 'midfielder:error'])
      form.addEventListener(name, () => (ended = true));

    form.requestSubmit();
    handle.destroy();
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(ended).toBe(false);
  });

  test('enhancing a form twice keeps one listener and takes the new options', async () => {
    const form = page(contact());
    const first = enhance(form, { successMessage: 'One' });
    const second = enhance(form, { successMessage: 'Two' });

    await send(form);

    expect(second).toBe(first);
    expect(endpoint.received).toHaveLength(1);
    expect(form.querySelector('.midfielder-status')!.textContent).toBe('Two');
  });
});

describe('success', () => {
  test('empties the form and thanks the sender in a live region', async () => {
    const form = page(contact());
    const email = form.querySelector<HTMLInputElement>('[name=email]')!;
    enhance(form);
    const status = form.querySelector('.midfielder-status')!;
    expect(status.getAttribute('role')).toBe('status');
    expect(status.textContent).toBe('');

    email.value = 'typed@example.com';
    await send(form);

    expect(status.textContent).not.toBe('');
    expect(form.dataset.midfielderState).toBe('success');
    expect(email.value).toBe('ana@example.com');
  });

  test('keeps the answers with reset: false', async () => {
    const form = page(contact());
    const email = form.querySelector<HTMLInputElement>('[name=email]')!;
    enhance(form, { reset: false });

    email.value = 'typed@example.com';
    await send(form);

    expect(email.value).toBe('typed@example.com');
  });

  test('takes the message from the option, or from the data attribute', async () => {
    let form = page(contact('data-midfielder-success="We reply within a day."'));
    enhance(form);
    await send(form);
    expect(form.querySelector('.midfielder-status')!.textContent).toBe('We reply within a day.');

    form = page(contact('data-midfielder-success="We reply within a day."'));
    enhance(form, { successMessage: 'Got it.' });
    await send(form);
    expect(form.querySelector('.midfielder-status')!.textContent).toBe('Got it.');
  });

  test("writes into the page's own status element", async () => {
    const form = page(contact());
    form.insertAdjacentHTML('afterbegin', '<p id="mine" data-midfielder-status></p>');
    enhance(form, { successMessage: 'Got it.' });

    await send(form);

    expect(document.querySelector('#mine')!.textContent).toBe('Got it.');
    expect(form.querySelectorAll('[role=status]')).toHaveLength(1);
  });

  test('goes to the redirect page, from the data attribute or the option', async () => {
    let form = page(contact('data-midfielder-redirect="#thanks"'));
    enhance(form);
    await send(form);
    expect(location.hash).toBe('#thanks');

    form = page(contact());
    enhance(form, { redirect: '#sent' });
    await send(form);
    expect(location.hash).toBe('#sent');
  });

  test('does not send again while the redirect page loads', async () => {
    // jsdom reports that it can't go to another page.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const form = page(contact());
    const email = form.querySelector<HTMLInputElement>('[name=email]')!;
    enhance(form, { redirect: '/thanks' });
    email.value = 'typed@example.com';
    await send(form);
    expect(email.value).toBe('ana@example.com');

    form.requestSubmit();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(endpoint.received).toHaveLength(1);

    // Back from the other page, out of the browser's cache.
    window.dispatchEvent(new Event('pageshow'));
    await send(form);
    expect(endpoint.received).toHaveLength(2);
  });

  test('a redirect within the page leaves the form usable', async () => {
    const form = page(contact());
    enhance(form, { redirect: '#again' });

    await send(form);
    await send(form);

    expect(endpoint.received).toHaveLength(2);
  });

  test('preventDefault on midfielder:success skips the message and the reset', async () => {
    const form = page(contact());
    const email = form.querySelector<HTMLInputElement>('[name=email]')!;
    enhance(form);
    form.addEventListener('midfielder:success', (event) => event.preventDefault());

    email.value = 'typed@example.com';
    await send(form);

    expect(form.querySelector('.midfielder-status')!.textContent).toBe('');
    expect(email.value).toBe('typed@example.com');
  });
});
