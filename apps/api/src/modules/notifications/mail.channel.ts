import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import type { Readable } from 'node:stream';
import { env } from '../../config/env.js';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  file?: { name: string; content: Readable };
}

const TIMEOUT_MS = 20_000;

@Injectable()
export class MailChannel implements OnModuleDestroy {
  private readonly transport: Transporter | null = env.SMTP_URL
    ? createTransport({
        url: env.SMTP_URL,
        connectionTimeout: TIMEOUT_MS,
        greetingTimeout: TIMEOUT_MS,
        socketTimeout: TIMEOUT_MS,
      })
    : null;

  get isReady(): boolean {
    return this.transport !== null;
  }

  async send({ to, subject, text, file }: Mail): Promise<void> {
    await this.transport!.sendMail({
      from: env.MAIL_FROM,
      // As an object, so that nothing in it is read as a second address.
      to: { name: '', address: to },
      subject,
      text,
      attachments: file ? [{ filename: file.name, content: file.content }] : [],
    });
  }

  onModuleDestroy() {
    this.transport?.close();
  }
}
