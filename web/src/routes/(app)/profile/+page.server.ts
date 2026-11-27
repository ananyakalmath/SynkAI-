import { fail, redirect } from '@sveltejs/kit';
import {
	ApiError,
	approveJoinRequest,
	createWorkspaceInvite,
	getWorkspaceMembers,
	listWorkspaceInvites,
	logoutAll,
	rejectJoinRequest,
	renameWorkspace,
	updateProfile
} from '#lib/server/api.js';
import { asString } from '#lib/server/form.js';
import { clearSessionCookie, getSessionToken } from '#lib/server/session.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, parent }) => {
	const token = getSessionToken(cookies) as string; // guaranteed by (app)/+layout.server.ts
	const { user } = await parent();
	const isAdmin = user.membership_role === 'admin';

	let members: Awaited<ReturnType<typeof getWorkspaceMembers>> | null = null;
	let membersError: string | null = null;
	try {
		members = await getWorkspaceMembers(token);
	} catch (error) {
		membersError =
			error instanceof ApiError ? error.message : 'Could not load the workspace roster.';
	}

	let invites: Awaited<ReturnType<typeof listWorkspaceInvites>>['invites'] = [];
	if (isAdmin) {
		try {
			invites = (await listWorkspaceInvites(token)).invites;
		} catch {
			// Non-critical for rendering the rest of the page.
		}
	}

	return { members, membersError, invites, isAdmin };
};

export const actions: Actions = {
	updateProfile: async ({ request, cookies }) => {
		const token = getSessionToken(cookies) as string;
		const form = await request.formData();
		const fullName = asString(form.get('full_name'));
		const roleTitle = asString(form.get('role_title'));

		if (!fullName || !roleTitle) {
			return fail(400, { error: 'Name and role cannot be empty.' });
		}

		try {
			const user = await updateProfile(token, { full_name: fullName, role_title: roleTitle });
			return { updatedUser: user };
		} catch (error) {
			const message = error instanceof ApiError ? error.message : 'Could not update your profile.';
			return fail(error instanceof ApiError ? error.status : 502, { error: message });
		}
	},

	renameWorkspace: async ({ request, cookies }) => {
		const token = getSessionToken(cookies) as string;
		const form = await request.formData();
		const companyName = asString(form.get('company_name'));

		if (!companyName) return fail(400, { error: 'Workspace name cannot be empty.' });

		try {
			const workspace = await renameWorkspace(token, companyName);
			return { workspace };
		} catch (error) {
			const message = error instanceof ApiError ? error.message : 'Could not rename the workspace.';
			return fail(error instanceof ApiError ? error.status : 502, { error: message });
		}
	},

	inviteMember: async ({ request, cookies }) => {
		const token = getSessionToken(cookies) as string;
		const form = await request.formData();
		const email = asString(form.get('email'));

		if (!email) return fail(400, { error: 'Enter an email address first.' });

		try {
			const invite = await createWorkspaceInvite(token, email);
			return { invite };
		} catch (error) {
			const message = error instanceof ApiError ? error.message : 'Could not send the invite.';
			return fail(error instanceof ApiError ? error.status : 502, { error: message });
		}
	},

	approveRequest: async ({ request, cookies }) => {
		const token = getSessionToken(cookies) as string;
		const form = await request.formData();
		const userId = asString(form.get('user_id'));
		if (!userId) return fail(400, { error: 'Missing user id.' });

		try {
			await approveJoinRequest(token, userId);
			return { approved: userId };
		} catch (error) {
			const message = error instanceof ApiError ? error.message : 'Could not approve this request.';
			return fail(error instanceof ApiError ? error.status : 502, { error: message });
		}
	},

	rejectRequest: async ({ request, cookies }) => {
		const token = getSessionToken(cookies) as string;
		const form = await request.formData();
		const userId = asString(form.get('user_id'));
		if (!userId) return fail(400, { error: 'Missing user id.' });

		try {
			await rejectJoinRequest(token, userId);
			return { rejected: userId };
		} catch (error) {
			const message = error instanceof ApiError ? error.message : 'Could not reject this request.';
			return fail(error instanceof ApiError ? error.status : 502, { error: message });
		}
	},

	signOutEverywhere: async ({ cookies }) => {
		const token = getSessionToken(cookies);
		if (token) {
			try {
				await logoutAll(token);
			} catch {
				// Still clear the local cookie below even if the backend call failed.
			}
		}
		clearSessionCookie(cookies);
		throw redirect(303, '/login');
	}
};
