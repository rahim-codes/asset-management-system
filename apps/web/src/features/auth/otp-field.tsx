import { TextField } from '@/components/ui/text-field';

interface OtpFieldProps {
  label: string;
  value: string;
  onChange: (code: string) => void;
}

export function OtpField({ label, value, onChange }: OtpFieldProps) {
  return (
    <TextField
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="\d{6}"
      required
      className="text-xl tracking-[0.3em] tabular-nums"
    />
  );
}
