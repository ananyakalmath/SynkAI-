import { defineConfig, devices } from '@playwright/test';
import { BACKEND_PORT, BACKEND_URL, WEB_PORT, WEB_URL } from './tests-e2e/constants';

// The default, fast, fully-mocked E2E suite — see tests-e2e/README.md. Both servers
// below are isolated from real data (fresh temp DB/uploads/ChromaDB collection every
// run — see backend/testing/run_test_server.py) and faked where it matters (Ollama,
// Whisper, embeddings — see backend/testing/fakes.py), so this never touches a real
// Ollama server, the project's own data/uploads/chroma_db, or real email/SMTP.
export default defineConfig({
	testDir: 'tests-e2e',
	fullyParallel: false, // every spec shares one backend process/DB — see tests-e2e/README.md
	workers: 1,
	retries: process.env.CI ? 1 : 0,
	reporter: 'list',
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
				SYNKAI_E2E_WEB_URL: WEB_URL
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
