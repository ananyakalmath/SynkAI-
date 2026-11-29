import { defineConfig, devices } from '@playwright/test';
import { BACKEND_PORT, BACKEND_URL, WEB_PORT, WEB_URL } from './tests-e2e/constants';

// The ONE manually-run, real-Ollama end-to-end test — see tests-e2e-manual/README.md.
// Everything else about isolation (temp DB/uploads/ChromaDB collection) is identical
// to playwright.config.ts; only OLLAMA_FAKE_MODE differs (left off here), via
// SYNKAI_E2E_REAL_OLLAMA=1. Requires a real local Ollama server with OLLAMA_MODEL and
// OLLAMA_EMBED_MODEL already pulled — run with: npm run test:e2e:real
export default defineConfig({
	testDir: 'tests-e2e-manual',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	reporter: 'list',
	timeout: 5 * 60_000, // real local inference is slow — minutes, not seconds
	use: {
		baseURL: WEB_URL,
		trace: 'retain-on-failure'
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] }
		}
	],
	webServer: [
		{
			command: 'cd .. && venv/bin/python -m backend.testing.run_test_server',
			url: `${BACKEND_URL}/health`,
			reuseExistingServer: !process.env.CI,
			timeout: 30_000,
			stdout: 'pipe',
			stderr: 'pipe',
			env: {
				PORT: String(BACKEND_PORT),
				SYNKAI_E2E_WEB_URL: WEB_URL,
				SYNKAI_E2E_REAL_OLLAMA: '1'
			}
		},
		{
			command: `npm run dev -- --port ${WEB_PORT} --host 127.0.0.1 --strictPort`,
			url: WEB_URL,
			reuseExistingServer: !process.env.CI,
			timeout: 30_000,
			stdout: 'pipe',
			stderr: 'pipe',
			env: {
				BACKEND_URL,
				PLAYWRIGHT_TEST_MODE: 'true',
				SESSION_COOKIE_SECURE: 'false'
			}
		}
	]
});
