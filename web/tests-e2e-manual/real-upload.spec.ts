import { expect, test } from '@playwright/test';
import {
	completeOnboarding,
	emailOnDomain,
	loginViaGoogleMock,
	uniqueDomain,
	waitForHydration
} from '../tests-e2e/helpers';

// The one REAL end-to-end test: uploads an actual transcript through a real local
// Ollama (qwen3 + nomic-embed-text must already be pulled — `ollama pull qwen3` /
// `ollama pull nomic-embed-text`) and asserts a real summary comes back, not the
// canned [fake] text from backend/testing/fakes.py. Run manually with:
//
//   npm run test:e2e:real
//
// Still isolated from real data (its own temp DB/uploads/ChromaDB collection — see
// backend/testing/run_test_server.py) — only OLLAMA_FAKE_MODE is off here.
test('upload a real transcript and get a real executive summary from Ollama', async ({ page }) => {
	const email = emailOnDomain(uniqueDomain('real-upload'), 'admin');
	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, { fullName: 'Real Admin', roleTitle: 'CEO', companyName: 'Real Co' });

	await page.goto('/documents');
	await waitForHydration(page);
	await page.locator('input[type="file"]').setInputFiles({
		name: 'planning-meeting.txt',
		mimeType: 'text/plain',
		buffer: Buffer.from(
			'Alice: Welcome everyone. Today we need to decide on the Q1 roadmap.\n' +
				'Bob: I think we should prioritize the mobile app rewrite.\n' +
				'Alice: Agreed. Bob, can you own that and have a plan by next Friday?\n' +
				'Bob: Yes, I will have a plan ready by Friday.\n' +
				'Alice: Great, decision made — mobile rewrite is the Q1 priority.'
		)
	});
	await expect(page.getByRole('button', { name: 'Process meeting' })).toBeEnabled();
	await page.getByRole('button', { name: 'Process meeting' }).click();

	// Real local inference — generous timeout, no [fake] canned response.
	await expect(page.getByText('processed. Executive summary ready.')).toBeVisible({ timeout: 4 * 60_000 });
	await page.getByRole('link', { name: 'Open document →' }).click();

	await expect(page.getByText('[fake]')).toHaveCount(0);
	const summaryText = await page.locator('.prose').first().innerText();
	expect(summaryText.length).toBeGreaterThan(20);
});
