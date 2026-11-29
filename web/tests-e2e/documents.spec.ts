import { expect, test } from '@playwright/test';
import {
	completeOnboarding,
	emailOnDomain,
	loginViaGoogleMock,
	uniqueDomain,
	waitForHydration
} from './helpers';

// Parity: "Upload & Summarize" (frontend/views/upload.py -> /documents upload form),
// "Meeting Analysis" (frontend/views/analysis.py -> /documents/[id] analysis panel),
// "Meeting History — search/filter" (frontend/views/history.py -> /documents list).
// Ollama/embeddings are faked (OLLAMA_FAKE_MODE) — see backend/testing/fakes.py for
// the canned responses asserted on below.

async function signUpFreshWorkspace(page: import('@playwright/test').Page, label: string) {
	const email = emailOnDomain(uniqueDomain(label), 'admin');
	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, { fullName: 'Doc Admin', roleTitle: 'CEO', companyName: `${label} Co` });
	await expect(page).toHaveURL(/\/dashboard/);
}

test('upload a transcript, see its summary, then run analysis and search history', async ({
	page
}) => {
	await signUpFreshWorkspace(page, 'documents');

	await page.goto('/documents');
	await waitForHydration(page);
	await page.locator('input[type="file"]').setInputFiles({
		name: 'standup.txt',
		mimeType: 'text/plain',
		buffer: Buffer.from(
			"Alice: Let's ship the feature by Friday.\nBob: Agreed, I will own the deploy."
		)
	});
	await expect(page.getByRole('button', { name: 'Process meeting' })).toBeEnabled();
	await page.getByRole('button', { name: 'Process meeting' }).click();

	await expect(page.getByText('processed. Executive summary ready.')).toBeVisible({ timeout: 15_000 });
	await page.getByRole('link', { name: 'Open document →' }).click();

	await expect(page).toHaveURL(/\/documents\//);
	await expect(page.getByText('The team reviewed progress and agreed on next steps. [fake]')).toBeVisible();
	await expect(page.getByText('Generated locally by qwen3 via Ollama.')).toBeVisible();

	await page.getByRole('button', { name: 'Run analysis' }).click();
	await expect(page.getByText('Follow up on the roadmap')).toBeVisible({ timeout: 15_000 });
	await expect(page.getByText('Proceed with the plan discussed.')).toBeVisible();
	await expect(page.getByText('Launch review')).toBeVisible();
	await expect(page.getByText('Dependency on a third-party API')).toBeVisible();

	await page.goto('/documents');
	await expect(page.getByText('standup.txt')).toBeVisible();
	await expect(page.locator('.status-badge')).toHaveText('analysed');

	await page.getByPlaceholder('Search documents…').fill('standup');
	await expect(page.getByText('standup.txt')).toBeVisible();
	await page.getByPlaceholder('Search documents…').fill('nothing-matches-this');
	await expect(page.getByText('Nothing matches that search or filter.')).toBeVisible();
});
