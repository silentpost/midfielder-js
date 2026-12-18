export interface Progress {
  /** Bytes sent so far, of the whole request. */
  loaded: number;
  total: number;
  /** 0 to 100. */
  percent: number;
}

export type Answer =
  | { ok: true; status: number }
  | { ok: false; status: number; code: string; errors: Record<string, string> };

/**
 * Posts `data` to a form's endpoint and resolves with its answer. A request
 * that gets no answer resolves with the code `network`.
 *
 * Uses XMLHttpRequest because fetch can't report upload progress. The
 * progress listener is added only when asked for, since it makes browsers
 * send a CORS preflight first.
 */
export function send(
  url: string,
  data: FormData,
  options: { onProgress?: (progress: Progress) => void; signal?: AbortSignal } = {},
): Promise<Answer> {
  const { onProgress, signal } = options;

  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    const fail = () => resolve({ ok: false, status: 0, code: 'network', errors: {} });

    request.open('POST', url);
    request.setRequestHeader('Accept', 'application/json');
    request.onload = () => resolve(read(request));
    request.onerror = request.onabort = fail;

    if (onProgress) {
      request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
        if (lengthComputable && total > 0)
          onProgress({ loaded, total, percent: Math.round((loaded / total) * 100) });
      };
    }

    signal?.addEventListener('abort', () => request.abort(), { once: true });
    request.send(data);
  });
}

function read({ status, responseText }: XMLHttpRequest): Answer {
  if (status >= 200 && status < 300) return { ok: true, status };

  let body: { error?: unknown; errors?: Record<string, string> } | null = null;
  try {
    body = JSON.parse(responseText);
  } catch {
    // A proxy's or a crashed server's answer isn't JSON.
  }
  // Only Midfielder's own refusals have an `error`; a crash answers with
  // `errors` that aren't about fields.
  if (typeof body?.error !== 'string') return { ok: false, status, code: 'server', errors: {} };
  return { ok: false, status, code: body.error, errors: body.errors ?? {} };
}
