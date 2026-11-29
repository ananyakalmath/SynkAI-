import { expect, test } from '@playwright/test';
import {
	completeOnboarding,
	emailOnDomain,
	lastEmailTo,
	loginViaGoogleMock,
	uniqueCompanyEmail,
	uniqueDomain,
	waitForHydration
} from './helpers';

// Parity: everything in frontend/views/profile.py -> /profile — personal info,
// Google sign-in status, workspace roster, approve/reject, invite-by-email, and
// account sign-out (single device + all devices).

test('edit personal info and see the Google sign-in status reflect a Google-mocked account', async ({
	page
}) => {
	const email = emailOnDomain(uniqueDomain('profile-personal'), 'admin');
	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, { fullName: 'Original Name', roleTitle: 'CEO', companyName: 'Personal Co' });

	await page.goto('/profile');
	await waitForHydration(page);
	await expect(page.getByText('Connected via Google Sign-In.')).toBeVisible();

	await page.getByLabel('Full name').fill('Updated Name');
	await page.getByLabel('Role / title').fill('Founder');
	await expect(page.getByLabel('Full name')).toHaveValue('Updated Name');
	await page.getByRole('button', { name: 'Save changes' }).click();

	await expect(page.locator('.identity-name')).toHaveText('Updated Name');
});

test('workspace roster, approving a pending join request, and inviting someone by email', async ({
	page,
	browser,
	request
}) => {
	const domain = uniqueDomain('profile-admin');
	const adminEmail = emailOnDomain(domain, 'admin');
	const memberEmail = emailOnDomain(domain, 'member');

	await loginViaGoogleMock(page, adminEmail);
	await completeOnboarding(page, { fullName: 'Roster Admin', roleTitle: 'CEO', companyName: 'Roster Co' });

	const memberContext = await browser.newContext();
	const memberPage = await memberContext.newPage();
	await loginViaGoogleMock(memberPage, memberEmail);
	await completeOnboarding(memberPage, {
		fullName: 'Roster Member',
		roleTitle: 'Engineer',
		companyName: 'Ignored Co'
	});
	await expect(memberPage.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();

	await page.goto('/profile');
	await expect(page.getByText('Roster Co')).toBeVisible();
	await expect(page.getByText('Admin', { exact: true })).toBeVisible();
	await expect(page.locator('.identity-name')).toHaveText('Roster Admin');

	await expect(page.getByText('Pending join requests')).toBeVisible();
	await expect(page.getByText('Roster Member')).toBeVisible();
	await page.getByRole('button', { name: 'Approve' }).click();
	await expect(page.getByText('Roster Member')).toBeVisible(); // now in the active member list
	await expect(page.getByText('Pending join requests')).toBeHidden();

	await memberPage.getByRole('button', { name: 'Check again' }).click();
	await expect(memberPage).toHaveURL(/\/dashboard/);
	await memberContext.close();

	const invitee = uniqueCompanyEmail('profile-invitee', 'guest');
	await page.getByPlaceholder('person@example.com').fill(invitee);
	await page.getByRole('button', { name: 'Send invite' }).click();

	await expect(page.getByText(`Invite emailed to ${invitee}.`)).toBeVisible();
	await expect(page.getByText('Outstanding invites')).toBeVisible();
	await expect(page.locator('.invite-list')).toContainText(invitee);

	const capturedInvite = await lastEmailTo(request, invitee);
	expect(capturedInvite.text_body).toContain('Roster Co');
	expect(capturedInvite.text_body).toContain('/login?invite=');
});

test('rejecting a pending join request removes it without adding the member', async ({
	page,
	browser
}) => {
	const domain = uniqueDomain('profile-reject');
	const adminEmail = emailOnDomain(domain, 'admin');
	const memberEmail = emailOnDomain(domain, 'member');

	await loginViaGoogleMock(page, adminEmail);
	await completeOnboarding(page, { fullName: 'Reject Admin', roleTitle: 'CEO', companyName: 'Reject Co' });

	const memberContext = await browser.newContext();
	const memberPage = await memberContext.newPage();
	await loginViaGoogleMock(memberPage, memberEmail);
	await completeOnboarding(memberPage, {
		fullName: 'Unwanted Member',
		roleTitle: 'Engineer',
		companyName: 'Ignored Co'
	});
	await expect(memberPage.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();
	await memberContext.close();

	await page.goto('/profile');
	await expect(page.getByText('Pending join requests')).toBeVisible();
	await expect(page.getByText('Unwanted Member')).toBeVisible();
	await page.getByRole('button', { name: 'Reject' }).click();

	await expect(page.getByText('Pending join requests')).toBeHidden();
	await expect(page.locator('.member-list')).not.toContainText('Unwanted Member');
});

test('sign out, and sign out of every device', async ({ page }) => {
	const email = emailOnDomain(uniqueDomain('profile-signout'), 'admin');
	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, { fullName: 'Signout Admin', roleTitle: 'CEO', companyName: 'Signout Co' });

	// Scoped to the profile page's own "Account" panel — the app shell's sidebar also
	// has its own "Sign out" button (same /logout action, different element).
	await page.goto('/profile');
	await page.locator('.button-stack').getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page).toHaveURL(/\/login/);

	await loginViaGoogleMock(page, email);
	await expect(page).toHaveURL(/\/dashboard/);
	await page.goto('/profile');
	await page.locator('.button-stack').getByRole('button', { name: 'Sign out of all devices' }).click();
	await expect(page).toHaveURL(/\/login/);
});
