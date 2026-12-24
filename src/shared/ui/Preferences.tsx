import { LOCALES, useT, type Locale } from '../i18n';
import { THEMES, useSettings, type Theme } from '../settings';

export function Preferences() {
  const t = useT();
  const { theme, locale, set } = useSettings();
  return (
    <div className="preferences">
      <select
        aria-label={t('theme')}
        value={theme}
        onChange={(e) => set({ theme: e.target.value as Theme })}
      >
        {THEMES.map((name) => (
          <option key={name} value={name}>
            {t(`theme.${name}`)}
          </option>
        ))}
      </select>
      <select
        aria-label={t('language')}
        value={locale}
        onChange={(e) => set({ locale: e.target.value as Locale })}
      >
        {Object.entries(LOCALES).map(([code, name]) => (
          <option key={code} value={code} lang={code}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
