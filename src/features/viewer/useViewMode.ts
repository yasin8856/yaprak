import { useMediaQuery } from '../../shared/hooks';
import { useSettings, type ViewMode } from '../../shared/settings';
import { DOUBLE_MIN_WIDTH } from './layout';

/** The preferred mode, unless the screen is too narrow for two readable pages. */
export function useViewMode(): { mode: ViewMode; canDouble: boolean } {
  const preferred = useSettings((s) => s.viewMode);
  const canDouble = useMediaQuery(`(min-width: ${DOUBLE_MIN_WIDTH}px)`);
  return { mode: canDouble ? preferred : 'single', canDouble };
}
