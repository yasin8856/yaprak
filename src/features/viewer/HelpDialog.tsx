import { useEffect, useRef } from 'react';
import { useT, type MessageKey } from '../../shared/i18n';
import { IconButton } from '../../shared/ui/IconButton';

const SHORTCUTS: [string[], MessageKey][] = [
  [['←', '→'], 'key.nav'],
  [['Home', 'End'], 'key.ends'],
  [['+', '−', '0'], 'key.zoom'],
  [['D'], 'key.view'],
  [['T'], 'key.select'],
  [['P', 'H', 'X', 'E'], 'key.annotate'],
  [['Ctrl Z', 'Ctrl Y'], 'key.undo'],
  [['B'], 'key.bookmark'],
  [['/', 'Ctrl F'], 'key.search'],
  [['K'], 'key.thumbs'],
  [['S'], 'key.sound'],
  [['?'], 'key.help'],
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="help-title" onClose={onClose}>
      <div className="dialog-head">
        <h2 id="help-title">{t('help')}</h2>
        <IconButton icon="close" label={t('close')} onClick={() => dialog.current?.close()} />
      </div>
      <dl className="shortcuts">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={label}>
            <dt>
              {keys.map((key) => (
                <kbd key={key}>{key}</kbd>
              ))}
            </dt>
            <dd>{t(label)}</dd>
          </div>
        ))}
      </dl>
    </dialog>
  );
}
