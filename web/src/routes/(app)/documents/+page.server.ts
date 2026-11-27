import { fail } from '@sveltejs/kit';
import {
	ApiError,
	indexDocument,
	listDocuments,
	summarizeDocument,
	uploadDocument
} from '#lib/server/api.js';
import { getSessionToken } from '#lib/server/session.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies }) => {
	const token = getSessionToken(cookies) as string; // guaranteed by (app)/+layout.server.ts

	let documents: Awaited<ReturnType<typeof listDocuments>>['meetings'] = [];
	let documentsError: string | null = null;
	try {
		documents = (await listDocuments(token)).meetings;
	} catch (error) {
		documentsError = error instanceof ApiError ? error.message : 'Could not load document history.';
	}

	return { documents, documentsError };
};

export const actions: Actions = {
	upload: async ({ request, cookies }) => {
		const token = getSessionToken(cookies) as string;
		const form = await request.formData();
		const file = form.get('file');

		if (!(file instanceof File) || file.size === 0) {
			return fail(400, { error: 'Please choose a file to upload.' });
		}

		try {
			// Three steps, same as the backend always required: save+parse, then
			// index for RAG/analysis, then write the executive summary — now in one
			// server action instead of three separate Streamlit-side calls.
			await uploadDocument(token, file);
			const indexed = await indexDocument(token, file);
			const summary = await summarizeDocument(token, {
				filename: indexed.filename,
				document_id: indexed.document_id
			});
			return { uploaded: { documentId: indexed.document_id, filename: indexed.filename, summary } };
		} catch (error) {
			const message = error instanceof ApiError ? error.message : 'Could not process this file.';
			return fail(error instanceof ApiError ? error.status : 502, { error: message });
		}
	}
};
