import { expect, test } from '@playwright/test';
import { completeOnboarding, loginViaEmailCode, loginViaGoogleMock, uniqueCompanyEmail } from './helpers';

// Parity: "Sign in — Google + emailed code" (frontend/views/login.py -> /login).

test('sign in with Google (mocked) lands a brand-new user on onboarding', async ({ page }) => {
	const email = uniqueCompanyEmail('login-google', 'admin');

	await loginViaGoogleMock(page, email);

	await expect(page).toHaveURL(/\/onboarding/);
	await expect(page.getByRole('heading', { name: 'Set up your account' })).toBeVisible();
});

test('sign in with an emailed code — the real UI flow, no mocking', async ({ page, request }) => {
	const email = uniqueCompanyEmail('login-code', 'admin');

	// First visit: create + onboard the account so this test also covers a returning
	// user's sign-in landing straight on the dashboard, not onboarding again.
	await loginViaEmailCode(page, request, email);
	await completeOnboarding(page, { fullName: 'Code User', roleTitle: 'Founder', companyName: 'Code Co' });
	await expect(page).toHaveURL(/\/dashboard/);

	await page.context().clearCookies();
	await loginViaEmailCode(page, request, email);

	await expect(page).toHaveURL(/\/dashboard/);
	await expect(page.getByRole('heading', { name: /Code/ })).toBeVisible();
});
