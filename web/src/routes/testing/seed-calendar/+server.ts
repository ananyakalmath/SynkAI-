import { error, json } from '@sveltejs/kit';
import { PLAYWRIGHT_TEST_MODE } from '$app/env/private';
import { ApiError, seedGoogleCalendarConnection } from '#lib/server/api.js';
import { getSessionToken } from '#lib/server/session.js';
import type { RequestHandler } from './$types';

// Lets a Playwright test put the current session into a "Google Calendar connected"
// state without a real OAuth round trip (see backend/routes/testing.py's
// /testing/seed-calendar-connection) — the raw bearer token never reaches the browser
// (httpOnly cookie only), so this has to be a server route the test can POST to, not
// something a test could call directly against the backend. 404s unless
// PLAYWRIGHT_TEST_MODE=true, which the E2E harness is the only thing that ever sets.
export const POST: RequestHandler = async ({ cookies }) => {
	if (!PLAYWRIGHT_TEST_MODE) error(404);

	const token = getSessionToken(cookies);
	if (!token) error(401, 'Not signed in.');

	try {
		const result = await seedGoogleCalendarConnection(token);
		return json(result);
	} catch (err) {
		const message = err instanceof ApiError ? err.message : 'Could not seed the connection.';
		error(err instanceof ApiError ? err.status : 502, message);
	}
};
