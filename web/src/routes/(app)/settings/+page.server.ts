import { ApiError, getSystemInfo, listDocuments } from '#lib/server/api.js';
import { getSessionToken } from '#lib/server/session.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies }) => {
	const token = getSessionToken(cookies) as string; // guaranteed by (app)/+layout.server.ts

	let info: Awaited<ReturnType<typeof getSystemInfo>> | null = null;
	let infoError: string | null = null;
	try {
		info = await getSystemInfo(token);
	} catch (error) {
		infoError = error instanceof ApiError ? error.message : 'Could not reach the backend.';
	}

	let indexedMeetings = 0;
	try {
		indexedMeetings = (await listDocuments(token)).total;
	} catch {
		// Non-critical for rendering the rest of the page.
	}

	return { info, infoError, indexedMeetings };
};
