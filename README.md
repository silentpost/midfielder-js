# Midfielder, the form backend

Point a plain HTML form at [Midfielder](https://midfielder.app) and it stores
each submission, keeps out spam and forwards it by email or webhook. That works
without any JavaScript.

This library makes the same form nicer to use: it sends without a page reload,
shows what needs fixing next to each field, looks after Cloudflare Turnstile and
reports upload progress. Without JavaScript, the form still works.

No dependencies, under 4 KB gzipped, and no styles of its own.

## Install

With a script tag:

```html
<script src="https://unpkg.com/midfielder@0.1" defer></script>
```

Or from npm:

```sh
npm install midfielder
```

## Plain HTML

Copy your form from its Setup tab in Midfielder and add the script to the page:

```html
<form action="https://midfielder.app/f/k3x9p2qa" method="post">
  <label>Email <input type="email" name="email" required></label>
  <label>Message <textarea name="message"></textarea></label>
  <!-- Keep the hidden spam-trap field from your Setup tab here. -->
  <button>Send</button>
</form>

<script src="https://unpkg.com/midfielder@0.1" defer></script>
```

The script finds every form on the page that posts to
`https://midfielder.app/f/...`. To choose forms yourself:

- `data-midfielder` on a form adds it, whatever its `action`.
- `data-midfielder="false"` leaves it alone.

| Attribute on the form | What it does |
| --- | --- |
| `data-midfielder-success="We reply within a day."` | The message shown once the form was sent |
| `data-midfielder-redirect="/thanks"` | A page to go to instead |
| `data-midfielder-turnstile="SITE_KEY"` | Adds a Turnstile widget before the submit button |

The Success page you choose in Midfielder is what people see without
JavaScript. With this library, set the message or redirect here.

With a bundler, enhance the forms yourself:

```js
import { enhance, enhanceAll } from 'midfielder';

enhanceAll(); // the same forms the script finds

const form = enhance(document.querySelector('#contact'), {
  successMessage: 'We reply within a day.',
});
form.destroy(); // gives the form back to the browser
```

Forms added to the page later need another `enhanceAll()`, which is
`Midfielder.enhanceAll()` with the script tag. Forms that are already enhanced
are skipped.

## React and Next.js

```jsx
import { MidfielderForm } from 'midfielder/react';

export default function Contact() {
  return (
    <MidfielderForm
      action="https://midfielder.app/f/k3x9p2qa"
      successMessage="We reply within a day."
    >
      <label>Email <input type="email" name="email" required /></label>
      <button>Send</button>
    </MidfielderForm>
  );
}
```

`midfielder/react` is marked `'use client'`, so server components can render the
form. Functions, such as `onSuccess` or children that are a function, have to
come from a client component.

To show the messages yourself, use `render={false}` and the form's state, or the
hook:

```jsx
'use client';
import { useMidfielder } from 'midfielder/react';

export function Contact() {
  const { ref, state } = useMidfielder({ render: false });

  if (state.status === 'success') return <p>{state.message}</p>;
  return (
    <form ref={ref} action="https://midfielder.app/f/k3x9p2qa" method="post">
      <input type="email" name="email" aria-invalid={'email' in state.errors} />
      <em>{state.errors.email}</em>
      <button disabled={state.status === 'submitting'}>Send</button>
    </form>
  );
}
```

`state` has `status` (`idle`, `submitting`, `success` or `error`), `message`,
`errors` by field name, and `progress` (percent, or `null`).

`onSubmit` on `<MidfielderForm>` runs before the form is sent, and
`preventDefault()` stops it. On your own `<form>`, use the hook's `onSend`, or
React's `onSubmitCapture`.

## Vue

```vue
<script setup>
import { MidfielderForm } from 'midfielder/vue';
</script>

<template>
  <MidfielderForm
    action="https://midfielder.app/f/k3x9p2qa"
    success-message="We reply within a day."
    @success="() => console.log('sent')"
  >
    <label>Email <input type="email" name="email" required></label>
    <button>Send</button>
  </MidfielderForm>
</template>
```

The default slot gets the form's state (`v-slot="{ status, errors }"`), and the
component emits `send`, `progress`, `success` and `error`. With your own
`<form>`:

```vue
<script setup>
import { useMidfielder } from 'midfielder/vue';
const { form, state } = useMidfielder({ render: false });
</script>

<template>
  <form ref="form" action="https://midfielder.app/f/k3x9p2qa" method="post">
    <input type="email" name="email">
    <em>{{ state.errors.email }}</em>
    <button :disabled="state.status === 'submitting'">Send</button>
  </form>
</template>
```

## Astro

```astro
---
import MidfielderForm from 'midfielder/astro';
---

<MidfielderForm
  action="https://midfielder.app/f/k3x9p2qa"
  successMessage="We reply within a day."
>
  <label>Email <input type="email" name="email" required></label>
  <button>Send</button>
</MidfielderForm>
```

It takes `successMessage`, `redirect` and `turnstileSiteKey`, and any attribute
of a `<form>`.

## Turnstile

Turn on Turnstile on the form's Setup tab, then either keep Cloudflare's widget
in the form:

```html
<div class="cf-turnstile" data-sitekey="SITE_KEY"></div>
```

or give the form the site key (`data-midfielder-turnstile`, or
`turnstileSiteKey`) and the library adds the widget. It loads Cloudflare's
script if the page doesn't, keeps the token while the sender fixes their
answers, and gets a new one once it was used.

## Styling

The library adds no styles. It marks up the page for yours:

| Selector | What it is |
| --- | --- |
| `.midfielder-error` | A message next to a field |
| `[aria-invalid="true"]` | A field that needs fixing |
| `.midfielder-status` | The message for the whole form, at its end |
| `form[data-midfielder-state="submitting"]` | Also `success` and `error` |
| `--midfielder-progress` | On the form while files upload, such as `42%` |
| `.midfielder-turnstile` | The Turnstile widget, when the library added it |

To choose where messages go, put your own elements in the form:

```html
<p data-midfielder-error="email"></p>
<progress data-midfielder-progress max="100" value="0" hidden></progress>
<p data-midfielder-status></p>
```

## Events

Each is dispatched on the form and bubbles. Call `preventDefault()` to skip what
comes next.

| Event | `event.detail` | `preventDefault()` skips |
| --- | --- | --- |
| `midfielder:submit` | `data`, the `FormData` about to be sent, which you can change | Sending |
| `midfielder:progress` | `loaded`, `total`, `percent`; only with files | |
| `midfielder:success` | | The message, the reset and the redirect |
| `midfielder:error` | `code`, `status`, `errors`, `message` | The messages and the focus |

```js
form.addEventListener('midfielder:error', (event) => {
  console.log(event.detail.code); // "invalid"
  console.log(event.detail.errors); // { email: "email must be an email address." }
});
```

`code` is one of `invalid`, `captcha_failed`, `rate_limited`, `closed`,
`limit_reached`, `not_accepted`, `too_large`, `not_found`, `network` (no answer)
or `server` (anything else).

## Options

For `enhance`, `enhanceAll`, `useMidfielder`, and as props of the React and Vue
components:

| Option | Default | |
| --- | --- | --- |
| `successMessage` | "Thanks! Your response was sent." | Shown once the form was sent |
| `redirect` | | A page to go to instead |
| `reset` | `true` | Empty the form once it was sent. Fields whose value is React state or a Vue `v-model` keep it; clear those in `onSuccess` or `@success` |
| `messages` | | Replaces messages by `code`, plus `success`, for example to translate them |
| `turnstileSiteKey` | | Adds a Turnstile widget |
| `render` | `true` | `false` writes no messages into the page |
| `onSend`, `onProgress`, `onSuccess`, `onError` | | Get the events above. In Vue, listen to the component's events |

Messages about a field come from your form's validation rules in Midfielder,
where you can write your own.

## Limits

A submission can have up to 10 files of up to 10 MB each. The library checks
this before sending, so nobody waits for an upload that will be refused. Storing
files needs a paid Midfielder plan.

If your site has a Content Security Policy, allow `https://midfielder.app` in
`connect-src`, `https://unpkg.com` in `script-src` for the script tag, and
`https://challenges.cloudflare.com` in `script-src` and `frame-src` for
Turnstile.

## Development

```sh
npm install
npm run build          # the Astro test uses the build
npm test
npm run typecheck
npm run check:package  # the exports and types, as other tools resolve them
```

## License

[MIT](LICENSE)
