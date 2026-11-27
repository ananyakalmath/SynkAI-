import { error, fail } from '@sveltejs/kit';
import {
	ApiError,
	analyzeDocument,
	getAnalysis,
	getSummary,
	listDocuments,
	summarizeDocument,
	type DocumentRecord
} from '#lib/server/api.js';
import { getSessionToken } from '#lib/server/session.js';
import type { Actions, PageServerLoad } from './$types';

async function findDocument(token: string, documentId: string): Promise<DocumentRecord> {
	const { meetings } = await listDocuments(token);
	const document = meetings.find((m) => m.document_id === documentId);
	if (!document) throw error(404, 'Document not found.');
	return document;
}

export const load: PageServerLoad = async ({ cookies, params }) => {
	const token = getSessionToken(cookies) as string; // guaranteed by (app)/+layout.server.ts
	const document = await findDocument(token, params.id);

	const [summary, analysis] = await Promise.all([
		getSummary(token, params.id).catch((err) => {
			if (err instanceof ApiError && err.status === 404) return null;
			throw err;
		}),
		getAnalysis(token, params.id).catch((err) => {
			if (err instanceof ApiError && err.status === 404) return null;
			throw err;
		})
	]);

	return { document, summary, analysis };
};

export const actions: Actions = {
	runSummary: async ({ cookies, params }) => {
		const token = getSessionToken(cookies) as string;
		const document = await findDocument(token, params.id);

		try {
			const summary = await summarizeDocument(token, {
				filename: document.filename,
				document_id: params.id
			});
			return { summary };
		} catch (err) {
			const message = err instanceof ApiError ? err.message : 'Could not generate a summary.';
			return fail(err instanceof ApiError ? err.status : 502, { error: message });
		}
	},

	runAnalysis: async ({ cookies, params }) => {
		const token = getSessionToken(cookies) as string;

		try {
			const analysis = await analyzeDocument(token, { document_id: params.id });
			return { analysis };
		} catch (err) {
			const message = err instanceof ApiError ? err.message : 'Could not run the analysis.';
			return fail(err instanceof ApiError ? err.status : 502, { error: message });
		}
	}
};
