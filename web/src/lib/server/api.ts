// Server-only client for the SynkAI FastAPI backend. Every function here runs in
// SvelteKit server code (load functions, form actions, +server.ts routes) — never in
// the browser — so the bearer session token only ever exists server-side, bridged to
// the browser as an httpOnly cookie (see session.ts), never localStorage.

import { BACKEND_URL } from '$app/env/private';

export class ApiError extends Error {
	status: number;

	constructor(message: string, status: number) {
		super(message);
		this.name = 'ApiError';
		this.status = status;
	}
}

const DEFAULT_TIMEOUT_MS = 15_000;
// A real SMTP send (login codes, workspace invites) can occasionally run well past a
// plain API call's timeout — the backend itself sends synchronously before responding.
const EMAIL_SEND_TIMEOUT_MS = 30_000;

type DetailPayload = { detail?: unknown };

function hasDetailField(payload: unknown): payload is DetailPayload {
	return typeof payload === 'object' && payload !== null && 'detail' in payload;
}

function stringifyDetailItem(item: unknown): string {
	if (item && typeof item === 'object') {
		if ('msg' in item) return String(item.msg);
		return JSON.stringify(item);
	}
	return String(item);
}

function extractDetail(payload: unknown): string {
	if (!hasDetailField(payload)) {
		return typeof payload === 'string' ? payload : JSON.stringify(payload);
	}

	const detail: unknown = payload.detail;
	if (Array.isArray(detail) && detail.length > 0) {
		return stringifyDetailItem((detail as unknown[])[0]);
	}
	return stringifyDetailItem(detail);
}

type ApiFetchOptions = {
	method?: string;
	token?: string;
	json?: unknown;
	/** Multipart body (file uploads) — browser/undici sets the boundary Content-Type itself. */
	form?: FormData;
	params?: Record<string, string | number | undefined>;
	timeoutMs?: number;
};

async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
	const { method = 'GET', token, json, form, params, timeoutMs = DEFAULT_TIMEOUT_MS } = options;

	const url = new URL(path, BACKEND_URL);
	if (params) {
		for (const [key, value] of Object.entries(params)) {
			if (value !== undefined) url.searchParams.set(key, String(value));
		}
	}

	const headers: Record<string, string> = {};
	if (token) headers['Authorization'] = `Bearer ${token}`;
	if (json !== undefined) headers['Content-Type'] = 'application/json';

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);

	let response: Response;
	try {
		response = await fetch(url, {
			method,
			headers,
			body: form ?? (json !== undefined ? JSON.stringify(json) : undefined),
			signal: controller.signal
		});
	} catch (error) {
		if (error instanceof Error && error.name === 'AbortError') {
			throw new ApiError(`The request to ${path} timed out after ${timeoutMs}ms.`, 504);
		}
		throw new ApiError(`Could not reach the SynkAI backend at ${BACKEND_URL}. Is it running?`, 503);
	} finally {
		clearTimeout(timer);
	}

	const text = await response.text();
	const payload: unknown = text ? JSON.parse(text) : null;

	if (!response.ok) {
		throw new ApiError(extractDetail(payload), response.status);
	}

	return payload as T;
}

// ----------------------------------------------------------------------------
// Types (mirroring backend/models/*.py — only the fields the web app reads)
// ----------------------------------------------------------------------------

export type WorkspaceInfo = {
	id: string;
	company_name: string;
	domain: string | null;
};

export type UserProfile = {
	id: string;
	email: string;
	full_name: string | null;
	onboarded: boolean;
	google_connected: boolean;
	role_title: string | null;
	workspace: WorkspaceInfo | null;
	membership_role: 'admin' | 'member' | null;
	membership_status: 'active' | 'pending' | null;
};

export type AuthResult = {
	session_token: string;
	user: UserProfile;
	invite_code: string | null;
};

export type GoogleLoginUrlResponse = {
	authorization_url: string;
	state: string;
};

export type Participant = { name: string; email: string };

