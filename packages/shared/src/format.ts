import { APP_TIME_ZONE } from './constants/preferences.js';

// South Asian grouping, as in the design: 1,58,400.
const money = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  trailingZeroDisplay: 'stripIfInteger',
});
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
/** For amounts that are not money, such as hours: 361.1. */
export const formatNumber = (value: string | number) => number.format(Number(value));
export const formatMoney = (value: string | number) => money.format(Number(value));

const dateTime = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: APP_TIME_ZONE,
});
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: APP_TIME_ZONE });
export const formatTime = (iso: string) => time.format(new Date(iso));

const monthYear = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
export const formatShortMonth = (day: string) => shortMonth.format(new Date(day));

/** "July" for 7. */
export const formatMonthName = (month: number, locale: string) =>
  new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2026, month - 1, 1)),
  );

const longDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: APP_TIME_ZONE });
export const formatLongDate = (time: Date) => longDate.format(time);

/** For a calendar day such as 2027-08-24. */
export const formatMonth = (day: string) => monthYear.format(new Date(day));

/** A day as "2026-12-25", in Bangladesh. */
export const dayBefore = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toLocaleDateString('en-CA', { timeZone: APP_TIME_ZONE });
/** Today in Dhaka as 2026-12-22, to compare with a calendar day. */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: APP_TIME_ZONE });

const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: APP_TIME_ZONE });
export const formatDate = (iso: string) => date.format(new Date(iso));
