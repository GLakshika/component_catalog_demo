import type { SelectHTMLAttributes } from 'react';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  description?: string;
  error?: string;
  highlighted?: boolean;
  options: SelectOption[];
}

export function SelectField({
  label,
  description,
  error,
  id,
  required,
  highlighted = false,
  options,
  ...selectProps
}: SelectFieldProps) {
  const fieldId = id ?? selectProps.name;
  const descriptionId = description ? `${fieldId}-description` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field${highlighted ? ' field-highlighted' : ''}`}>
      <label className="field-label" htmlFor={fieldId}>
        {label}
        {required && (
          <>
            <span className="required-mark" aria-hidden="true"> *</span>
            <span className="sr-only"> (required)</span>
          </>
        )}
      </label>
      {description && <p className="field-description" id={descriptionId}>{description}</p>}
      <select
        className={`text-input select-input${error ? ' has-error' : ''}`}
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        {...selectProps}
      >
        {options.map((option) => (
          <option value={option.value} key={option.value}>{option.label}</option>
        ))}
      </select>
      {error && <p className="field-error" id={errorId} role="alert">{error}</p>}
    </div>
  );
}
