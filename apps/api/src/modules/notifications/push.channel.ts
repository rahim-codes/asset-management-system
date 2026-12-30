import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { env } from '../../config/env.js';

const TIMEOUT_MS = 20_000;
/** What a phone shows. The whole text is in the app. */
const MAX_BODY = 500;

const answerSchema = z.object({
  data: z.array(
    z.object({
      status: z.enum(['ok', 'error']),
      message: z.string().optional(),
      details: z.object({ error: z.string().optional() }).optional(),
    }),
  ),
});

interface PushMessage {
  title: string;
  body: string;
  path: string | null;
}

/** The push service of Expo. It hands the message to Google, and Google to the phone. */
@Injectable()
export class PushChannel {
  /** Returns the phones that are gone, for example because the app was removed. */
  async send(tokens: string[], { title, body, path }: PushMessage): Promise<string[]> {
    const response = await fetch(env.PUSH_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          title,
          body: body.slice(0, MAX_BODY),
          data: { path },
          sound: 'default',
          priority: 'high',
          channelId: 'default',
        })),
      ),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Push service: ${response.status}`);
    const { data } = answerSchema.parse(await response.json());
    const isGone = (index: number) => data[index]?.details?.error === 'DeviceNotRegistered';
    // Trying again would send it twice to the phones that have it already.
    const problem = data.find(({ status }, index) => status === 'error' && !isGone(index));
    if (problem && data.every(({ status }) => status === 'error')) {
      throw new Error(`Push service: ${problem.message ?? 'refused'}`);
    }
    return tokens.filter((_, index) => isGone(index));
  }
}
