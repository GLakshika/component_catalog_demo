interface FormFeedbackProps {
  message: string;
  tone: 'success' | 'error';
}

export function FormFeedback({ message, tone }: FormFeedbackProps) {
  return (
    <div className={`form-feedback ${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span className="feedback-icon" aria-hidden="true">{tone === 'success' ? '✓' : '!'}</span>
      {message}
    </div>
  );
}
