import { expect, test } from '@playwright/test';
import { completeOnboarding, emailOnDomain, loginViaGoogleMock, uniqueDomain } from './helpers';

// Parity: "Onboarding" + "Pending-approval screen" (frontend/views/onboarding.py,
// frontend/views/pending_approval.py -> both now /onboarding).

test('a brand-new company domain: onboarding makes the first user an active admin', async ({
	page
}) => {
	const email = emailOnDomain(uniqueDomain('onboard-fresh'), 'admin');

	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, { fullName: 'Fresh Admin', roleTitle: 'CEO', companyName: 'Fresh Co' });

	await expect(page).toHaveURL(/\/dashboard/);
});

test('a second user on the same company domain lands on the pending-approval screen', async ({
	page,
	browser
}) => {
	const domain = uniqueDomain('onboard-pending');
	const adminEmail = emailOnDomain(domain, 'admin');
	const memberEmail = emailOnDomain(domain, 'member');

	await loginViaGoogleMock(page, adminEmail);
	await completeOnboarding(page, { fullName: 'Domain Admin', roleTitle: 'CEO', companyName: 'Domain Co' });
	await expect(page).toHaveURL(/\/dashboard/);

	// A separate browser context — the member's session must not clash with the admin's.
	const memberContext = await browser.newContext();
	const memberPage = await memberContext.newPage();
	await loginViaGoogleMock(memberPage, memberEmail);
	await completeOnboarding(memberPage, {
		fullName: 'Domain Member',
		roleTitle: 'Engineer',
		companyName: 'Ignored Co'
	});

	await expect(memberPage.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();
	await expect(memberPage.getByText('Domain Co', { exact: false })).toBeVisible();

	await memberPage.getByRole('button', { name: 'Check again' }).click();
	await expect(memberPage.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();

	await memberContext.close();
});
