import {
  defineComponent,
  h,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type PropType,
  type Ref,
  type ShallowRef,
  type SlotsType,
} from 'vue';
import { enhance, type Handle } from './enhance';
import type { Messages } from './messages';
import { idle, type ErrorDetail, type FormState, type Options, type SendDetail } from './options';
import type { Progress } from './send';

export type { ErrorDetail, FormState, Options, SendDetail } from './options';
export type { Messages } from './messages';
export type { Progress } from './send';

/**
 * Makes a form submit to Midfielder without a page reload. Put `form` as
 * the template ref of a `<form>` whose `action` is the form's endpoint;
 * `state` follows it.
 */
export function useMidfielder(options: MaybeRefOrGetter<Options> = {}): {
  form: Ref<HTMLFormElement | null>;
  state: ShallowRef<FormState>;
} {
  const form = ref<HTMLFormElement | null>(null);
  const state = shallowRef<FormState>(idle);
  let handle: Handle | null = null;

  watch(
    form,
    (element, _before, onCleanup) => {
      if (!element) return;
      const current = (handle = enhance(element, toValue(options)));
      current.subscribe((next) => (state.value = next));
      state.value = current.state;
      onCleanup(() => {
        current.destroy();
        handle = null;
        // A form that was sent keeps its state, to thank the sender in its place.
        if (state.value.status === 'submitting') state.value = idle;
      });
    },
    { flush: 'post' },
  );
  watch(
    () => toValue(options),
    (next) => handle?.setOptions(next),
    { deep: true },
  );

  return { form, state };
}

/** A `<form>` that submits to Midfielder without a page reload. */
export const MidfielderForm = defineComponent({
  name: 'MidfielderForm',
  props: {
    /** The form's endpoint, from its Setup tab. */
    action: { type: String, required: true },
    successMessage: String,
    redirect: String,
    reset: { type: Boolean, default: true },
    messages: Object as PropType<Partial<Messages>>,
    turnstileSiteKey: String,
    render: { type: Boolean, default: true },
  },
  emits: {
    send: (_event: CustomEvent<SendDetail>) => true,
    progress: (_event: CustomEvent<Progress>) => true,
    success: (_event: CustomEvent<Record<string, never>>) => true,
    error: (_event: CustomEvent<ErrorDetail>) => true,
  },
  slots: Object as SlotsType<{ default: FormState }>,
  setup(props, { emit, slots }) {
    const { form, state } = useMidfielder(() => ({
      successMessage: props.successMessage,
      redirect: props.redirect,
      reset: props.reset,
      messages: props.messages,
      turnstileSiteKey: props.turnstileSiteKey,
      render: props.render,
      onSend: (event) => emit('send', event),
      onProgress: (event) => emit('progress', event),
      onSuccess: (event) => emit('success', event),
      onError: (event) => emit('error', event),
    }));

    return () =>
      h(
        'form',
        { ref: form, action: props.action, method: 'post', enctype: 'multipart/form-data' },
        slots.default?.(state.value),
      );
  },
});
