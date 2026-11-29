import { error, redirect } from '@sveltejs/kit';
import { PLAYWRIGHT_TEST_MODE } from '$app/env/private';
import { ApiError, testLogin } from '#lib/server/api.js';
import { setSessionCookie } from '#lib/server/session.js';
import { postLoginRedirect } from '#lib/server/auth-redirect.js';
import type { RequestHandler } from './$types';

// Stands in for the real "Sign in with Google" round trip in Playwright tests, which
// cannot drive an actual Google consent screen — see backend/routes/testing.py's
// /testing/login for the equivalent backend-side substitution. 404s unless
// PLAYWRIGHT_TEST_MODE=true, which the E2E harness is the only thing that ever sets.
export const GET: RequestHandler = async ({ url, cookies }) => {
	if (!PLAYWRIGHT_TEST_MODE) error(404);

	const email = url.searchParams.get('email');
	if (!email) error(400, 'Missing ?email=');

	let result;
	try {
		result = await testLogin(email);
	} catch (err) {
		const message = err instanceof ApiError ? err.message : 'Test login failed unexpectedly.';
		error(502, message);
	}

	setSessionCookie(cookies, result.session_token);
	throw redirect(303, postLoginRedirect(result.user, url.searchParams.get('invite')));
};
