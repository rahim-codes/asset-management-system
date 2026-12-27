import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { env } from '../../config/env.js';

const TIMEOUT_MS = 20_000;

const updateSchema = z.object({
  update_id: z.number(),
  message: z
    .object({
      text: z.string().optional(),
      chat: z.object({ id: z.number(), type: z.string() }),
    })
    .optional(),
});
export type TelegramUpdate = z.infer<typeof updateSchema>;

/** The user blocked the bot or deleted the chat. Trying again would not help. */
export class ChatIsGone extends Error {}

/** The Bot API of Telegram. The address holds the token, so it must never reach a log. */
@Injectable()
export class TelegramChannel {
  private botName?: string;

  get isReady(): boolean {
    return env.TELEGRAM_BOT_TOKEN !== '';
  }

  async send(chatId: string, text: string): Promise<void> {
    await this.call('sendMessage', {
      chat_id: chatId,
      text,
      link_preview_options: { is_disabled: true },
    });
  }

  async getBotName(): Promise<string> {
    this.botName ??= z.object({ username: z.string() }).parse(await this.call('getMe')).username;
    return this.botName;
  }

  /** Waits up to `seconds` for a message. Asking with an offset forgets everything before it. */
  async getUpdates(offset: number, seconds: number, signal?: AbortSignal) {
    const input = { offset, timeout: seconds, allowed_updates: ['message'] };
    return z.array(updateSchema).parse(await this.call('getUpdates', input, seconds, signal));
  }

  private async call(
    method: string,
    input: object = {},
    extraSeconds = 0,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS + extraSeconds * 1000);
    const url = `${env.TELEGRAM_API_URL}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const answer = (await response.json()) as {
      ok: boolean;
      result?: unknown;
      description?: string;
    };
    if (answer.ok) return answer.result;
    const problem = `Telegram ${method}: ${response.status} ${answer.description ?? ''}`;
    const isGone = response.status === 403 || /chat not found/i.test(answer.description ?? '');
    throw isGone ? new ChatIsGone(problem) : new Error(problem);
  }
}
