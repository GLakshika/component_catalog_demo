import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface FormActionsProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  note?: string;
}

export function FormActions({ children, note, ...buttonProps }: FormActionsProps) {
  return (
    <div className="form-actions">
      {note && <span className="form-action-note">{note}</span>}
      <button className="button button-primary" type="submit" {...buttonProps}>
        {children}
        <span aria-hidden="true">→</span>
      </button>
    </div>
  );
}
