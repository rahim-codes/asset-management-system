import { REPORT_LABELS, type AlertCounts, type Locale, type ScrapReason } from '@ams/shared';

/** What an alert needs to know. The texts below turn it into words. */
export interface AlertFacts {
  TICKET_OPENED: TicketFacts;
  TICKET_ASSIGNED: TicketFacts;
  APPROVAL_ASKED: TicketFacts & { amount: string };
  APPROVED: TicketFacts;
  REJECTED: TicketFacts;
  RESOLVED: TicketFacts;
  REOPENED: TicketFacts;
  REQUEST_ASKED: RequestFacts;
  REQUEST_APPROVED: RequestFacts;
  REQUEST_REJECTED: RequestFacts;
  REQUEST_TO_ISSUE: RequestFacts;
  DAILY: { counts: DailyCounts };
  SUMMARY: { company: string; month: string };
  TEST: object;
}
export type AlertEvent = keyof AlertFacts;
export type DailyCounts = AlertCounts & { overdueTickets: number };

export interface TicketFacts {
  ticketNo: string;
  asset: string;
  department: string;
  problem: { name: string; nameBn: string | null };
  isUrgent: boolean;
  dueAt: Date;
  /** Who did it, such as the technician or the person who reported it. */
  by: string;
  note?: string | null;
}

export interface RequestFacts {
  kind: 'requisition' | 'transfer' | 'scrap';
  no: string;
  /** What it is about, such as the asset. */
  about: string;
  by: string;
  reason?: string | null;
  scrapReason?: ScrapReason;
}

type Lines = (string | false | null | undefined)[];
interface Text {
  subject: string;
  lines: Lines;
}
type Texts = { [E in AlertEvent]: (facts: AlertFacts[E]) => Text };

const time = (date: Date, locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);

