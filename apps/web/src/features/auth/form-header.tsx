export function FormHeader({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-1 text-[15px] text-ink-muted">{hint}</p>
    </div>
  );
}
