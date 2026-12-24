import '@fontsource-variable/martian-mono/wdth.css';
import '@fontsource-variable/schibsted-grotesk';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// No <StrictMode>: its development-only double ref calls make react-pageflip 2.0.3 register
// every page twice (it collects DOM nodes by pushing from ref callbacks).
createRoot(document.getElementById('root') as HTMLElement).render(<App />);
