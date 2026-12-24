/** The slice of StPageFlip 2.0.7 we rely on; the package ships no type declarations. */
export interface FlipPage {
  getElement(): HTMLElement;
  setDensity(density: 'soft' | 'hard'): void;
  newTemporaryCopy(): FlipPage;
  getTemporaryCopy(): FlipPage | null;
  hideTemporaryCopy(): void;
}

export type FlipState = 'user_fold' | 'fold_corner' | 'flipping' | 'read';

export interface Point {
  x: number;
  y: number;
}

/** Values of StPageFlip's FlipDirection enum. */
export const FORWARD = 0;
export const BACK = 1;
export type FlipDirection = typeof FORWARD | typeof BACK;

export interface FlipMechanics {
  checkDirection(direction: FlipDirection): boolean;
  start(position: Point): boolean;
  fold(position: Point): void;
}

export interface FlipRender {
  getRect(): { left: number; top: number; width: number; height: number; pageWidth: number };
  convertToPage(position: Point, direction?: FlipDirection): Point;
  convertToGlobal(position: Point, direction?: FlipDirection): Point;
  leftPage: FlipPage | null;
  rightPage: FlipPage | null;
  flippingPage: FlipPage | null;
  bottomPage: FlipPage | null;
  boundsRect: object | null;
  animation: object | null;
  timer: number;
  render(timer: number): void;
  clear(): void;
  update(): void;
  finishAnimation(): void;
}

export interface FlipSettings {
  width: number;
  height: number;
  minWidth: number;
  maxWidth: number;
  minHeight: number;
  maxHeight: number;
  showPageCorners: boolean;
}

export interface PageFlipInstance {
  getSettings(): FlipSettings;
  getRender(): FlipRender;
  getFlipController(): FlipMechanics;
  startUserTouch(position: Point): void;
  getState(): FlipState;
  getCurrentPageIndex(): number;
  getPageCollection(): { getPages(): FlipPage[] };
  getUI(): { destroy(): void };
  update(): void;
  turnToPage(page: number): void;
  flipNext(corner?: 'top' | 'bottom'): void;
  flipPrev(corner?: 'top' | 'bottom'): void;
}
