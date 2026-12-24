import { readdirSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * The browser itself enforces "PDFs never leave this machine": production builds cannot
 * contact any other origin. Dev is exempt because Vite's React refresh preamble is inline.
 */
const csp = (single: boolean) =>
  [
    single ? "default-src 'none'" : "default-src 'self'",
    `script-src ${single ? "'unsafe-inline' blob:" : "'self'"} 'wasm-unsafe-eval'`,
    `worker-src ${single ? 'blob: data:' : "'self' blob:"}`,
    `style-src ${single ? '' : "'self' "}'unsafe-inline'`,
    `img-src ${single ? '' : "'self' "}data: blob:`,
    `font-src ${single ? '' : "'self' "}data: blob:`,
    `connect-src ${single ? '' : "'self' "}data: blob:`,
    "object-src 'none'",
    "base-uri 'none'",
  ].join('; ');

function contentSecurityPolicy(single: boolean): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: csp(single) },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/** Embeds pdf.js' CMaps, fallback fonts and wasm decoders as `virtual:pdf-assets`. */
function pdfAssets(): Plugin {
  const id = 'virtual:pdf-assets';
  return {
    name: 'pdf-assets',
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(resolved) {
      if (resolved !== `\0${id}`) return undefined;
      const files: Record<string, string> = {};
      for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
        const path = new URL(`node_modules/pdfjs-dist/${dir}/`, import.meta.url);
        for (const name of readdirSync(path)) {
          if (!/\.(bcmap|pfb|ttf|wasm)$/.test(name) || name.startsWith('quickjs')) continue;
          files[name] = readFileSync(new URL(name, path)).toString('base64');
        }
      }
      return `export default ${JSON.stringify(files)}`;
    },
  };
}

/** Folds script, styles and icon into index.html, so one double-clickable file remains. */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    generateBundle: {
      // After Vite has resolved its own placeholders in the code.
      order: 'post',
      handler(_, bundle) {
        const html = bundle['index.html'];
        if (html?.type !== 'asset') throw new Error('index.html is missing');
        let page = String(html.source);
        const icon = readFileSync(new URL('public/favicon.svg', import.meta.url)).toString(
          'base64',
        );
        page = page.replace(/href="[^"]*favicon\.svg"/, `href="data:image/svg+xml;base64,${icon}"`);
        for (const [name, file] of Object.entries(bundle)) {
          if (file === html) continue;
          // Replacer functions, because minified code contains `$&`-like sequences.
          if (file.type === 'chunk') {
            const code = file.code
              .replaceAll('</script', '<\\/script')
              .replaceAll('<!--', '<\\!--');
            page = page
              .replace(new RegExp(`<script[^>]*${name}[^>]*></script>`), '')
              .replace('</body>', () => `<script type="module">${code}</script></body>`);
          } else if (name.endsWith('.css')) {
            page = page.replace(
              new RegExp(`<link[^>]*${name}[^>]*>`),
              () => `<style>${String(file.source)}</style>`,
            );
          } else {
            this.error(`Not embedded: ${name}`);
          }
          Reflect.deleteProperty(bundle, name);
        }
        html.source = page;
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    // Relative base lets the build run from GitHub Pages sub-paths unchanged.
    base: './',
    plugins: [
      react(),
      contentSecurityPolicy(single),
      ...(single ? [pdfAssets(), singleFile()] : []),
    ],
    resolve: {
      // Modules with a `.single` twin load their data from the page instead of the network.
      alias: single ? [{ find: /^(\.\/(?:runtime|createWorker))$/, replacement: '$1.single' }] : [],
    },
    worker: { format: single ? 'iife' : 'es' },
    // Vite's dependency scan does not follow `new Worker(...)`. Without this entry it finds
    // its modules only after the first PDF is opened and reloads the page, closing the book.
    optimizeDeps: { entries: ['index.html', 'src/core/text/text.worker.ts'] },
    build: {
      target: 'es2023',
      ...(single && {
        outDir: 'dist-single',
        copyPublicDir: false,
        assetsInlineLimit: () => true,
        cssCodeSplit: false,
        modulePreload: false,
        chunkSizeWarningLimit: 10_000,
        rolldownOptions: { output: { codeSplitting: false } },
      }),
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/test-setup.ts'],
      restoreMocks: true,
    },
  };
});
