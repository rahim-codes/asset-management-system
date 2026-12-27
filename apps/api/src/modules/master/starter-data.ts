import type { Tx } from '../../database/database.service.js';
import { nextCode } from './code-counter.js';

type Names = readonly [name: string, nameBn: string];

/** FR-06: what every new company finds ready. Prefix, names, and the usual problems of the category. */
const CATEGORIES: readonly (readonly [prefix: string, ...Names, problems: readonly Names[]])[] = [
  [
    'IT-LAP',
    'Laptop',
    'ল্যাপটপ',
    [
      ['Battery not charging', 'ব্যাটারি চার্জ হচ্ছে না'],
      ['Slow', 'ধীরে চলছে'],
      ['Keyboard not working', 'কীবোর্ড কাজ করছে না'],
    ],
  ],
  [
    'IT-PCB',
    'Desktop PC',
    'ডেস্কটপ পিসি',
    [
      ['No display', 'ডিসপ্লে আসছে না'],
      ['Restarts by itself', 'নিজে নিজে রিস্টার্ট হয়'],
    ],
  ],
  ['IT-MON', 'Monitor', 'মনিটর', [['Lines on the screen', 'স্ক্রিনে দাগ']]],
  [
    'IT-PRN',
    'Printer',
    'প্রিন্টার',
    [
      ['Paper jam', 'কাগজ আটকে যায়'],
      ['Faint print', 'প্রিন্ট হালকা'],
    ],
  ],
  ['IT-UPS', 'UPS', 'ইউপিএস', [['No backup', 'ব্যাকআপ দিচ্ছে না']]],
  [
    'IT-NET',
    'Network device',
    'নেটওয়ার্ক ডিভাইস',
    [
      ['Port down', 'পোর্ট কাজ করছে না'],
      ['Network down', 'নেটওয়ার্ক নেই'],
    ],
  ],
  ['IT-CAM', 'CCTV camera', 'সিসিটিভি ক্যামেরা', [['No picture', 'ছবি আসছে না']]],
  [
    'MC-SEW',
    'Sewing machine',
    'সেলাই মেশিন',
    [
      ['Thread breaking', 'সুতা ছিঁড়ে যায়'],
      ['Skipped stitches', 'সেলাই বাদ যায়'],
    ],
  ],
  [
    'MC-KNT',
    'Knitting machine',
    'নিটিং মেশিন',
    [
      ['Belt worn', 'বেল্ট ক্ষয়'],
      ['Needle broken', 'সুই ভাঙা'],
    ],
  ],
  ['MC-DYE', 'Dyeing machine', 'ডাইং মেশিন', [['Temperature not rising', 'তাপমাত্রা বাড়ছে না']]],
  [
    'MC-PMP',
    'Pump',
    'পাম্প',
    [
      ['Motor overheating', 'মোটর গরম হয়'],
      ['Water leaking', 'পানি পড়ছে'],
      ['Low pressure', 'চাপ কম'],
    ],
  ],
  [
    'EL-GEN',
    'Generator',
    'জেনারেটর',
    [
      ['Oil leak', 'তেল পড়ছে'],
      ['Does not start', 'চালু হয় না'],
    ],
  ],
  [
    'EL-ACN',
    'Air conditioner',
    'এসি',
    [
      ['Not cooling', 'ঠান্ডা হচ্ছে না'],
      ['Water dripping', 'পানি পড়ছে'],
    ],
  ],
  ['EL-PNL', 'Distribution panel', 'ডিস্ট্রিবিউশন প্যানেল', [['Breaker tripping', 'ব্রেকার পড়ে যায়']]],
  ['FR-GEN', 'Furniture', 'আসবাবপত্র', [['Broken part', 'অংশ ভাঙা']]],
];

const GENERAL_PROBLEMS: readonly Names[] = [
  ['Does not turn on', 'চালু হচ্ছে না'],
  ['Power failure', 'বিদ্যুৎ সমস্যা'],
  ['Strange noise', 'অস্বাভাবিক শব্দ'],
];

const PARTS: readonly (readonly [...Names, unit: string, minimumStock: number])[] = [
  ['Bearing 6205', 'বেয়ারিং 6205', 'pcs', 20],
  ['Mechanical seal, 40 mm', 'মেকানিক্যাল সিল, ৪০ মিমি', 'pcs', 4],
  ['Drive belt, knitting', 'ড্রাইভ বেল্ট, নিটিং', 'pcs', 2],
  ['Sewing needle', 'সেলাই সুই', 'pcs', 100],
  ['Inverter 5.5 kW', 'ইনভার্টার ৫.৫ কিলোওয়াট', 'pcs', 1],
  ['Contactor 32 A', 'কন্টাক্টর ৩২ অ্যাম্পিয়ার', 'pcs', 6],
  ['AC capacitor 45 µF', 'এসি ক্যাপাসিটর ৪৫ µF', 'pcs', 6],
  ['SSD 512 GB', 'এসএসডি ৫১২ জিবি', 'pcs', 5],
  ['Toner, black', 'টোনার, কালো', 'pcs', 6],
  ['UPS battery 12 V', 'ইউপিএস ব্যাটারি ১২ ভোল্ট', 'pcs', 4],
  ['Lubricating oil', 'লুব্রিকেটিং তেল', 'litre', 10],
];

export async function addStarterData(tx: Tx, companyId: string): Promise<void> {
  for (const [codePrefix, name, nameBn, problems] of CATEGORIES) {
    const { id: categoryId } = await tx.category.create({
      data: { companyId, codePrefix, name, nameBn },
    });
    await tx.problemType.createMany({
      data: problems.map(([problem, problemBn]) => ({
        companyId,
        categoryId,
        name: problem,
        nameBn: problemBn,
      })),
    });
  }
  await tx.problemType.createMany({
    data: [
      ...GENERAL_PROBLEMS.map(([name, nameBn]) => ({ companyId, name, nameBn })),
      { companyId, name: 'Other', nameBn: 'অন্যান্য', isOther: true },
    ],
  });
  for (const [name, nameBn, unit, minimumStock] of PARTS) {
    const partNo = await nextCode(tx, companyId, 'PT');
    await tx.part.create({ data: { companyId, partNo, name, nameBn, unit, minimumStock } });
  }
}
