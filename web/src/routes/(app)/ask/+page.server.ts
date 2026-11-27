import { ApiError, listDocuments } from '#lib/server/api.js';
import { getSessionToken } from '#lib/server/session.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, url }) => {
	const token = getSessionToken(cookies) as string; // guaranteed by (app)/+layout.server.ts

	let documents: Awaited<ReturnType<typeof listDocuments>>['meetings'] = [];
	let documentsError: string | null = null;
	try {
		documents = (await listDocuments(token)).meetings;
	} catch (error) {
		documentsError = error instanceof ApiError ? error.message : 'Could not load documents.';
	}

	return { documents, documentsError, initialDocumentId: url.searchParams.get('document') };
};
