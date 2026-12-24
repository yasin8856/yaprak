import { defineConfig, devices } from '@playwright/test';

// Set CHROMIUM_PATH to use an already installed browser instead of Playwright's own build.
const executablePath = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    launchOptions: { executablePath },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: undefined } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile/ },
  ].map((project) => (project.name === 'desktop' ? { ...project, testIgnore: /mobile/ } : project)),
  // Tests run against the production build: worker bundling and the CSP only exist there.
  webServer: {
    command: 'npm run build && npm run build:single && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
