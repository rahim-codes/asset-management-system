import 'dotenv/config';
import { z } from 'zod';

/** An empty line in .env is the same as none. */
const optionalUrl = z.union([z.literal(''), z.url()]).default('');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    WEB_ORIGINS: z.string().transform((value) => value.split(',').map((origin) => origin.trim())),
    DATABASE_URL: z.url(),
    /** Folder for photos and invoices. Never inside a folder the web server shows. */
    STORAGE_DIR: z.string().default('storage'),
    /** Such as smtps://user:password@mail.example.com:465. Without it no email goes out. */
    SMTP_URL: optionalUrl,
    /** Such as "Asset Management <assets@example.com>". */
    MAIL_FROM: z.string().default(''),
    /** From @BotFather. Without it no Telegram alert goes out. */
    TELEGRAM_BOT_TOKEN: z.string().default(''),
    TELEGRAM_API_URL: z.url().default('https://api.telegram.org'),
    /** Sends push messages to the phones. It needs no key. */
    PUSH_API_URL: z.url().default('https://exp.host/--/api/v2/push/send'),
    JWT_SECRET: z.string().min(32),
    ENCRYPTION_KEY: z
      .base64()
      .transform((value) => Buffer.from(value, 'base64'))
      .refine((key) => key.length === 32, 'must be 32 bytes in base64'),
  })
  .refine((value) => !value.SMTP_URL || value.MAIL_FROM, {
    path: ['MAIL_FROM'],
    message: 'is needed with SMTP_URL',
  });

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Names only: values may be secret.
  throw new Error(`Wrong or missing environment settings:\n${z.prettifyError(parsed.error)}`);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