export type MeetingWriteData = {
	title: string;
	objective?: string | null;
	meeting_type: string;
	date: string;
	start_time: string;
	end_time: string;
	timezone: string;
	location?: string | null;
	participants: Participant[];
	document_ids?: string[];
	previous_document_id?: string | null;
	reminder_24h_enabled?: boolean;
	reminder_1h_enabled?: boolean;
};

export type EmailSendResult = { email: string; success: boolean; error: string | null };

export type MeetingWriteResponse = {
	meeting: ScheduledMeeting;
	invite_results: EmailSendResult[];
};

export type ScheduledMeeting = {
	id: string;
	workspace_id: string;
	organiser: { user_id: string; name: string | null; email: string };
	title: string;
	objective: string | null;
	meeting_type: string;
	date: string;
	start_time: string;
	end_time: string;
	timezone: string;
	location: string | null;
	status: 'scheduled' | 'cancelled';
	participants: Participant[];
	document_ids: string[];
	previous_document_id: string | null;
	sequence: number;
	reminder_24h_enabled: boolean;
	reminder_1h_enabled: boolean;
	google_event_id: string | null;
	google_meet_link: string | null;
	calendar_sync_error: string | null;
	created_at: string;
	updated_at: string;
};

// ----------------------------------------------------------------------------
// Auth
// ----------------------------------------------------------------------------

export function googleLoginUrl(inviteCode?: string): Promise<GoogleLoginUrlResponse> {
	return apiFetch('/auth/google/login', { params: { invite_code: inviteCode } });
}

export function googleCallback(code: string, state: string): Promise<AuthResult> {
	return apiFetch('/auth/google/callback', { method: 'POST', json: { code, state } });
}

export function requestEmailCode(email: string): Promise<{ message: string }> {
	return apiFetch('/auth/email/request-code', {
		method: 'POST',
		json: { email },
		timeoutMs: EMAIL_SEND_TIMEOUT_MS
	});
}

export function verifyEmailCode(email: string, code: string): Promise<AuthResult> {
	return apiFetch('/auth/email/verify-code', { method: 'POST', json: { email, code } });
}

export function getMe(token: string): Promise<UserProfile> {
	return apiFetch('/auth/me', { token });
}

export function submitOnboarding(
	token: string,
	data: { full_name: string; role_title: string; company_name?: string; invite_code?: string }
): Promise<UserProfile> {
	return apiFetch('/auth/onboarding', { method: 'POST', token, json: data });
}

export function logout(token: string): Promise<{ message: string }> {
	return apiFetch('/auth/logout', { method: 'POST', token });
}

export function logoutAll(token: string): Promise<{ message: string }> {
	return apiFetch('/auth/logout-all', { method: 'POST', token });
}

// ----------------------------------------------------------------------------
// Scheduled meetings (dashboard, calendar)
// ----------------------------------------------------------------------------

export function listScheduledMeetings(
	token: string,
	year: number,
	month: number
): Promise<{ meetings: ScheduledMeeting[] }> {
	return apiFetch('/scheduled-meetings', { token, params: { year, month } });
}

export function getScheduledMeeting(token: string, meetingId: string): Promise<ScheduledMeeting> {
	return apiFetch(`/scheduled-meetings/${meetingId}`, { token });
}

export function createScheduledMeeting(
	token: string,
	data: MeetingWriteData
): Promise<MeetingWriteResponse> {
	return apiFetch('/scheduled-meetings', { method: 'POST', token, json: data, timeoutMs: 30_000 });
}

export function updateScheduledMeeting(
	token: string,
	meetingId: string,
	data: MeetingWriteData
): Promise<MeetingWriteResponse> {
	return apiFetch(`/scheduled-meetings/${meetingId}`, {
		method: 'PUT',
		token,
		json: data,
		timeoutMs: 30_000
	});
}

export function cancelScheduledMeeting(
	token: string,
	meetingId: string
): Promise<MeetingWriteResponse> {
	return apiFetch(`/scheduled-meetings/${meetingId}/cancel`, {
		method: 'POST',
		token,
		timeoutMs: 30_000
	});
}

// ----------------------------------------------------------------------------
// Google Calendar connect (incremental authorization, separate from sign-in)
// ----------------------------------------------------------------------------

