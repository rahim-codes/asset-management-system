import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { env } from '../../config/env.js';
import { MyAlertsService } from './my-alerts.service.js';
import { TelegramChannel, type TelegramUpdate } from './telegram.channel.js';

const WAIT_SECONDS = 25;
const PAUSE_AFTER_ERROR_MS = 30_000;

const ANSWERS = {
  en: 'Connected. Your alerts arrive here from now on.',
  bn: 'যুক্ত হয়েছে। এখন থেকে আপনার অ্যালার্ট এখানে আসবে।',
  wrong:
    'This link does not work any more. Open "My alerts" in the web app and connect again.\n\n' +
    'লিংকটি আর কাজ করছে না। ওয়েব অ্যাপে "আমার অ্যালার্ট" খুলে আবার যুক্ত করুন।',
};

/** Listens to the bot, for people who press Start after opening the link of "My alerts". */
@Injectable()
export class TelegramLinkJob implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TelegramLinkJob.name);
  private readonly stop = new AbortController();
  private offset = 0;

  constructor(
    private readonly telegram: TelegramChannel,
    private readonly alerts: MyAlertsService,
  ) {}

  onApplicationBootstrap() {
    if (env.NODE_ENV !== 'test' && this.telegram.isReady) void this.listen();
  }

  onModuleDestroy() {
    this.stop.abort();
  }

  private async listen(): Promise<void> {
    while (!this.stop.signal.aborted) {
      try {
        await this.readOnce(WAIT_SECONDS);
      } catch (error) {
        if (this.stop.signal.aborted) return;
        // The message only: an error of fetch can hold more.
        this.logger.warn(error instanceof Error ? error.message : 'Telegram does not answer.');
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, PAUSE_AFTER_ERROR_MS);
          this.stop.signal.addEventListener('abort', () => {
            clearTimeout(timer);
            resolve(undefined);
          });
        });
      }
    }
  }

  async readOnce(seconds: number): Promise<void> {
    const updates = await this.telegram.getUpdates(this.offset, seconds, this.stop.signal);
    for (const update of updates) {
      this.offset = update.update_id + 1;
      await this.answer(update);
    }
  }

  private async answer({ message }: TelegramUpdate): Promise<void> {
    // In a group everybody would read the alerts of one person.
    if (!message || message.chat.type !== 'private') return;
    const token = /^\/start ([\w-]{20,64})$/.exec(message.text ?? '')?.[1];
    if (!token) return;
    const chatId = String(message.chat.id);
    const locale = await this.alerts.connectTelegram(token, chatId);
    try {
      await this.telegram.send(chatId, ANSWERS[locale ?? 'wrong']);
    } catch {
      this.logger.warn('Could not answer in Telegram.');
    }
  }
}
