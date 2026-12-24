import { useState } from 'react';
import { useT } from '../../shared/i18n';
import { closeBook, submitPassword } from '../viewer/session';

export function PasswordForm({ name, wrong }: { name: string; wrong: boolean }) {
  const t = useT();
  const [password, setPassword] = useState('');
  return (
    <form
      className="password-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submitPassword(password);
      }}
    >
      <h1>{t('passwordTitle', { name })}</h1>
      <label>
        {t('passwordLabel')}
        <input
          type="password"
          autoFocus
          autoComplete="off"
          value={password}
          aria-invalid={wrong}
          aria-describedby="password-note"
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {wrong && (
        <p role="alert" className="error-text">
          {t('error.password-wrong')}
        </p>
      )}
      <p id="password-note">{t('passwordNote')}</p>
      <div className="printout-actions">
        <button type="submit" className="button button-primary" disabled={!password}>
          {t('unlock')}
        </button>
        <button type="button" className="button" onClick={closeBook}>
          {t('cancel')}
        </button>
      </div>
    </form>
  );
}
