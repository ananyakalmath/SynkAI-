import { expect, test } from '@playwright/test';
import { completeOnboarding, loginViaGoogleMock, uniqueCompanyEmail } from './helpers';

test('mocked Google sign-in -> onboarding -> dashboard', async ({ page }) => {
	const email = uniqueCompanyEmail('smoke', 'admin');

	await loginViaGoogleMock(page, email);
	await expect(page).toHaveURL(/\/onboarding/);

	await completeOnboarding(page, { fullName: 'Smoke Admin', roleTitle: 'QA', companyName: 'Smoke Co' });

	await expect(page).toHaveURL(/\/dashboard/);
	await expect(page.getByRole('heading', { name: /Smoke/ })).toBeVisible();
});
