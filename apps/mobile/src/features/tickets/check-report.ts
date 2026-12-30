import { serviceReportSchema, type ReportFormValues, type ServiceReportInput } from '@ams/shared';

export type FieldProblem = 'required' | 'invalid';

export interface CheckedReport {
  /** Null while a field is not correct. */
  input: ServiceReportInput | null;
  /** By the path of the field, such as "parts.0.quantity". */
  problems: Record<string, FieldProblem>;
}

/** A draft may be saved without texts. Finishing the work needs them. */
export function checkReport(values: ReportFormValues, isFinishing: boolean): CheckedReport {
  const { data, error } = serviceReportSchema.safeParse(values);
  const problems: CheckedReport['problems'] = {};
  for (const { path } of error?.issues ?? []) {
    problems[path.join('.')] = path.at(-1) === 'description' ? 'required' : 'invalid';
  }
  for (const field of ['diagnosis', 'workDone'] as const) {
    if (isFinishing && !values[field].trim()) problems[field] = 'required';
  }
  return { input: data && Object.keys(problems).length === 0 ? data : null, problems };
}
