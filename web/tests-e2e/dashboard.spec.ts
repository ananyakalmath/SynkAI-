import { expect, test } from '@playwright/test';
import { completeOnboarding, emailOnDomain, loginViaGoogleMock, uniqueDomain } from './helpers';

// Parity: "Dashboard — greeting, search, hero, feature cards, recent meetings, quick
// stats" (frontend/views/home.py -> /dashboard). Search moved to the Documents page
// (see documents.spec.ts); the rest lives here.

test('dashboard shows a greeting, workspace name, quick actions and quick stats', async ({
	page
}) => {
	const email = emailOnDomain(uniqueDomain('dashboard'), 'admin');

	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, {
		fullName: 'Dashboard Admin',
		roleTitle: 'CEO',
		companyName: 'Dashboard Co'
	});

	await expect(page).toHaveURL(/\/dashboard/);
	await expect(page.getByText('Dashboard Co').first()).toBeVisible();
	await expect(page.getByRole('heading', { name: /Dashboard/ })).toBeVisible();

	await expect(page.locator('a.action-button', { hasText: 'Schedule a meeting' })).toBeVisible();
	await expect(page.locator('a.action-button', { hasText: 'Ask Synk' })).toBeVisible();
	await expect(page.locator('a.action-button', { hasText: 'Upload a document' })).toBeVisible();

	await expect(page.getByText('Quick stats')).toBeVisible();
	await expect(page.getByText('Total meetings')).toBeVisible();
	await expect(page.getByText('Action items')).toBeVisible();
	await expect(page.getByText('Decisions')).toBeVisible();
	await expect(page.getByText('Deadlines')).toBeVisible();
	// A brand-new workspace has indexed nothing yet.
	await expect(page.getByText('Run Meeting Analysis on a transcript')).toBeVisible();
});
