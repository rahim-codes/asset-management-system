/**
 * The JavaScript engine of the phone may not know which form a number needs ("1 day", "2 days").
 * These are the rules of the two languages of this app.
 */
class PluralRules {
  private readonly isBangla: boolean;

  constructor(locale?: string | string[]) {
    this.isBangla = String(locale).startsWith('bn');
  }

  select(value: number): Intl.LDMLPluralRule {
    return (this.isBangla ? value >= 0 && value <= 1 : value === 1) ? 'one' : 'other';
  }
}

if (!Intl.PluralRules) {
  Object.defineProperty(Intl, 'PluralRules', { value: PluralRules, configurable: true });
}

export {};
