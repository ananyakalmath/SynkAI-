// Shared between playwright.config.ts (which starts both servers) and every spec
// (which needs the backend's own URL to call /testing/last-email directly — Playwright
// tests only get a browser `page` pointed at the web app, not the backend).
export const BACKEND_PORT = 8010;
export const WEB_PORT = 4300;
export const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
export const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
