import { createContext, useContext } from 'react';

/** CSS width of one leaf. A context, because react-pageflip freezes the props of its children. */
export const PageWidthContext = createContext(0);

export const usePageWidth = () => useContext(PageWidthContext);
