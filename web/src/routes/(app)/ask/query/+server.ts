import { json } from '@sveltejs/kit';
import { ApiError, askQuestion } from '#lib/server/api.js';
import { getSessionToken } from '#lib/server/session.js';
import type { RequestHandler } from './$types';

// A plain JSON endpoint (not a form action) so the Ask Synk chat UI can fetch() each
// exchange directly without navigation — the conversation lives in page-local state,
// not anything persisted server-side, same as the old Streamlit chat history.
export const POST: RequestHandler = async ({ request, cookies }) => {
	const token = getSessionToken(cookies);
	if (!token) return json({ error: 'Not signed in.' }, { status: 401 });

	const body = (await request.json()) as { document_id?: string; question?: string };
	const documentId = body.document_id?.trim();
	const question = body.question?.trim();

	if (!documentId) return json({ error: 'Select a document first.' }, { status: 400 });
	if (!question) return json({ error: 'Please enter a question.' }, { status: 400 });

	try {
		const result = await askQuestion(token, documentId, question);
		return json(result);
	} catch (error) {
		const message = error instanceof ApiError ? error.message : 'Could not answer that question.';
		return json({ error: message }, { status: error instanceof ApiError ? error.status : 502 });
	}
};