/** "November 2026" for 2026-11. */
export const monthName = (month: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-GB', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${month}-01`));

const money = (amount: string) =>
  `৳${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(amount))}`;

const ticketEn = ({ asset, department, problem, isUrgent, dueAt }: TicketFacts): Lines => [
  `${asset}, ${department}`,
  `Problem: ${problem.name}`,
  isUrgent && 'Urgent',
  `Time limit: ${time(dueAt, 'en')}`,
];
const ticketBn = ({ asset, department, problem, isUrgent, dueAt }: TicketFacts): Lines => [
  `${asset}, ${department}`,
  `সমস্যা: ${problem.nameBn ?? problem.name}`,
  isUrgent && 'জরুরি',
  `শেষ সময়: ${time(dueAt, 'bn')}`,
];
const requestLines = (locale: Locale, facts: RequestFacts): Lines => [
  facts.about,
  facts.scrapReason && REPORT_LABELS[locale].scrapReason[facts.scrapReason],
  facts.reason,
];

const KIND_EN = { requisition: 'Request', transfer: 'Transfer', scrap: 'Scrap request' };
const KIND_BN = { requisition: 'রিকুইজিশন', transfer: 'ট্রান্সফার', scrap: 'স্ক্র্যাপের আবেদন' };

const DAILY_EN: Record<keyof DailyCounts, string> = {
  overdueTickets: 'Tickets over the time limit',
  lowStock: 'Parts running low',
  lateGatePasses: 'Assets late outside',
  transfers: 'Transfers waiting for you',
  dueStandby: 'Standby assets to get back',
  scraps: 'Scrap requests to decide',
  expiring: 'Warranties and contracts ending soon',
  requisitions: 'Requests waiting for you',
  dueLoans: 'Loans to get back',
  licenses: 'Software licenses ended or ending soon',
};
const DAILY_BN: Record<keyof DailyCounts, string> = {
  overdueTickets: 'টি টিকেটের সময় পার হয়েছে',
  lowStock: 'টি পার্টস কমে গেছে',
  lateGatePasses: 'টি অ্যাসেট সময়মতো ফেরেনি',
  transfers: 'টি ট্রান্সফার আপনার অপেক্ষায়',
  dueStandby: 'টি স্ট্যান্ডবাই অ্যাসেট ফেরত নিতে হবে',
  scraps: 'টি স্ক্র্যাপের আবেদনে সিদ্ধান্ত দিতে হবে',
  expiring: 'টি ওয়ারেন্টি বা চুক্তি শেষ হচ্ছে',
  requisitions: 'টি রিকুইজিশন আপনার অপেক্ষায়',
  dueLoans: 'টি ধার দেওয়া অ্যাসেট ফেরত নিতে হবে',
  licenses: 'টি সফটওয়্যার লাইসেন্স শেষ বা শেষের পথে',
};
const daily = (counts: DailyCounts, line: (key: keyof DailyCounts, count: number) => string) =>
  (Object.keys(DAILY_EN) as (keyof DailyCounts)[])
    .filter((key) => counts[key] > 0)
    .map((key) => line(key, counts[key]));

export const ALERT_TEXTS: Record<Locale, Texts> = {
  en: {
    TICKET_OPENED: (t) => ({
      subject: `New ticket ${t.ticketNo}`,
      lines: [...ticketEn(t), t.note, `Reported by ${t.by}`],
    }),
    TICKET_ASSIGNED: (t) => ({
      subject: `Ticket ${t.ticketNo} is yours`,
      lines: [...ticketEn(t), t.note],
    }),
    APPROVAL_ASKED: (t) => ({
      subject: `Approve ${money(t.amount)} for ${t.ticketNo}?`,
      lines: [
        `${t.asset}, ${t.department}`,
        `Problem: ${t.problem.name}`,
        t.note,
        `Asked by ${t.by}`,
      ],
    }),
    APPROVED: (t) => ({
      subject: `Cost of ${t.ticketNo} approved`,
      lines: [`${t.asset}, ${t.department}`, t.note, `By ${t.by}`],
    }),
    REJECTED: (t) => ({
      subject: `Cost of ${t.ticketNo} not approved`,
      lines: [`${t.asset}, ${t.department}`, t.note, `By ${t.by}`],
    }),
    RESOLVED: (t) => ({
      subject: `${t.ticketNo} is repaired. Does it work?`,
      lines: [`${t.asset}, ${t.department}`, t.note, 'Please check it and confirm.'],
    }),
    REOPENED: (t) => ({
      subject: `${t.ticketNo} is open again`,
      lines: [...ticketEn(t), t.note, `By ${t.by}`],
    }),
    REQUEST_ASKED: (r) => ({
      subject: `${KIND_EN[r.kind]} ${r.no} needs your decision`,
      lines: [...requestLines('en', r), `Asked by ${r.by}`],
    }),
    REQUEST_APPROVED: (r) => ({
      subject: `${KIND_EN[r.kind]} ${r.no} approved`,
      lines: [...requestLines('en', r), `By ${r.by}`],
    }),
    REQUEST_REJECTED: (r) => ({
      subject: `${KIND_EN[r.kind]} ${r.no} not approved`,
      lines: [...requestLines('en', r), `By ${r.by}`],
    }),
    REQUEST_TO_ISSUE: (r) => ({
      subject: `${KIND_EN[r.kind]} ${r.no} can be handed out`,
      lines: requestLines('en', r),
    }),
    DAILY: ({ counts }) => ({
      subject: 'Waiting today',
      lines: daily(counts, (key, count) => `${DAILY_EN[key]}: ${count}`),
    }),
    SUMMARY: ({ company, month }) => ({
      subject: `Assets and repairs in ${monthName(month, 'en')}`,
      lines: [`The summary of ${company} for ${monthName(month, 'en')} is in the attached PDF.`],
    }),
    TEST: () => ({ subject: 'Test alert', lines: ['Your alerts arrive here.'] }),
  },
  bn: {
    TICKET_OPENED: (t) => ({
      subject: `নতুন টিকেট ${t.ticketNo}`,
      lines: [...ticketBn(t), t.note, `জানিয়েছেন: ${t.by}`],
    }),
    TICKET_ASSIGNED: (t) => ({
      subject: `টিকেট ${t.ticketNo} আপনার কাছে`,
      lines: [...ticketBn(t), t.note],
    }),
    APPROVAL_ASKED: (t) => ({
      subject: `${t.ticketNo}: ${money(t.amount)} খরচের অনুমোদন দরকার`,
      lines: [
        `${t.asset}, ${t.department}`,
        `সমস্যা: ${t.problem.nameBn ?? t.problem.name}`,
        t.note,
        `চেয়েছেন: ${t.by}`,
      ],
    }),
    APPROVED: (t) => ({
      subject: `${t.ticketNo}: খরচ অনুমোদিত`,
      lines: [`${t.asset}, ${t.department}`, t.note, `অনুমোদন করেছেন: ${t.by}`],
    }),
    REJECTED: (t) => ({
      subject: `${t.ticketNo}: খরচ অনুমোদন হয়নি`,
      lines: [`${t.asset}, ${t.department}`, t.note, `সিদ্ধান্ত দিয়েছেন: ${t.by}`],
    }),
    RESOLVED: (t) => ({
      subject: `${t.ticketNo} মেরামত হয়েছে। ঠিক আছে কি?`,
      lines: [`${t.asset}, ${t.department}`, t.note, 'দেখে নিশ্চিত করুন।'],
    }),
    REOPENED: (t) => ({
      subject: `${t.ticketNo} আবার খোলা হয়েছে`,
      lines: [...ticketBn(t), t.note, `খুলেছেন: ${t.by}`],
    }),
    REQUEST_ASKED: (r) => ({
      subject: `${KIND_BN[r.kind]} ${r.no}: আপনার সিদ্ধান্ত দরকার`,
      lines: [...requestLines('bn', r), `চেয়েছেন: ${r.by}`],
    }),
    REQUEST_APPROVED: (r) => ({
      subject: `${KIND_BN[r.kind]} ${r.no} অনুমোদিত`,
      lines: [...requestLines('bn', r), `অনুমোদন করেছেন: ${r.by}`],
    }),
    REQUEST_REJECTED: (r) => ({
      subject: `${KIND_BN[r.kind]} ${r.no} অনুমোদন হয়নি`,
      lines: [...requestLines('bn', r), `সিদ্ধান্ত দিয়েছেন: ${r.by}`],
    }),
    REQUEST_TO_ISSUE: (r) => ({
      subject: `${KIND_BN[r.kind]} ${r.no}: এখন দেওয়া যাবে`,
      lines: requestLines('bn', r),
    }),
    DAILY: ({ counts }) => ({
      subject: 'আজ যা বাকি',
      lines: daily(counts, (key, count) => `${count}${DAILY_BN[key]}`),
    }),
    SUMMARY: ({ company, month }) => ({
      subject: `${monthName(month, 'bn')}: অ্যাসেট ও মেরামত`,
      lines: [`${company}-এর ${monthName(month, 'bn')} মাসের সারাংশ সঙ্গের PDF-এ আছে।`],
    }),
    TEST: () => ({ subject: 'পরীক্ষামূলক অ্যালার্ট', lines: ['আপনার অ্যালার্ট এখানে আসবে।'] }),
  },
};
