import { reportTotal, type ReportFormValues } from '@ams/shared';
import { describe, expect, it } from 'vitest';
import { checkReport } from '@/features/tickets/check-report';

const form = (change: Partial<ReportFormValues> = {}): ReportFormValues => ({
  diagnosis: '',
  workDone: '',
  labourCost: '0',
  otherCost: '',
  otherCostNote: '',
  parts: [],
  ...change,
});
const part = { partId: '', description: 'Fuse', quantity: '3', unitPrice: '0.35' };

describe('service report on the phone', () => {
  it('saves a draft without texts, but does not finish without them', () => {
    expect(checkReport(form(), false).input).toMatchObject({ labourCost: 0, otherCost: 0 });
    expect(checkReport(form({ workDone: '  ' }), true)).toEqual({
      input: null,
      problems: { diagnosis: 'required', workDone: 'required' },
    });
    expect(checkReport(form({ diagnosis: 'Dust', workDone: 'Cleaned' }), true).input).toBeTruthy();
  });

  it('names the field that is wrong', () => {
    const parts = [part, { ...part, quantity: '0' }, { ...part, unitPrice: 'ten' }];
    expect(checkReport(form({ parts, labourCost: '-5' }), false).problems).toEqual({
      labourCost: 'invalid',
      'parts.1.quantity': 'invalid',
      'parts.2.unitPrice': 'invalid',
    });
    const unnamed = checkReport(form({ parts: [{ ...part, description: ' ' }] }), false);
    expect(unnamed.problems).toEqual({ 'parts.0.description': 'required' });
  });

  it('adds up the costs while they are typed', () => {
    const values = form({ parts: [part], labourCost: '500', otherCost: 'x' });
    expect(reportTotal(values, '100.5')).toBe(601.55);
  });
});