export function googleCalendarConnectUrl(token: string): Promise<GoogleLoginUrlResponse> {
	return apiFetch('/auth/google/calendar/connect', { token });
}

export function googleCalendarCallback(
	code: string,
	state: string
): Promise<{ connected: boolean }> {
	return apiFetch('/auth/google/calendar/connect/callback', {
		method: 'POST',
		json: { code, state }
	});
}

export function googleCalendarStatus(token: string): Promise<{ connected: boolean }> {
	return apiFetch('/auth/google/calendar/status', { token });
}

export function googleCalendarDisconnect(token: string): Promise<{ connected: boolean }> {
	return apiFetch('/auth/google/calendar/disconnect', { method: 'POST', token });
}

// ----------------------------------------------------------------------------
// Documents: upload, index, summarize, analyze, history (Phase C)
// ----------------------------------------------------------------------------

// Video/audio is transcribed locally with Whisper before anything else happens, which
// takes far longer than parsing a document — the same generous timeouts the old
// Streamlit app used for the same calls.
const MEDIA_UPLOAD_TIMEOUT_MS = 30 * 60_000;
const SUMMARY_TIMEOUT_MS = 15 * 60_000;
const ANALYSIS_TIMEOUT_MS = 30 * 60_000;
const CHAT_TIMEOUT_MS = 15 * 60_000;

export type UploadResult = {
	filename: string;
	file_path: string;
	file_size_bytes: number;
	character_count: number;
	sample_text: string;
	message: string;
};

export type IndexResult = {
	document_id: string;
	filename: string;
	number_of_chunks: number;
};

export type SummaryResult = {
	executive_summary: string;
	key_discussion_points: string[];
	meeting_outcome: string;
	model_used: string;
	filename: string | null;
};

export type ActionItem = {
	task: string;
	owner: string;
	status: string | null;
	priority: string | null;
	due_date: string | null;
};

export type Deadline = {
	deadline: string;
	date: string;
	milestone: string;
	responsible_person: string | null;
};

export type Risk = {
	risk: string;
	blocker: string | null;
	dependency: string | null;
	unresolved_issue: string | null;
};

export type AnalysisResult = {
	executive_summary: string;
	meeting_overview: string | null;
	action_items: ActionItem[];
	decisions: string[];
	deadlines: Deadline[];
	risks: Risk[];
	analysis_complete: boolean;
	agent_errors: { agent: string; error: string }[];
};

export type DocumentRecord = {
	document_id: string;
	filename: string;
	number_of_chunks: number;
	indexed_at: string | null;
	has_summary: boolean;
	has_analysis: boolean;
};

/** Saves the raw file and extracts its text — step 1 of the upload pipeline. */
export function uploadDocument(token: string, file: File): Promise<UploadResult> {
	const form = new FormData();
	form.set('file', file);
	return apiFetch('/upload', { method: 'POST', token, form, timeoutMs: MEDIA_UPLOAD_TIMEOUT_MS });
}

/** Chunks + embeds + indexes the file into ChromaDB — step 2, yields the document_id. */
export function indexDocument(token: string, file: File): Promise<IndexResult> {
	const form = new FormData();
	form.set('file', file);
	return apiFetch('/chat/upload', {
		method: 'POST',
		token,
		form,
		timeoutMs: MEDIA_UPLOAD_TIMEOUT_MS
	});
}

/** Step 3 — the executive summary. Passing document_id persists it for later re-fetch. */
export function summarizeDocument(
	token: string,
	data: { filename?: string; transcript_text?: string; document_id?: string }
): Promise<SummaryResult> {
	return apiFetch('/summarize', {
		method: 'POST',
		token,
		json: data,
		timeoutMs: SUMMARY_TIMEOUT_MS
	});
}

export function getSummary(token: string, documentId: string): Promise<SummaryResult> {
	return apiFetch(`/summarize/${documentId}`, { token });
}

export function analyzeDocument(
	token: string,
	data: { document_id?: string; transcript_text?: string }
): Promise<AnalysisResult> {
	return apiFetch('/meeting/analyze', {
		method: 'POST',
		token,
		json: data,
		timeoutMs: ANALYSIS_TIMEOUT_MS
	});
}

