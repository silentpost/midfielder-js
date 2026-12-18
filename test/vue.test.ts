import { createApp, createSSRApp, defineComponent, h, nextTick, ref, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, expect, test, vi } from 'vitest';
import { MidfielderForm, useMidfielder, type FormState } from '../src/vue';
import { useEndpoint } from './helpers';

const endpoint = useEndpoint();

let unmount = () => {};
afterEach(() => unmount());

async function mount(component: Component) {
  const root = document.createElement('div');
  document.body.append(root);
  const app = createApp(component);
  app.mount(root);
  unmount = () => {
    app.unmount();
    unmount = () => {};
  };
  await nextTick();
  return root;
}

const submit = () => document.querySelector('form')!.requestSubmit();

test('the form sends, shows field errors, then thanks the sender', async () => {
  const events: string[] = [];
  const root = await mount(() =>
    h(
      MidfielderForm,
      {
        action: endpoint.url,
        successMessage: 'Got it.',
        class: 'contact',
        onSend: () => events.push('send'),
        onError: (event) => events.push(event.detail.code),
        onSuccess: () => events.push('success'),
      },
      () => [h('input', { name: 'email', value: 'x' }), h('button', 'Send')],
    ),
  );
  const form = root.querySelector('form')!;
  expect(form.className).toBe('contact');

  endpoint.invalid({ email: 'email must be an email address.' });
  submit();
  await vi.waitFor(() => expect(root.textContent).toContain('email must be an email address.'));

  submit();
  await vi.waitFor(() => expect(root.textContent).toContain('Got it.'));
  expect(events).toEqual(['send', 'invalid', 'send', 'success']);

  unmount();
  expect(form.querySelector('.midfielder-status')).toBeNull();
});

test('the slot gets the state, to show messages itself', async () => {
  const root = await mount(() =>
    h(
      MidfielderForm,
      { action: endpoint.url, render: false },
      {
        default: ({ status, errors }: FormState) => [
          h('input', { name: 'email' }),
          h('em', errors.email),
          h('button', { disabled: status === 'submitting' }, 'Send'),
        ],
      },
    ),
  );

  endpoint.invalid({ email: 'Bad email.' });
  submit();

  await vi.waitFor(() => expect(root.querySelector('em')!.textContent).toBe('Bad email.'));
  expect(root.querySelector('[role=status]')).toBeNull();
});

test('the composable follows a form that comes and goes, and uses the latest options', async () => {
  const name = ref('Ana');
  const again = ref(false);
  const root = await mount(
    defineComponent(() => {
      const { form, state } = useMidfielder(() => ({ successMessage: `Thanks, ${name.value}.` }));
      return () =>
        state.value.status === 'success' && !again.value
          ? h('p', state.value.message)
          : h('form', { ref: form, action: endpoint.url, method: 'post' }, h('input', { name: 'a' }));
    }),
  );

  name.value = 'Bo';
  await nextTick();
  submit();
  await vi.waitFor(() => expect(root.textContent).toBe('Thanks, Bo.'));

  again.value = true;
  await nextTick();
  await nextTick();
  submit();
  await vi.waitFor(() => expect(endpoint.received).toHaveLength(2));
});

test('a form closed while sending starts afresh when it comes back', async () => {
  const open = ref(true);
  const root = await mount(
    defineComponent(() => {
      const { form, state } = useMidfielder();
      return () => [
        h('em', state.value.status),
        open.value ? h('form', { ref: form, action: endpoint.url }) : null,
      ];
    }),
  );
  const status = () => root.querySelector('em')!.textContent;
  const toggle = async (value: boolean) => {
    open.value = value;
    for (let i = 0; i < 3; i++) await nextTick();
  };

  submit();
  await nextTick();
  expect(status()).toBe('submitting');
  await toggle(false);
  expect(status()).toBe('idle');

  await toggle(true);
  endpoint.refuse(410, 'closed');
  submit();
  await vi.waitFor(() => expect(status()).toBe('error'));
  await toggle(false);
  await toggle(true);
  expect(status()).toBe('idle');
});

test('renders on the server as a form that works without JavaScript', async () => {
  const html = await renderToString(
    createSSRApp(() =>
      h(MidfielderForm, { action: endpoint.url, successMessage: 'Got it.' }, () =>
        h('input', { name: 'email' }),
      ),
    ),
  );

  expect(html).toContain(
    `<form action="${endpoint.url}" method="post" enctype="multipart/form-data">`,
  );
  expect(html).not.toContain('Got it.');
});
