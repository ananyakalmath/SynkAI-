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

// Parity: "Calendar — month grid + schedule form + day detail"
// (frontend/views/calendar.py -> /calendar + /meetings/[id]), and "Google Calendar
// connect/disconnect" (part of frontend/views/profile.py -> moved to /calendar).

test('schedule a meeting, see it on the calendar, and its invite email is captured', async ({
	page
}) => {
	const email = emailOnDomain(uniqueDomain('calendar'), 'admin');
	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, { fullName: 'Cal Admin', roleTitle: 'CEO', companyName: 'Cal Co' });

	const participant = uniqueCompanyEmail('calendar-invitee', 'guest');

	await page.goto('/calendar');
	await waitForHydration(page);
	await expect(page.getByText('Not connected — invites are emailed')).toBeVisible();

	await page.getByRole('button', { name: 'Schedule a meeting' }).click();
	await page.getByLabel('Title').fill('Sprint Review');
	await page.getByLabel('Date').fill(new Date().toISOString().slice(0, 10));
	await page.getByLabel('Start', { exact: true }).fill('09:00');
	await page.getByLabel('End', { exact: true }).fill('09:30');
	await page.getByLabel(/Participants/).fill(`Guest, ${participant}`);
	await page.getByRole('button', { name: 'Schedule meeting' }).click();

	await expect(page.getByRole('heading', { name: 'Meeting scheduled' })).toBeVisible();
	await expect(page.getByText('Invites emailed to every participant.')).toBeVisible();

	const captured = await lastEmailTo(page.request, participant);
	expect(captured.subject).toContain('Sprint Review');

	await page.goto('/calendar');
	await page.locator('.day-cell', { hasText: 'Sprint Review' }).click();
	await page.getByRole('link', { name: /Sprint Review/ }).click();
	await expect(page).toHaveURL(/\/meetings\//);
	await expect(page.getByRole('heading', { name: 'Sprint Review' })).toBeVisible();
	await expect(page.getByText(participant)).toBeVisible();

	await page.getByRole('button', { name: 'Edit' }).click();
	await page.getByLabel('Title').fill('Sprint Review (rescheduled)');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('Meeting updated and participants notified.')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Sprint Review (rescheduled)' })).toBeVisible();

	await page.getByRole('button', { name: 'Cancel meeting' }).click();
	await expect(page.getByText('Cancelled')).toBeVisible();
});

test('Google Calendar connect/disconnect state toggles on the Calendar page', async ({ page }) => {
	const email = emailOnDomain(uniqueDomain('calendar-gcal'), 'admin');
	await loginViaGoogleMock(page, email);
	await completeOnboarding(page, { fullName: 'GCal Admin', roleTitle: 'CEO', companyName: 'GCal Co' });

	await page.goto('/calendar');
	await waitForHydration(page);
	await expect(page.getByText('Not connected — invites are emailed')).toBeVisible();

	// Stands in for completing the real Google OAuth consent screen — see
	// web/src/routes/testing/seed-calendar/+server.ts.
	const seeded = await page.request.post('/testing/seed-calendar');
	expect(seeded.ok()).toBeTruthy();

	await page.goto('/calendar');
	await expect(page.getByText('Connected — your scheduled meetings sync')).toBeVisible();

	await page.getByRole('button', { name: 'Disconnect' }).click();
	await expect(page.getByText('Not connected — invites are emailed')).toBeVisible();
});
