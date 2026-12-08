import type { InputHTMLAttributes, ReactNode } from 'react';

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  description?: string;
  error?: string;
  trailing?: ReactNode;
  highlighted?: boolean;
}

export function FormField({
  label,
  description,
  error,
  id,
  required,
  trailing,
  highlighted = false,
  ...inputProps
}: FormFieldProps) {
  const fieldId = id ?? inputProps.name;
  const descriptionId = description ? `${fieldId}-description` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field${highlighted ? ' field-highlighted' : ''}`}>
      <div className="field-heading">
        <label className="field-label" htmlFor={fieldId}>
          {label}
          {required && (
            <>
              <span className="required-mark" aria-hidden="true"> *</span>
              <span className="sr-only"> (required)</span>
            </>
          )}
        </label>
        {trailing}
      </div>
      {description && <p className="field-description" id={descriptionId}>{description}</p>}
      <input
        className={`text-input${error ? ' has-error' : ''}`}
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {error && <p className="field-error" id={errorId} role="alert">{error}</p>}
    </div>
  );
}
