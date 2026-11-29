import { expect, test } from '@playwright/test';
import {
	completeOnboarding,
	emailOnDomain,
	loginViaGoogleMock,
	uniqueDomain,
	waitForHydration
} from './helpers';

// Parity: "AI Chat" (frontend/views/chat.py -> /ask). Ollama is faked — see
// backend/testing/fakes.py's rag_chat canned answer, asserted on below.

test('Ask Synk answers a question about an indexed document, with a source citation', async ({
	page
}) => {
	const email = emailOnDomain(uniqueDomain('ask'), 'admin');
	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, { fullName: 'Ask Admin', roleTitle: 'CEO', companyName: 'Ask Co' });

	await page.goto('/documents');
	await waitForHydration(page);
	await page.locator('input[type="file"]').setInputFiles({
		name: 'retro.txt',
		mimeType: 'text/plain',
		buffer: Buffer.from('Alice: What went well this sprint? Bob: The deploy pipeline.')
	});
	await expect(page.getByRole('button', { name: 'Process meeting' })).toBeEnabled();
	await page.getByRole('button', { name: 'Process meeting' }).click();
	await expect(page.getByText('processed. Executive summary ready.')).toBeVisible({ timeout: 15_000 });

	await page.goto('/ask');
	await waitForHydration(page);
	await expect(page.locator('select')).toContainText('retro.txt');

	await page.getByPlaceholder('Ask anything about this meeting…').fill('What went well?');
	await page.getByRole('button', { name: 'Ask', exact: true }).click();

	await expect(
		page.getByText('This is a fake answer generated in OLLAMA_FAKE_MODE for E2E testing. [fake]')
	).toBeVisible({ timeout: 15_000 });
	await expect(page.getByText('retro.txt · chunk 1')).toBeVisible();

	await expect(page.getByRole('button', { name: 'What was decided?' })).toBeHidden();
	await page.getByRole('button', { name: 'Clear conversation' }).click();
	await expect(page.getByRole('button', { name: 'What was decided?' })).toBeVisible();
});
