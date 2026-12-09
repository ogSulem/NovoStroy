import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';

export function Field({
  label,
  value,
  onChange,
  suffix,
  type = 'number',
  step,
  min,
  max,
  hint,
  className,
  onFocus,
  onBlur,
  inputMode,
}: {
  label?: string;
  value: number | string;
  onChange: (v: string) => void;
  suffix?: string;
  type?: string;
  step?: number;
  min?: number;
  max?: number;
  hint?: string;
  className?: string;
  onFocus?: () => void;
  onBlur?: () => void;
  inputMode?: 'decimal' | 'numeric';
}) {
  return (
    <label className={clsx('block', className)}>
      {label && <div className="lbl mb-1.5">{label}</div>}
      <div className="relative">
        <input
          className="field pr-9"
          type={type}
          value={value}
          step={step}
          min={min}
          max={max}
          inputMode={inputMode ?? 'decimal'}
          onFocus={onFocus}
          onBlur={onBlur}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter завершает ввод: значение фиксируется так же, как при уходе из поля
            if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
          }}
        />
        {suffix && (
          <span
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold"
            style={{ color: 'var(--text-mute)' }}
          >
            {suffix}
          </span>
        )}
      </div>
      {hint && (
        <div className="mt-1 text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
          {hint}
        </div>
      )}
    </label>
  );
}

export function NumField({
  label,
  value,
  onNum,
  suffix,
  step = 1,
  hint,
  className,
  min,
  max,
}: {
  label?: string;
  value: number;
  onNum: (v: number) => void;
  suffix?: string;
  step?: number;
  hint?: string;
  className?: string;
  min?: number;
  max?: number;
}) {
  // Пока поле в фокусе, показываем ровно то, что набрал человек.
  // Раньше значение поджималось к границам на каждом нажатии: набрав «8»
  // в поле с минимумом 2400, пользователь сразу получал 2400 и не мог
  // ввести 8000. Теперь границы применяются по завершении ввода.
  const [local, setLocal] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setLocal(String(value));
  }, [value, focused]);

  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const commit = () => {
    const n = Number(local.replace(',', '.'));
    if (!Number.isFinite(n) || local.trim() === '' || local === '-') {
      setLocal(String(value));
      return;
    }
    const v = clamp(n);
    setLocal(String(v));
    if (v !== value) onNum(v);
  };

  return (
    <Field
      label={label}
      value={local}
      suffix={suffix}
      step={step}
      min={min}
      max={max}
      hint={hint}
      className={className}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onChange={(v) => {
        setLocal(v);
        const n = Number(v.replace(',', '.'));
        // промежуточные значения пропускаем сразу, если они уже в допустимом
        // диапазоне — смета пересчитывается на ходу, не дожидаясь потери фокуса
        if (Number.isFinite(n) && v.trim() !== '' && v !== '-' && n >= (min ?? -Infinity) && n <= (max ?? Infinity)) {
          onNum(n);
        }
      }}
    />
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <label className={clsx('block', className)}>
      {label && <div className="lbl mb-1.5">{label}</div>}
      <div className="relative">
        <select
          className="field appearance-none pr-9 cursor-pointer"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={15}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
          style={{ color: 'var(--text-mute)' }}
        />
      </div>
    </label>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <div>
        <div className="text-[13px] font-bold">{label}</div>
        {hint && (
          <div className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
            {hint}
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label={label}
        aria-pressed={checked}
        role="switch"
        className="switch mt-0.5"
        data-on={checked}
        onClick={() => onChange(!checked)}
      />
    </div>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 py-1.5">
      <span
        className="mt-0.5 grid h-4.5 w-4.5 shrink-0 place-items-center rounded-[6px] border transition-all"
        style={{
          width: 18,
          height: 18,
          borderColor: checked ? 'transparent' : 'var(--border-strong)',
          background: checked ? 'linear-gradient(180deg,var(--accent),var(--accent-2))' : 'transparent',
          boxShadow: checked ? '0 4px 12px -6px var(--accent)' : 'none',
        }}
      >
        {checked && (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <path d="M2 6.2 4.6 8.8 10 3.4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      </span>
      <span>
        <span className="block text-[13px] font-semibold leading-tight">{label}</span>
        {hint && <span className="mt-0.5 block text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>{hint}</span>}
      </span>
    </label>
  );
}

export function Card({
  title,
  right,
  children,
  className,
  icon,
  desc,
}: {
  title?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
  desc?: string;
}) {
  return (
    <section
      className={clsx('rounded-[14px] border p-3.5', className)}
      style={{
        borderColor: 'var(--border)',
        background: 'linear-gradient(180deg, color-mix(in oklab, var(--panel-solid) 92%, transparent), color-mix(in oklab, var(--panel-solid) 74%, transparent))',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      {(title || right) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {icon && (
              <span
                className="mt-px grid h-6 w-6 shrink-0 place-items-center rounded-[7px]"
                style={{ color: 'var(--accent)', background: 'var(--accent-soft)' }}
              >
                {icon}
              </span>
            )}
            <div>
              {title && <h3 className="text-[13.5px] font-bold leading-tight tracking-[-0.01em]">{title}</h3>}
              {desc && <p className="mt-1 text-[11.5px] leading-snug" style={{ color: 'var(--text-mute)' }}>{desc}</p>}
            </div>
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  unit,
  tone,
  icon,
  sub,
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: 'accent' | 'good' | 'warn' | 'muted';
  icon?: React.ReactNode;
  sub?: string;
}) {
  const color =
    tone === 'good' ? 'var(--good)' : tone === 'warn' ? 'var(--warn)' : tone === 'muted' ? 'var(--text-dim)' : 'var(--accent)';
  return (
    <div
      className="rounded-[11px] border px-3 py-2.5"
      style={{ borderColor: 'var(--border)', background: 'color-mix(in oklab, var(--panel-2) 62%, transparent)' }}
    >
      <div className="flex items-center gap-1.5">
        {icon && <span style={{ color }}>{icon}</span>}
        <span className="lbl" style={{ fontSize: 11 }}>{label}</span>
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="tnum text-[18px] font-bold leading-none tracking-[-0.02em]">{value}</span>
        {unit && <span className="text-[11px] font-semibold" style={{ color: 'var(--text-mute)' }}>{unit}</span>}
      </div>
      {sub && <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-mute)' }}>{sub}</div>}
    </div>
  );
}

export function Divider({ label }: { label?: string }) {
  if (!label) return <div className="my-3 h-px w-full" style={{ background: 'var(--border)' }} />;
  return (
    <div className="my-4 flex items-center gap-3">
      <div className="h-px flex-1" style={{ background: 'var(--border)' }} />
      <span className="lbl" style={{ fontSize: 11 }}>{label}</span>
      <div className="h-px flex-1" style={{ background: 'var(--border)' }} />
    </div>
  );
}

export function Slider({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  format,
  accent,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  accent?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="lbl">{label}</span>
        <span className="tnum text-[12.5px] font-extrabold">{format ? format(value) : value}</span>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full outline-none"
        style={{
          background: `linear-gradient(90deg, ${accent ?? 'var(--accent)'} ${pct}%, color-mix(in oklab, var(--text-mute) 25%, transparent) ${pct}%)`,
          accentColor: 'var(--accent)',
        }}
      />
    </div>
  );
}
