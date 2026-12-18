// A real HTTP server that answers like Midfielder's /f/:id endpoint,
// including its CORS headers, so the tests send real requests.
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Received {
  headers: IncomingHttpHeaders;
  fields: [string, string][];
  files: { field: string; name: string; size: number }[];
}

export class Endpoint {
  received: Received[] = [];
  preflights = 0;
  private answers: { status: number; body: string }[] = [];
  private server: Server;

  constructor() {
    this.server = createServer(async (request, response) => {
      response.setHeader('access-control-allow-origin', '*');
      response.setHeader('access-control-allow-methods', 'POST, OPTIONS');
      response.setHeader('access-control-allow-headers', 'content-type, accept');

      if (request.method === 'OPTIONS') {
        this.preflights += 1;
        response.writeHead(204).end();
        return;
      }

      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk as Buffer);
      this.received.push(await parse(request.headers, Buffer.concat(chunks)));

      const answer = this.answers.shift() ?? { status: 201, body: '{"ok":true}' };
      response.writeHead(answer.status, { 'content-type': 'application/json' }).end(answer.body);
    });
  }

  async start() {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
  }

  async stop() {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  get url() {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/f/k3x9p2qa`;
  }

  /** Queues the next answer; without one, posts are accepted. */
  answer(status: number, body: unknown) {
    this.answers.push({ status, body: typeof body === 'string' ? body : JSON.stringify(body) });
  }

  invalid(errors: Record<string, string>) {
    this.answer(422, { ok: false, error: 'invalid', errors });
  }

  refuse(status: number, error: string) {
    this.answer(status, { ok: false, error });
  }
}

async function parse(headers: IncomingHttpHeaders, body: Buffer): Promise<Received> {
  const form = await new Response(new Uint8Array(body), {
    headers: { 'content-type': headers['content-type'] ?? '' },
  }).formData();
  const received: Received = { headers, fields: [], files: [] };

  for (const [name, value] of form as unknown as Iterable<[string, string | File]>) {
    if (typeof value === 'string') received.fields.push([name, value]);
    // Browsers send a file input left empty as a file without a name, which
    // Midfielder ignores.
    else if (value.name) received.files.push({ field: name, name: value.name, size: value.size });
  }
  return received;
}