export function getAnalysis(token: string, documentId: string): Promise<AnalysisResult> {
	return apiFetch(`/meeting/analyze/${documentId}`, { token });
}

export function listDocuments(
	token: string
): Promise<{ meetings: DocumentRecord[]; total: number }> {
	return apiFetch('/meetings', { token });
}

export type MeetingStats = {
	meetings: number;
	action_items: number;
	decisions: number;
	deadlines: number;
};

export function getMeetingStats(token: string): Promise<MeetingStats> {
	return apiFetch('/meetings/stats', { token });
}

export function askQuestion(
	token: string,
	documentId: string,
	question: string
): Promise<{ answer: string; sources: { filename: string; chunk_number: number }[] }> {
	return apiFetch('/chat/query', {
		method: 'POST',
		token,
		json: { document_id: documentId, question },
		timeoutMs: CHAT_TIMEOUT_MS
	});
}

// ----------------------------------------------------------------------------
// Profile and workspace admin (Phase C)
// ----------------------------------------------------------------------------

export function updateProfile(
	token: string,
	data: { full_name: string; role_title: string }
): Promise<UserProfile> {
	return apiFetch('/auth/profile', { method: 'PUT', token, json: data });
}

export type WorkspaceMember = {
	user_id: string;
	full_name: string | null;
	email: string;
	role: 'admin' | 'member';
	status: 'active' | 'pending';
	title: string | null;
};

export function getWorkspaceMembers(
	token: string
): Promise<{ workspace: WorkspaceInfo; members: WorkspaceMember[]; pending: WorkspaceMember[] }> {
	return apiFetch('/workspace/members', { token });
}

export function renameWorkspace(token: string, companyName: string): Promise<WorkspaceInfo> {
	return apiFetch('/workspace/', { method: 'PUT', token, json: { company_name: companyName } });
}

export type WorkspaceInvite = {
	code: string;
	invited_email: string;
	expires_at: string;
	invite_url: string;
	email_sent: boolean;
	email_error: string | null;
};

export function createWorkspaceInvite(token: string, email: string): Promise<WorkspaceInvite> {
	return apiFetch('/workspace/invites', {
		method: 'POST',
		token,
		json: { email },
		timeoutMs: EMAIL_SEND_TIMEOUT_MS
	});
}

export function listWorkspaceInvites(token: string): Promise<{ invites: WorkspaceInvite[] }> {
	return apiFetch('/workspace/invites', { token });
}

export function approveJoinRequest(token: string, userId: string): Promise<{ message: string }> {
	return apiFetch(`/workspace/requests/${userId}/approve`, { method: 'POST', token });
}

export function rejectJoinRequest(token: string, userId: string): Promise<{ message: string }> {
	return apiFetch(`/workspace/requests/${userId}/reject`, { method: 'POST', token });
}

// ----------------------------------------------------------------------------
// Settings (Phase D) — read-only system info, the equivalent of what the old
// Streamlit app read directly from its own process environment.
// ----------------------------------------------------------------------------

export type SystemInfo = {
	backend_url: string;
	environment: string;
	ollama_model: string;
	ollama_embed_model: string;
	ollama_max_concurrency: number;
	chroma_collection: string;
	max_upload_size_mb: number;
	max_media_upload_size_mb: number;
};

export function getSystemInfo(token: string): Promise<SystemInfo> {
	return apiFetch('/health/info', { token });
}

// ----------------------------------------------------------------------------
// Playwright E2E only (backend/routes/testing.py) — 404s unless the backend is
// running with ENVIRONMENT=test. See web/src/routes/login/test/+server.ts and
// web/src/routes/testing/seed-calendar/+server.ts, the only callers of these.
// ----------------------------------------------------------------------------

export function testLogin(email: string): Promise<AuthResult> {
	return apiFetch('/testing/login', { method: 'POST', json: { email } });
}

export function seedGoogleCalendarConnection(token: string): Promise<{ connected: boolean }> {
	return apiFetch('/testing/seed-calendar-connection', { method: 'POST', token });
}
