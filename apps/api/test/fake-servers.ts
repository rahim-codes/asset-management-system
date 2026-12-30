import { createServer as createHttpServer } from 'node:http';
import { createServer, type Server } from 'node:net';

const listen = (server: Server, port: number) =>
  new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
const close = (server: Server) => new Promise((resolve) => server.close(resolve));

/** Takes every email, as a real SMTP server would. */
export async function startMailServer(port: number) {
  const mails: { to: string[]; source: string }[] = [];
  const state = { refuses: false };
  const server = createServer((socket) => {
    let rest = '';
    let isBody = false;
    let mail = { to: [] as string[], source: '' };
    const say = (line: string) => socket.write(`${line}\r\n`);
    say('220 test');
    socket.on('error', () => undefined);
    socket.on('data', (chunk) => {
      rest += chunk.toString('utf8');
      for (let end = rest.indexOf('\r\n'); end >= 0; end = rest.indexOf('\r\n')) {
        const line = rest.slice(0, end);
        rest = rest.slice(end + 2);
        if (isBody) {
          if (line !== '.') {
            mail.source += `${line}\n`;
            continue;
          }
          isBody = false;
          mails.push(mail);
          mail = { to: [], source: '' };
          say('250 saved');
        } else if (/^RCPT TO/i.test(line)) {
          if (state.refuses) {
            say('451 try later');
            continue;
          }
          mail.to.push(/<(.*)>/.exec(line)![1]!);
          say('250 ok');
        } else if (/^DATA/i.test(line)) {
          isBody = true;
          say('354 go on');
        } else if (/^QUIT/i.test(line)) {
          say('221 bye');
          socket.end();
        } else {
          say('250 ok');
        }
      }
    });
  });
  await listen(server, port);
  return { mails, state, stop: () => close(server) };
}

interface TelegramMessage {
  chat_id: string;
  text: string;
}

/** The three methods of the Telegram Bot API that the app uses. */
export async function startTelegramServer(port: number, token: string) {
  const messages: TelegramMessage[] = [];
  const updates: object[] = [];
  const blocked = new Set<string>();
  const server = createHttpServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const answer = (status: number, content: object) =>
        response
          .writeHead(status, { 'Content-Type': 'application/json' })
          .end(JSON.stringify(content));
      const method = request.url?.replace(`/bot${token}/`, '');
      const input = JSON.parse(body || '{}') as TelegramMessage;
      if (method === 'getMe')
        return answer(200, { ok: true, result: { username: 'ams_test_bot' } });
      if (method === 'getUpdates') return answer(200, { ok: true, result: updates.splice(0) });
      if (method !== 'sendMessage') return answer(404, { ok: false, description: 'Not Found' });
      if (blocked.has(input.chat_id)) {
        return answer(403, { ok: false, description: 'Forbidden: bot was blocked by the user' });
      }
      messages.push(input);
      return answer(200, { ok: true, result: {} });
    });
  });
  await listen(server, port);
  return {
    messages,
    blocked,
    say: (id: number, chatId: number, text: string, type = 'private') =>
      updates.push({ update_id: id, message: { text, chat: { id: chatId, type } } }),
    stop: () => close(server),
  };
}

/** The push service of Expo. */
export async function startPushServer(port: number) {
  const messages: { to: string; title: string; data: { path: string } }[] = [];
  const gone = new Set<string>();
  const state = { refuses: false };
  const server = createHttpServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      if (state.refuses) return response.writeHead(503).end();
      const list = JSON.parse(body) as typeof messages;
      messages.push(...list.filter(({ to }) => !gone.has(to)));
      const data = list.map(({ to }) =>
        gone.has(to)
          ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
          : { status: 'ok', id: 'x' },
      );
      return response
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ data }));
    });
  });
  await listen(server, port);
  return { messages, gone, state, stop: () => close(server) };
}

/** The part of the S3 API that the app uses. It gives two keys per page, to test long lists. */
export async function startS3Server(port: number, bucket: string) {
  const files = new Map<string, Buffer>();
  const state = { refuses: false };
  const server = createHttpServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const url = new URL(request.url!, 'http://s3');
      const fail = (status: number, code: string) =>
        response.writeHead(status).end(`<Error><Code>${code}</Code></Error>`);
      if (state.refuses || !request.headers.authorization?.startsWith('AWS4-HMAC-SHA256')) {
        return fail(403, 'AccessDenied');
      }
      if (url.pathname === `/${bucket}`) {
        const start = Number(url.searchParams.get('continuation-token') ?? 0);
        const all = [...files.keys()]
          .filter((key) => key.startsWith(url.searchParams.get('prefix') ?? ''))
          .sort();
        const more = all.length > start + 2;
        const keys = all.slice(start, start + 2).map((key) => `<Key>${key}</Key>`);
        const next = more ? `<NextContinuationToken>${start + 2}</NextContinuationToken>` : '';
        return response.end(`<ListBucketResult>${keys.join('')}${next}</ListBucketResult>`);
      }
      const key = decodeURIComponent(url.pathname.slice(bucket.length + 2));
      if (request.method === 'PUT') files.set(key, Buffer.concat(chunks));
      else if (request.method === 'DELETE') files.delete(key);
      else if (files.has(key)) return response.end(files.get(key));
      else return fail(404, 'NoSuchKey');
      return response.end();
    });
  });
  await listen(server, port);
  return { files, state, stop: () => close(server) };
}
