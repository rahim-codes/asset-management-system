import bn from '@ams/messages/bn.json';
import en from '@ams/messages/en.json';
import './plural-rules';
import type { Locale } from '@ams/shared';

export const MESSAGES: Record<Locale, typeof en> = { en, bn };
