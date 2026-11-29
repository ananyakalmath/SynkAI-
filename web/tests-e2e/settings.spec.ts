import { expect, test } from '@playwright/test';
import { completeOnboarding, emailOnDomain, loginViaGoogleMock, uniqueDomain } from './helpers';

// Parity: "Settings" (frontend/views/settings.py -> /settings, new in Phase D).

test('Settings shows backend/model/vector-store configuration', async ({ page }) => {
	const email = emailOnDomain(uniqueDomain('settings'), 'admin');
	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, { fullName: 'Settings Admin', roleTitle: 'CEO', companyName: 'Settings Co' });

	await page.goto('/settings');

	await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
	await expect(page.getByText('Connection')).toBeVisible();
	await expect(page.getByText('Indexed meetings')).toBeVisible();
	await expect(page.getByText('Language model')).toBeVisible();
	await expect(page.getByText('qwen3', { exact: true })).toBeVisible();
	await expect(page.getByText('nomic-embed-text', { exact: true })).toBeVisible();
	await expect(page.getByText('ChromaDB · persistent')).toBeVisible();
	await expect(page.getByText('How SynkAI works')).toBeVisible();
});
