import { useState, type FormEvent } from 'react';

interface ChatComposerProps {
  disabled?: boolean;
  onSend: (message: string) => void;
}

export function ChatComposer({ disabled = false, onSend }: ChatComposerProps) {
  const [draft, setDraft] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || disabled) return;
    onSend(message);
    setDraft('');
  }

  return (
    <form className="chat-composer" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="chat-input">Message the integration assistant</label>
      <input
        id="chat-input"
        className="chat-input"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Describe what you’d like to set up..."
        autoComplete="off"
        disabled={disabled}
      />
      <button className="send-button" type="submit" disabled={disabled || !draft.trim()} aria-label="Send message">
        <span aria-hidden="true">↑</span>
      </button>
    </form>
  );
}
