import { z } from 'zod';

export const ALERT_CHANNELS = ['EMAIL', 'TELEGRAM'] as const;
export type AlertChannel = (typeof ALERT_CHANNELS)[number];

export const ALERT_STATUSES = ['PENDING', 'SENT', 'FAILED'] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export const alertSettingsSchema = z.object({ emailAlerts: z.boolean() });
export type AlertSettingsInput = z.infer<typeof alertSettingsSchema>;

export interface SentAlert {
  id: string;
  channel: AlertChannel;
  subject: string;
  status: AlertStatus;
  createdAt: string;
}

/** FR-38: where the alerts of one user go. A channel is ready when the server can send with it. */
export interface MyAlerts {
  email: { isReady: boolean; address: string | null; isOn: boolean };
  telegram: { isReady: boolean; isConnected: boolean };
  recent: SentAlert[];
}

/** One line of the list in the mobile app. */
export interface AppAlert {
  id: string;
  subject: string;
  body: string;
  /** Page of the web app, such as /tickets/TKT-00012. */
  path: string | null;
  isRead: boolean;
  createdAt: string;
}
export interface AppAlerts {
  unread: number;
  /** Newest first. */
  items: AppAlert[];
}

/** The address of one phone, as the push service of Expo gives it. */
export const mobileDeviceSchema = z.object({
  pushToken: z.string().regex(/^ExponentPushToken\[[\w-]{10,100}\]$/),
});
export type MobileDeviceInput = z.infer<typeof mobileDeviceSchema>;

/** Opens the bot in Telegram. It works once, for a short time. */
export interface TelegramLink {
  url: string;
}
