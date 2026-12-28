// Form fields with a label, a hint and an error message

import clsx from "clsx";
import { forwardRef } from "react";

// One-line text field; forwardRef lets a page set the focus in it
export const Input = forwardRef(function Input({ label, error, hint, id, className, right, ...props }, ref) {
  const inputId = id || props.name;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-[13px] font-medium text-ink-2">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={clsx(
            "h-11 w-full rounded-tile border bg-surface px-3.5 text-[15px] text-ink placeholder:text-ink-3 transition-colors",
            "focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10",
            error ? "border-risk" : "border-line-strong",
            right && "pr-11",
            className
          )}
          {...props}
        />
        {right && <div className="absolute inset-y-0 right-0 flex items-center pr-2">{right}</div>}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="text-[13px] text-risk">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[13px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
});

// Small dropdown for filters
export function Select({ label, id, children, className, ...props }) {
  return (
    <label className="inline-flex items-center gap-2 text-[13px] text-ink-2" htmlFor={id}>
      {label}
      <select
        id={id}
        className={clsx(
          "h-9 rounded-tile border border-line-strong bg-surface px-3 pr-8 text-sm text-ink focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10",
          className
        )}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

// Text box with several lines and a character counter
export function Textarea({ label, error, hint, id, name, className, maxLength, value, ...props }) {
  const fieldId = id || name;
  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-baseline justify-between">
          <label htmlFor={fieldId} className="block text-[13px] font-medium text-ink-2">
            {label}
          </label>
          {maxLength && <span className="text-[12px] text-ink-3">{(value || "").length} / {maxLength}</span>}
        </div>
      )}
      <textarea
        id={fieldId}
        name={name}
        value={value}
        maxLength={maxLength}
        aria-invalid={!!error}
        className={clsx(
          "min-h-[110px] w-full resize-y rounded-tile border bg-surface px-3.5 py-2.5 text-[15px] leading-relaxed text-ink placeholder:text-ink-3",
          "focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10",
          error ? "border-risk" : "border-line-strong",
          className
        )}
        {...props}
      />
      {error ? <p className="text-[13px] text-risk">{error}</p> : hint ? <p className="text-[13px] text-ink-3">{hint}</p> : null}
    </div>
  );
}

// Full-width labelled select for forms
export function SelectField({ label, id, name, children, hint, className, ...props }) {
  const fieldId = id || name;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-[13px] font-medium text-ink-2">
          {label}
        </label>
      )}
      <select
        id={fieldId}
        name={name}
        className={clsx(
          "h-11 w-full rounded-tile border border-line-strong bg-surface px-3 text-[15px] text-ink focus:border-forest focus:outline-none focus:ring-4 focus:ring-forest/10",
          className
        )}
        {...props}
      >
        {children}
      </select>
      {hint && <p className="text-[13px] text-ink-3">{hint}</p>}
    </div>
  );
}

// Type a word, press Enter or comma to add it as a chip
export function ChipsInput({ label, id, values, onChange, placeholder, max = 30, hint }) {
  // Adds a chip, unless it is empty or already there
  const add = (raw) => {
    const v = raw.trim().replace(/,$/, "");
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase()) && values.length < max) onChange([...values, v]);
  };
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-[13px] font-medium text-ink-2">
          {label}
        </label>
      )}
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-tile border border-line-strong bg-surface px-2 py-1.5 focus-within:border-forest focus-within:ring-4 focus-within:ring-forest/10">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-forest-mist py-0.5 pl-2.5 pr-1 text-[13px] text-forest">
            {v}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-forest/10" aria-label={`Remove ${v}`}>
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          placeholder={values.length ? "" : placeholder}
          className="h-8 min-w-[120px] flex-1 bg-transparent px-1.5 text-[15px] outline-none placeholder:text-ink-3"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(e.currentTarget.value);
              e.currentTarget.value = "";
            } else if (e.key === "Backspace" && !e.currentTarget.value && values.length) {
              onChange(values.slice(0, -1));
            }
          }}
          onBlur={(e) => {
            add(e.currentTarget.value);
            e.currentTarget.value = "";
          }}
        />
      </div>
      {hint && <p className="text-[13px] text-ink-3">{hint}</p>}
    </div>
  );
}
