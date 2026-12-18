import { describe, expect, test } from 'vitest';
import { enhance } from '../src/index';
import { page, send, useEndpoint } from './helpers';

const endpoint = useEndpoint();

const signup = () => `
  <form action="${endpoint.url}" method="post">
    <label>Email <input id="email" name="email" value="x" aria-describedby="hint"></label>
    <span id="hint">We never share it.</span>
    <label for="name">Name</label> <input id="name" name="name">
    <label><input type="radio" name="topic" value="Sales"> Sales</label>
    <label><input type="radio" name="topic" value="Help"> Help</label>
    <input type="checkbox" name="tags[]" value="a">
    <input name="address[street]">
    <input type="hidden" name="plan" value="pro">
    <button>Send</button>
  </form>`;

const errorFor = (name: string) =>
  document.querySelector<HTMLElement>(`[data-midfielder-error="${name}"]`);
const status = () => document.querySelector('.midfielder-status')!.textContent!;

describe('answers the form refuses (422)', () => {
  test('puts each message next to its field and focuses the first', async () => {
    const form = page(signup());
    enhance(form);
    endpoint.invalid({ name: 'name is required.', email: 'email must be an email address.' });

    const event = await send(form);

    expect(event.detail).toMatchObject({
      code: 'invalid',
      status: 422,
      errors: { name: 'name is required.', email: 'email must be an email address.' },
    });
    expect(form.dataset.midfielderState).toBe('error');

    const email = form.querySelector('#email')!;
    const message = errorFor('email')!;
    expect(message.className).toBe('midfielder-error');
    expect(message.textContent).toBe('email must be an email address.');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(email.getAttribute('aria-describedby')).toBe(`hint ${message.id}`);
    // After the label, not inside it, where it would become part of the name.
    expect(message.previousElementSibling).toBe(email.closest('label'));
    expect(errorFor('name')!.previousElementSibling).toBe(form.querySelector('#name'));

    expect(document.activeElement).toBe(email);
    expect(status()).toBe('Some answers need fixing.');
  });

  test('keeps what the sender typed', async () => {
    const form = page(signup());
    enhance(form);
    const name = form.querySelector<HTMLInputElement>('#name')!;
    name.value = 'Ana';
    endpoint.invalid({ email: 'email must be an email address.' });

    await send(form);

    expect(name.value).toBe('Ana');
  });

  test('marks a group once, after its last choice', async () => {
    const form = page(signup());
    enhance(form);
    endpoint.invalid({ topic: 'Choose a topic.' });

    await send(form);

    const radios = [...form.querySelectorAll('[name=topic]')];
    expect(form.querySelectorAll('.midfielder-error')).toHaveLength(1);
    expect(errorFor('topic')!.previousElementSibling).toBe(radios[1]!.closest('label'));
    for (const radio of radios) {
      expect(radio.getAttribute('aria-invalid')).toBe('true');
      expect(radio.getAttribute('aria-describedby')).toBe(errorFor('topic')!.id);
    }
    expect(document.activeElement).toBe(radios[0]);
  });

  test('finds list and nested fields by the name Midfielder gives them', async () => {
    const form = page(signup());
    enhance(form);
    endpoint.invalid({ tags: 'Pick a tag.', address: 'address is required.' });

    await send(form);

    expect(form.querySelector('[name="tags[]"]')!.nextElementSibling).toBe(errorFor('tags'));
    expect(form.querySelector('[name="address[street]"]')!.nextElementSibling).toBe(
      errorFor('address'),
    );
  });

  test('shows messages about fields nobody can see in the status', async () => {
    const form = page(signup());
    enhance(form);
    endpoint.invalid({ plan: 'plan must be one of the choices.', company: 'company is required.' });

    await send(form);

    expect(status()).toContain('plan must be one of the choices.');
    expect(status()).toContain('company is required.');
    expect(form.querySelector('.midfielder-error')).toBeNull();
  });

  test("uses the page's own element for a field's message", async () => {
    const form = page(signup());
    form.insertAdjacentHTML('beforeend', '<b id="own" data-midfielder-error="email"></b>');
    enhance(form);
    endpoint.invalid({ email: 'email must be an email address.' });

    await send(form);

    const own = form.querySelector('#own')!;
    expect(own.textContent).toBe('email must be an email address.');
    expect(form.querySelector('#email')!.getAttribute('aria-describedby')).toBe('hint own');
    expect(form.querySelectorAll('.midfielder-error')).toHaveLength(1);

    await send(form);

    expect(own.isConnected).toBe(true);
    expect(own.textContent).toBe('');
  });

  test("clears a field's message when its answer changes, and all of them when sent", async () => {
    const form = page(signup());
    enhance(form);
    const email = form.querySelector<HTMLInputElement>('#email')!;
    endpoint.invalid({ email: 'email must be an email address.', name: 'name is required.' });
    await send(form);

    email.dispatchEvent(new Event('input', { bubbles: true }));

    expect(errorFor('email')).toBeNull();
    expect(email.hasAttribute('aria-invalid')).toBe(false);
    expect(email.getAttribute('aria-describedby')).toBe('hint');
    expect(errorFor('name')).not.toBeNull();

    await send(form);

    expect(form.querySelector('.midfielder-error, [aria-invalid]')).toBeNull();
    expect(form.querySelector('#name')!.hasAttribute('aria-describedby')).toBe(false);
  });

  test('destroy() takes the messages away', async () => {
    const form = page(signup());
    const before = form.outerHTML;
    const handle = enhance(form);
    endpoint.invalid({ email: 'email must be an email address.' });
    await send(form);

    handle.destroy();

    expect(form.outerHTML).toBe(before);
  });
});

