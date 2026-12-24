import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from './Icon';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  icon: IconName;
  label: string;
  /** Set for toggle buttons; leaves `aria-pressed` out otherwise. */
  pressed?: boolean;
  shortcut?: string;
}

export function IconButton({ icon, label, pressed, shortcut, className = '', ...rest }: Props) {
  return (
    <button
      type="button"
      className={`icon-button ${className}`}
      aria-label={label}
      aria-pressed={pressed}
      title={shortcut ? `${label} (${shortcut})` : label}
      {...rest}
    >
      <Icon name={icon} filled={pressed && icon === 'bookmark'} />
    </button>
  );
}
