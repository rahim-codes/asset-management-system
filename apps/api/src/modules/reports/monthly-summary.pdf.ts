import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  REPORT_LABELS,
  REPORTS,
  reportDefinition,
  wordFor,
  type Locale,
  type ReportCell,
  type ReportColumn,
  type ReportColumnType,
} from '@ams/shared';
import PDFDocument from 'pdfkit';
import { dayInDhaka } from '../../common/day.js';
import { monthName } from '../notifications/alert-texts.js';
import type { MonthlySummary, SummaryReport } from './monthly-summary.service.js';

const FONTS = '@expo-google-fonts/anek-bangla';
const { resolve } = createRequire(import.meta.url);
// The standard fonts of PDF have no Bangla letters and no ৳.
const REGULAR = readFileSync(resolve(`${FONTS}/400Regular/AnekBangla_400Regular.ttf`));
const BOLD = readFileSync(resolve(`${FONTS}/700Bold/AnekBangla_700Bold.ttf`));

const INK = '#12262b';
const MUTED = '#51666c';
const LINE = '#d5dfe1';
const SOFT = '#eef3f4';
const MARGIN = 40;
const GAP = 14;
const ROW = 19;
const TOP_ROWS = 8;

const TEXTS = {
  en: {
    title: 'Monthly summary',
    opened: 'New tickets',
    closed: 'Closed tickets',
    inTime: 'Repaired in time',
    overdue: 'Overdue today',
    cost: 'Repair cost',
    before: (amount: string) => `${amount} the month before`,
    assets: 'Assets in use or stock',
    value: 'Bought for',
    nothing: 'Nothing in this month.',
    more: (count: number) => `and ${count} more in the web app`,
    noBudget: 'No budget is set.',
    made: (day: string, page: number, pages: number) => `Made on ${day}. Page ${page} of ${pages}`,
  },
  bn: {
    title: 'মাসিক সারাংশ',
    opened: 'নতুন টিকেট',
    closed: 'বন্ধ হওয়া টিকেট',
    inTime: 'সময়মতো মেরামত',
    overdue: 'আজ সময় পার',
    cost: 'মেরামত খরচ',
    before: (amount: string) => `আগের মাসে ${amount}`,
    assets: 'চালু বা স্টকে থাকা অ্যাসেট',
    value: 'কেনা দাম',
    nothing: 'এই মাসে কিছু নেই।',
    more: (count: number) => `আরও ${count}টি ওয়েব অ্যাপে আছে`,
    noBudget: 'কোনো বাজেট দেওয়া হয়নি।',
    made: (day: string, page: number, pages: number) => `তৈরি: ${day}। পৃষ্ঠা ${page}/${pages}`,
  },
} satisfies Record<Locale, unknown>;

/** What of each report is on the paper, and how wide each column is. */
type Table = {
  [K in SummaryReport]: [K, [keyof (typeof REPORTS)[K]['columns'], number][]];
}[SummaryReport];
const TABLES: Table[] = [
  [
    'department-costs',
    [
      ['department', 3],
      ['repairs', 1],
      ['partsCost', 1.5],
      ['labourCost', 1.5],
      ['vendorCost', 1.5],
      ['repairCost', 1.8],
    ],
  ],
  [
    'budget',
    [
      ['department', 3],
      ['budget', 2],
      ['repairCost', 2],
      ['left', 2],
      ['usedShare', 1.2],
    ],
  ],
  [
    'breakdowns',
    [
      ['asset', 3],
      ['code', 2],
      ['department', 2],
      ['repairs', 1],
      ['repairCost', 1.6],
      ['advice', 1.3],
    ],
  ],
  [
    'problems',
    [
      ['problem', 4],
      ['tickets', 1],
      ['share', 1],
    ],
  ],
  [
    'technicians',
    [
      ['technician', 3],
      ['jobs', 1],
      ['averageHours', 1.5],
      ['inTimeShare', 1.5],
      ['openedAgain', 1.4],
      ['pending', 1],
    ],
  ],
  [
    'parts',
    [
      ['part', 4],
      ['quantity', 1.2],
      ['cost', 1.6],
    ],
  ],
];

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const money = (value: ReportCell) => `৳${number.format(Number(value ?? 0))}`;

