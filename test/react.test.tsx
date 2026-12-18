import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { MidfielderForm, useMidfielder } from '../src/react';
import { useEndpoint } from './helpers';

const endpoint = useEndpoint();
afterEach(cleanup);

const submit = () => act(async () => document.querySelector('form')!.requestSubmit());

test('the form sends, shows field errors, then thanks the sender', async () => {
  const onSuccess = vi.fn();
  render(
    <StrictMode>
      <MidfielderForm
        action={endpoint.url}
        className="contact"
        successMessage="Got it."
        onSuccess={onSuccess}
      >
        <input name="email" defaultValue="x" />
        <button>Send</button>
      </MidfielderForm>
    </StrictMode>,
  );
  expect(document.querySelector('form')!.className).toBe('contact');

  endpoint.invalid({ email: 'email must be an email address.' });
  await submit();
  await screen.findByText('email must be an email address.');

  await submit();
  await screen.findByText('Got it.');

  expect(endpoint.received).toHaveLength(2);
  expect(onSuccess).toHaveBeenCalledTimes(1);
});

test('children can be a function of the state', async () => {
  render(
    <MidfielderForm action={endpoint.url} render={false}>
      {({ status, errors, message }) => (
        <>
          <input name="email" aria-label="Email" />
          <em>{errors.email}</em>
          <button disabled={status === 'submitting'}>Send</button>
          <p>{message}</p>
        </>
      )}
    </MidfielderForm>,
  );

  endpoint.invalid({ email: 'Bad email.' });
  await submit();

  expect((await screen.findByText('Bad email.')).tagName).toBe('EM');
  expect(screen.getByText('Some answers need fixing.').tagName).toBe('P');
});

test('the hook follows a form that comes and goes, and uses the latest options', async () => {
  function Contact() {
    const [name, setName] = useState('Ana');
    const { ref, state } = useMidfielder({ successMessage: `Thanks, ${name}.` });
    const [again, setAgain] = useState(false);

    if (state.status === 'success' && !again)
      return (
        <p>
          {state.message} <button onClick={() => setAgain(true)}>Again</button>
        </p>
      );
    return (
      <form ref={ref} action={endpoint.url} method="post">
        <input name="email" onFocus={() => setName('Bo')} />
      </form>
    );
  }
  render(<Contact />);

  await act(async () => document.querySelector('input')!.focus());
  await submit();
  await screen.findByText('Thanks, Bo.');

  await act(async () => screen.getByText('Again').click());
  await submit();
  await waitFor(() => expect(endpoint.received).toHaveLength(2));
});

test("a page's onSubmit can stop the form, to check it first", async () => {
  let valid = false;
  const onSubmit = vi.fn((event: React.FormEvent) => {
    if (!valid) event.preventDefault();
  });
  render(<MidfielderForm action={endpoint.url} successMessage="Got it." onSubmit={onSubmit} />);

  await submit();
  expect(document.querySelector('form')!.dataset.midfielderState).toBeUndefined();

  valid = true;
  await submit();
  await screen.findByText('Got it.');
  expect(onSubmit).toHaveBeenCalledTimes(2);
  expect(endpoint.received).toHaveLength(1);
});

test('a form that appears together with new options uses those', async () => {
  function Contact({ message }: { message?: string }) {
    const { ref } = useMidfielder({ render: message === undefined, successMessage: message });
    return message === undefined ? <i /> : <form ref={ref} action={endpoint.url} />;
  }
  const { rerender } = render(<Contact />);

  rerender(<Contact message="Got it." />);

  expect(document.querySelector('form')).not.toBeNull();
  expect(document.querySelector('[role=status]')).toBeNull();
});

test('a form closed while sending starts afresh when it comes back', async () => {
  const seen: string[] = [];
  function Modal({ open }: { open: boolean }) {
    const { ref, state } = useMidfielder();
    seen.push(state.status);
    return open ? <form ref={ref} action={endpoint.url} /> : null;
  }
  const { rerender } = render(<Modal open />);
  act(() => document.querySelector('form')!.requestSubmit());
  expect(seen.at(-1)).toBe('submitting');

  rerender(<Modal open={false} />);
  expect(seen.at(-1)).toBe('idle');

  rerender(<Modal open />);
  endpoint.refuse(410, 'closed');
  await submit();
  await waitFor(() => expect(seen.at(-1)).toBe('error'));
  rerender(<Modal open={false} />);
  rerender(<Modal open />);
  expect(seen.at(-1)).toBe('idle');
});

test('renders on the server as a form that works without JavaScript', async () => {
  const element = (
    <MidfielderForm action={endpoint.url} redirect="/thanks" successMessage="Got it.">
      <input name="email" />
    </MidfielderForm>
  );

  const html = renderToString(element);

  expect(html).toContain(`action="${endpoint.url}"`);
  expect(html).toContain('method="post"');
  expect(html).toContain('encType="multipart/form-data"');
  expect(html).not.toContain('Got it.');

  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  const errors = vi.fn();
  const hydrated = await act(async () => hydrateRoot(root, element, { onRecoverableError: errors }));
  expect(errors).not.toHaveBeenCalled();
  expect(root.querySelector('[role=status]')).not.toBeNull();
  await act(async () => hydrated.unmount());
});
