import { describe, expect, test, vi } from 'vitest';
import { enhance, type FormState } from '../src/index';
import { attach, file, page, send, useEndpoint } from './helpers';

const endpoint = useEndpoint();
const contact = () => `
  <form action="${endpoint.url}" method="post">
    <input name="email" value="x">
    <input name="name">
    <button>Send</button>
  </form>`;

describe('the state of a form', () => {
  test('follows it from idle to an error, a fixed answer and success', async () => {
    const form = page(contact());
    const handle = enhance(form);
    const seen: FormState[] = [];
    expect(handle.state).toEqual({ status: 'idle', message: '', errors: {}, progress: null });
    const stop = handle.subscribe((state) => seen.push(state));

    endpoint.invalid({ email: 'Bad email.', name: 'Missing name.' });
    await send(form);
    expect(seen.map(({ status }) => status)).toEqual(['submitting', 'error']);
    expect(handle.state).toEqual({
      status: 'error',
      message: 'Some answers need fixing.',
      errors: { email: 'Bad email.', name: 'Missing name.' },
      progress: null,
    });

    form.querySelector('[name=email]')!.dispatchEvent(new Event('input', { bubbles: true }));
    expect(handle.state.errors).toEqual({ name: 'Missing name.' });

    await send(form);
    expect(handle.state).toMatchObject({ status: 'success', errors: {} });
    expect(handle.state.message).not.toBe('');

    const count = seen.length;
    stop();
    await send(form);
    expect(seen).toHaveLength(count);
  });

  test('has the upload progress while files are sent', async () => {
    const form = page(contact());
    attach(form, 'cv', [file('cv.pdf', 1024 * 1024)]);
    const handle = enhance(form);
    const progress: (number | null)[] = [];
    handle.subscribe((state) => progress.push(state.progress));

    await send(form);

    expect(progress).toContain(100);
    expect(handle.state.progress).toBeNull();
  });
});

describe('render: false', () => {
  test('leaves the messages to the page, but still moves to the first field', async () => {
    const form = page(contact());
    const handle = enhance(form, { render: false });
    expect(form.querySelector('[role=status]')).toBeNull();

    endpoint.invalid({ name: 'Missing name.' });
    await send(form);

    expect(form.querySelector('.midfielder-error, [aria-invalid], [role=status]')).toBeNull();
    expect(handle.state.errors).toEqual({ name: 'Missing name.' });
    expect(document.activeElement).toBe(form.querySelector('[name=name]'));

    await send(form);
    expect(handle.state.status).toBe('success');
  });
});

describe('changing options later', () => {
  test('turns the messages off and on', async () => {
    const form = page(contact());
    const handle = enhance(form);
    handle.setOptions({ render: false });
    expect(form.querySelector('[role=status]')).toBeNull();

    endpoint.invalid({ name: 'Missing name.' });
    await send(form);
    expect(form.querySelector('.midfielder-error')).toBeNull();

    handle.setOptions({});
    endpoint.invalid({ name: 'Missing name.' });
    await send(form);
    expect(form.querySelector('.midfielder-error')!.textContent).toBe('Missing name.');
  });

  test('keeps the messages on the page when nothing about them changed', async () => {
    const form = page(contact());
    const handle = enhance(form);
    endpoint.invalid({ name: 'Missing name.' });
    await send(form);

    handle.setOptions({ successMessage: 'Got it.' });

    expect(form.querySelector('.midfielder-error')!.textContent).toBe('Missing name.');
    expect(form.querySelector('.midfielder-status')!.textContent).not.toBe('');
  });
});

describe('callbacks', () => {
  test('get the same events as listeners, and can cancel them', async () => {
    const form = page(contact());
    const onProgress = vi.fn();
    const codes: string[] = [];
    enhance(form, {
      onSend: (event) => event.detail.data.append('cv', file('cv.pdf', 10)),
      onProgress,
      onError: (event) => {
        codes.push(event.detail.code);
        event.preventDefault();
      },
      onSuccess: (event) => event.preventDefault(),
    });

    endpoint.invalid({ name: 'Missing name.' });
    await send(form);
    expect(codes).toEqual(['invalid']);
    expect(form.querySelector('.midfielder-error')).toBeNull();

    await send(form);
    expect(form.querySelector('.midfielder-status')!.textContent).toBe('');
    expect(endpoint.received[1]!.files).toHaveLength(1);
    expect(onProgress.mock.lastCall![0].detail.percent).toBe(100);
  });
});