/** An A4 page or two. */
export async function drawSummary(summary: MonthlySummary): Promise<Buffer> {
  const { company, month, locale, numbers, reports } = summary;
  const t = TEXTS[locale];
  const labels = REPORT_LABELS[locale];
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    bufferPages: true,
    info: { Title: `${t.title}, ${monthName(month, locale)}`, Author: company },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((done, fail) => {
    doc.on('end', done);
    doc.on('error', fail);
  });
  doc.registerFont('regular', REGULAR);
  doc.registerFont('bold', BOLD);

  const width = doc.page.width - 2 * MARGIN;
  const bottom = doc.page.height - MARGIN - 20;
  let y = MARGIN;

  const write = (
    text: string,
    x: number,
    top: number,
    options: {
      size?: number;
      bold?: boolean;
      color?: string;
      width?: number;
      right?: boolean;
    } = {},
  ) => {
    const { size = 10, bold = false, color = INK, width: space = width, right = false } = options;
    doc
      .font(bold ? 'bold' : 'regular')
      .fontSize(size)
      .fillColor(color);
    let line = text;
    // PDFKit can cut a text itself, but it cuts inside a Bangla letter.
    if (doc.widthOfString(line) > space) {
      const letters = [...new Intl.Segmenter(locale).segment(line)].map(({ segment }) => segment);
      while (letters.length > 1 && doc.widthOfString(`${letters.join('')}…`) > space) letters.pop();
      line = `${letters.join('').trimEnd()}…`;
    }
    const start = right ? x + space - doc.widthOfString(line) : x;
    doc.text(line, start, top, { lineBreak: false });
  };
  const makeRoom = (height: number) => {
    if (y + height <= bottom) return;
    doc.addPage();
    y = MARGIN;
  };

  write(company, MARGIN, y, { size: 11, color: MUTED });
  write(`${t.title}, ${monthName(month, locale)}`, MARGIN, y + 15, { size: 20, bold: true });
  y += 54;

  const tiles: [string, string, string?][] = [
    [t.opened, number.format(numbers.opened)],
    [t.closed, number.format(numbers.closed)],
    [t.inTime, numbers.inTimePercent === null ? '-' : `${numbers.inTimePercent}%`],
    [t.overdue, number.format(numbers.overdue)],
    [t.cost, money(numbers.repairCost), t.before(money(numbers.repairCostBefore))],
    [t.assets, number.format(numbers.assets), `${t.value} ${money(numbers.assetValue)}`],
  ];
  const COLUMNS = 3;
  const tileWidth = (width - (COLUMNS - 1) * 10) / COLUMNS;
  tiles.forEach(([label, value, note], index) => {
    const x = MARGIN + (index % COLUMNS) * (tileWidth + 10);
    const top = y + Math.floor(index / COLUMNS) * 72;
    const space = tileWidth - 20;
    doc.roundedRect(x, top, tileWidth, 62, 5).fill(SOFT);
    write(label, x + 10, top + 7, { size: 9, color: MUTED, width: space });
    write(value, x + 10, top + 19, { size: 17, bold: true, width: space });
    if (note) write(note, x + 10, top + 43, { size: 8.5, color: MUTED, width: space });
  });
  y += Math.ceil(tiles.length / COLUMNS) * 72 + 6;

  const show = (value: ReportCell | undefined, type: ReportColumnType): string => {
    if (value === null || value === undefined) return '-';
    if (type === 'money') return number.format(Number(value));
    if (type === 'percent') return `${number.format(Number(value))}%`;
    return (
      wordFor(labels, type, value) ?? (typeof value === 'number' ? number.format(value) : value)
    );
  };

  for (const [key, list] of TABLES) {
    const columns: [ReportColumn, number][] = list;
    const { columns: types } = reportDefinition(key);
    const { rows, sums } = reports[key];
    const isRight = (column: ReportColumn) =>
      ['count', 'number', 'money', 'percent'].includes(types[column]!);
    const parts = columns.reduce((sum, [, part]) => sum + part, 0);
    const line = (
      top: number,
      cell: (column: ReportColumn) => string,
      bold: boolean,
      color = INK,
    ) => {
      let x = MARGIN;
      for (const [column, part] of columns) {
        const space = (width * part) / parts;
        write(cell(column), x + 4, top + 4, {
          size: 9,
          bold,
          color,
          width: space - 8,
          right: isRight(column),
        });
        x += space;
      }
    };
    const rule = () => doc.rect(MARGIN, y, width, 0.6).fill(LINE);

    const isEmptyBudget = key === 'budget' && rows.every(({ budget }) => budget === null);
    const isEmpty = rows.length === 0 || isEmptyBudget;
    // A short table stays in one piece: title, header, rows, "more" and the sum.
    makeRoom(20 + (isEmpty ? 1 : Math.min(rows.length, TOP_ROWS) + 3) * ROW);
    write(labels.reports[key], MARGIN, y, { size: 12.5, bold: true });
    y += 20;
    if (isEmpty) {
      write(isEmptyBudget ? t.noBudget : t.nothing, MARGIN, y, { color: MUTED });
      y += ROW + GAP;
      continue;
    }
    line(y, (column) => labels.columns[column], true, MUTED);
    y += ROW;
    for (const row of rows.slice(0, TOP_ROWS)) {
      makeRoom(ROW);
      rule();
      line(y, (column) => show(row[column], types[column]!), false);
      y += ROW;
    }
    if (rows.length > TOP_ROWS) {
      makeRoom(ROW);
      rule();
      write(t.more(rows.length - TOP_ROWS), MARGIN + 4, y + 4, { size: 9, color: MUTED });
      y += ROW;
    }
    if (columns.some(([column]) => sums[column] !== undefined) && rows.length > 1) {
      makeRoom(ROW);
      rule();
      line(
        y,
        (column) => {
          if (column === columns[0]![0]) return labels.sum;
          return sums[column] === undefined ? '' : show(sums[column], types[column]!);
        },
        true,
      );
      y += ROW;
    }
    y += GAP;
  }

  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page += 1) {
    doc.switchToPage(page);
    // Below the margin PDFKit would start a new page.
    doc.page.margins.bottom = 0;
    write(t.made(dayInDhaka(), page + 1, count), MARGIN, doc.page.height - MARGIN, {
      size: 8.5,
      color: MUTED,
    });
  }
  doc.end();
  await finished;
  return Buffer.concat(chunks);
}