describe('other refusals', () => {
  test.each([
    [404, 'not_found'],
    [410, 'closed'],
    [403, 'limit_reached'],
    [403, 'not_accepted'],
    [403, 'captcha_failed'],
    [429, 'rate_limited'],
    [413, 'too_large'],
    [400, 'invalid_body'],
  ])('%i %s tells the sender and keeps the answers', async (httpStatus, code) => {
    const form = page(signup());
    enhance(form);
    const name = form.querySelector<HTMLInputElement>('#name')!;
    name.value = 'Ana';
    endpoint.refuse(httpStatus, code);

    const event = await send(form);

    expect(event.type).toBe('midfielder:error');
    expect(event.detail).toMatchObject({ code, status: httpStatus, errors: {} });
    expect(status()).toBe(event.detail.message);
    expect(status()).not.toBe('');
    expect(name.value).toBe('Ana');
  });

  test('an answer that is not JSON is a server error', async () => {
    const form = page(signup());
    enhance(form);
    endpoint.answer(502, '<h1>Bad gateway</h1>');

    const event = await send(form);

    expect(event.detail).toMatchObject({ code: 'server', status: 502 });
    expect(status()).not.toBe('');
  });

  test("a crashed server's own errors are not about fields", async () => {
    const form = page(signup());
    form.insertAdjacentHTML('beforeend', '<input name="detail">');
    enhance(form);
    // How Phoenix answers an exception.
    endpoint.answer(500, { errors: { detail: 'Internal Server Error' } });

    const event = await send(form);

    expect(event.detail).toMatchObject({ code: 'server', status: 500, errors: {} });
    expect(status()).not.toContain('Internal Server Error');
    expect(form.querySelector('[aria-invalid]')).toBeNull();
  });

  test('no answer is a network error, and the form can be sent again', async () => {
    const form = page(signup());
    // Nothing listens on port 9 (discard).
    form.setAttribute('action', 'http://127.0.0.1:9/f/k3x9p2qa');
    enhance(form);

    const event = await send(form);

    expect(event.detail).toMatchObject({ code: 'network', status: 0 });
    expect(status()).not.toBe('');
    expect(form.hasAttribute('aria-busy')).toBe(false);

    form.setAttribute('action', endpoint.url);
    expect((await send(form)).type).toBe('midfielder:success');
  });

  test('messages can be replaced, for another language', async () => {
    const form = page(signup());
    enhance(form, { messages: { closed: 'Dit formulier is gesloten.' } });
    endpoint.refuse(410, 'closed');

    const event = await send(form);

    expect(status()).toBe('Dit formulier is gesloten.');
    expect(event.detail.message).toBe('Dit formulier is gesloten.');
  });

  test('preventDefault on midfielder:error leaves the page alone', async () => {
    const form = page(signup());
    enhance(form);
    form.addEventListener('midfielder:error', (event) => event.preventDefault());
    endpoint.invalid({ email: 'email must be an email address.' });

    await send(form);

    expect(form.querySelector('.midfielder-error, [aria-invalid]')).toBeNull();
    expect(status()).toBe('');
  });
});
