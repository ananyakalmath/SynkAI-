import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { BACKEND_URL } from './constants';

let counter = 0;

/**
 * Waits for hydration to settle. SvelteKit briefly replaces the server-rendered DOM
 * shortly after a page becomes visible — filling a form immediately can land on a
 * field that then resets when hydration swaps it out.
 */
export async function waitForHydration(page: Page): Promise<void> {
	await page.waitForLoadState('networkidle');
}

// email-validator (used by Pydantic's EmailStr on the backend) hard-rejects the
// RFC 2606 reserved TLDs (.test, .example, .invalid, .localhost) regardless of
// deliverability checking — so every generated address below uses a plain, made-up
// ".com" domain instead, which is accepted (no DNS/deliverability check is performed
// through the actual Pydantic validation path, confirmed against the real endpoint).

/** A fresh, collision-free email for a test run — `${label}` ends up in the local part. */
export function uniqueEmail(label: string): string {
	counter += 1;
	return `${label}-${Date.now()}-${counter}@synkai-e2e.com`;
}

/** A fresh, collision-free made-up domain. */
export function uniqueDomain(label: string): string {
	counter += 1;
	return `${label}-${Date.now()}-${counter}.com`;
}

/** An email on `domain` — two emails on the same domain join one workspace. */
export function emailOnDomain(domain: string, person: string): string {
	return `${person}@${domain}`;
}

/** A fresh, collision-free company-owned domain — two emails on it join one workspace. */
export function uniqueCompanyEmail(label: string, person: string): string {
	return emailOnDomain(uniqueDomain(label), person);
}

/**
 * Signs in via the real emailed-code flow (/login), fetching the code straight from
 * the backend's test-mode email capture (backend/routes/testing.py) instead of an
 * inbox. This is the *real* UI path — only "Sign in with Google" itself needs a mock
 * (see loginViaGoogleMock) since that's the one external IdP step.
 */
export async function loginViaEmailCode(
	page: Page,
	request: APIRequestContext,
	email: string
): Promise<void> {
	await page.goto('/login');
	await waitForHydration(page);
	await page.getByPlaceholder('you@company.com').fill(email);
	await page.getByRole('button', { name: 'Send sign-in code' }).click();

	await expect(page.getByText('We sent a 6-digit code')).toBeVisible();

	let captured: { text_body: string } | null = null;
	await expect
		.poll(
			async () => {
				const res = await request.get(`${BACKEND_URL}/testing/last-email`, { params: { to: email } });
				if (!res.ok()) return null;
				captured = await res.json();
				return captured;
			},
			{ timeout: 10_000 }
		)
		.not.toBeNull();
	const code = /\b(\d{6})\b/.exec(captured!.text_body)?.[1];
	if (!code) throw new Error('Could not find a 6-digit code in the captured email.');

	await page.getByLabel('Code').fill(code);
	await page.getByRole('button', { name: 'Verify and sign in' }).click();
}

/**
 * Stands in for "Sign in with Google" — see web/src/routes/login/test/+server.ts and
 * backend/routes/testing.py's /testing/login. Real Google OAuth cannot be driven in a
 * test, so this substitutes only for that one step.
 */
export async function loginViaGoogleMock(page: Page, email: string): Promise<void> {
	await page.goto(`/login/test?email=${encodeURIComponent(email)}`);
	await waitForHydration(page);
}

export async function completeOnboarding(
	page: Page,
	options: { fullName: string; roleTitle: string; companyName?: string }
): Promise<void> {
	await expect(page.getByRole('heading', { name: 'Set up your account' })).toBeVisible();
	await waitForHydration(page);
	await expect(page.getByLabel('Role / title')).toBeEditable();

	await page.getByLabel('Full name').fill(options.fullName);
	await page.getByLabel('Role / title').fill(options.roleTitle);
	if (options.companyName) {
		await page.getByLabel('Company name').fill(options.companyName);
	}
	await expect(page.getByLabel('Full name')).toHaveValue(options.fullName);

	await page.getByRole('button', { name: 'Continue' }).click();
}

/** Fetches the most recently captured email to `to` directly from the test backend. */
export async function lastEmailTo(
	request: APIRequestContext,
	to: string
): Promise<{ to: string; subject: string; text_body: string; html_body: string | null }> {
	const response = await request.get(`${BACKEND_URL}/testing/last-email`, { params: { to } });
	expect(response.ok(), `No email captured for ${to}`).toBeTruthy();
	return response.json();
}
