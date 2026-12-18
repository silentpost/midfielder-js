'use client';

import {
  useCallback,
  useInsertionEffect,
  useRef,
  useState,
  type FormHTMLAttributes,
  type ReactNode,
  type RefCallback,
} from 'react';
import { enhance, type Handle } from './enhance';
import { idle, type FormState, type Options } from './options';

export type { ErrorDetail, FormState, Options, SendDetail } from './options';
export type { Messages } from './messages';
export type { Progress } from './send';

/**
 * Makes a form submit to Midfielder without a page reload. Put `ref` on a
 * `<form>` whose `action` is the form's endpoint; `state` follows it.
 */
export function useMidfielder(options: Options = {}): {
  ref: RefCallback<HTMLFormElement>;
  state: FormState;
} {
  const [state, setState] = useState<FormState>(idle);
  const handle = useRef<Handle | null>(null);
  const latest = useRef(options);

  // Before refs are set, so a form that appears in this render gets them too.
  useInsertionEffect(() => {
    latest.current = options;
    handle.current?.setOptions(options);
  });

  const ref = useCallback((form: HTMLFormElement | null) => {
    if (!form) {
      handle.current?.destroy();
      handle.current = null;
      // A form that was sent keeps its state, to thank the sender in its place.
      return setState((state) => (state.status === 'submitting' ? idle : state));
    }
    handle.current = enhance(form, latest.current);
    handle.current.subscribe(setState);
    setState(handle.current.state);
  }, []);

  return { ref, state };
}

export interface MidfielderFormProps
  extends Options,
    Omit<FormHTMLAttributes<HTMLFormElement>, keyof Options | 'action' | 'children'> {
  /** The form's endpoint, from its Setup tab. */
  action: string;
  /** The fields, or a function of the form's state that returns them. */
  children?: ReactNode | ((state: FormState) => ReactNode);
}

/** A `<form>` that submits to Midfielder without a page reload. */
export function MidfielderForm({
  children,
  successMessage,
  redirect,
  reset,
  messages,
  turnstileSiteKey,
  render,
  onSend,
  onProgress,
  onSuccess,
  onError,
  onSubmit,
  onSubmitCapture,
  ...attributes
}: MidfielderFormProps) {
  const { ref, state } = useMidfielder({
    successMessage,
    redirect,
    reset,
    messages,
    turnstileSiteKey,
    render,
    onSend,
    onProgress,
    onSuccess,
    onError,
  });

  return (
    <form
      method="post"
      encType="multipart/form-data"
      {...attributes}
      // React calls onSubmit after the library's own listener; this way it
      // comes first, and can still stop the form.
      onSubmitCapture={(event) => {
        onSubmitCapture?.(event);
        onSubmit?.(event);
      }}
      ref={ref}
    >
      {typeof children === 'function' ? children(state) : children}
    </form>
  );
}
