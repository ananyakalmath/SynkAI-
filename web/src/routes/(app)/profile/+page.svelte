<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import GlassPanel from '#lib/components/app/GlassPanel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// (app)/+layout.server.ts already guarantees an onboarded, active user.
	const user = $derived(form?.updatedUser ?? data.user);

	const initials = $derived(
		(user.full_name ?? user.email)
			.split(' ')
			.slice(0, 2)
			.map((p) => p[0])
			.join('')
			.toUpperCase()
	);

	// data.members reloads from the server on every navigation, so a rename only needs
	// to patch the one field it changed until then.
	const workspace = $derived(
		form?.workspace
			? { ...data.members?.workspace, ...form.workspace }
			: data.members?.workspace
	);

	let savingProfile = $state(false);
	let invitingMember = $state(false);
	let renamingWorkspace = $state(false);
</script>

<svelte:head>
	<title>Profile — SynkAI</title>
</svelte:head>

<header class="page-head">
	<p class="label label-signal">Account</p>
	<h1>Profile</h1>
</header>

<div class="layout">
	<div class="column">
		<GlassPanel>
			<div class="identity-row">
				<span class="avatar">{initials}</span>
				<div>
					<p class="identity-name">{user.full_name ?? user.email}</p>
					<p class="identity-sub">{user.role_title ?? ''}</p>
				</div>
			</div>

			<h2>Personal information</h2>
			<form
				method="POST"
				action="?/updateProfile"
				use:enhance={() => {
					savingProfile = true;
					return async ({ update }) => {
						await update();
						savingProfile = false;
					};
				}}
			>
				<label class="field-label" for="full_name">Full name</label>
				<input id="full_name" name="full_name" class="text-field" value={user.full_name ?? ''} />

				<label class="field-label" for="email">Work email (verified)</label>
				<input id="email" class="text-field" value={user.email} disabled />

				<label class="field-label" for="role_title">Role / title</label>
				<input id="role_title" name="role_title" class="text-field" value={user.role_title ?? ''} />

				{#if form?.error}
					<p class="notice error">{form.error}</p>
				{/if}

				<button type="submit" class="primary-button" disabled={savingProfile}>
					{savingProfile ? 'Saving…' : 'Save changes'}
				</button>
			</form>
		</GlassPanel>

		<GlassPanel>
			<h2>Google account</h2>
			{#if user.google_connected}
				<p class="notice success">Connected via Google Sign-In.</p>
			{:else}
				<p class="muted">Not connected. You're signed in with an emailed code.</p>
			{/if}
			<p class="muted small">
				Google Calendar connection (for syncing meetings to a real Calendar event with a Meet link)
				is managed from the <a href={resolve('/(app)/calendar')}>Calendar</a> page.
			</p>
		</GlassPanel>

		<GlassPanel>
			<h2>Account</h2>
			<div class="button-stack">
				<form method="POST" action="/logout">
					<button type="submit" class="ghost-button full">Sign out</button>
				</form>
				<form method="POST" action="?/signOutEverywhere">
					<button type="submit" class="ghost-button full">Sign out of all devices</button>
				</form>
			</div>
		</GlassPanel>
	</div>

	<div class="column">
		<GlassPanel>
			<h2>Workspace</h2>
			{#if data.membersError}
				<p class="notice error">{data.membersError}</p>
			{:else if data.members && workspace}
				{#if data.isAdmin}
					<label class="field-label" for="company_name"
						>Workspace name <span class="role-tag">Admin</span></label
					>
					<form
						method="POST"
						action="?/renameWorkspace"
						use:enhance={() => {
							renamingWorkspace = true;
							return async ({ update }) => {
								await update();
								renamingWorkspace = false;
							};
						}}
					>
						<div class="input-row">
							<input
								id="company_name"
								name="company_name"
								class="text-field grow"
								value={workspace.company_name}
								required
							/>
							<button type="submit" class="small-button" disabled={renamingWorkspace}>
								{renamingWorkspace ? 'Saving…' : 'Rename'}
							</button>
						</div>
					</form>
					{#if form?.error}
						<p class="notice error">{form.error}</p>
					{/if}
				{:else}
					<p class="workspace-name">
						{workspace.company_name}
						<span class="role-tag">Member</span>
					</p>
				{/if}

				<p class="section-label">Members</p>
				<ul class="member-list">
					{#each data.members.members as member (member.user_id)}
						<li>
							<span>{member.full_name ?? member.email}</span>
							<span class="member-meta">{member.title ?? member.role}</span>
						</li>
					{/each}
				</ul>

				{#if data.isAdmin && data.members.pending.length > 0}
					<p class="section-label">Pending join requests</p>
					<ul class="pending-list">
						{#each data.members.pending as member (member.user_id)}
							<li>
								<span>{member.full_name ?? member.email} ({member.email})</span>
								<div class="pending-actions">
									<form method="POST" action="?/approveRequest" use:enhance>
										<input type="hidden" name="user_id" value={member.user_id} />
										<button type="submit" class="small-button">Approve</button>
									</form>
									<form method="POST" action="?/rejectRequest" use:enhance>
										<input type="hidden" name="user_id" value={member.user_id} />
										<button type="submit" class="small-button ghost">Reject</button>
									</form>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		</GlassPanel>

		{#if data.isAdmin}
			<GlassPanel>
				<h2>Invite someone</h2>
				<p class="muted small">
					The only way to add someone whose email isn't on this workspace's own domain — including
					anyone on Gmail, Outlook, or another personal provider.
				</p>

				<form
					method="POST"
					action="?/inviteMember"
					use:enhance={() => {
						invitingMember = true;
						return async ({ update }) => {
							await update();
							invitingMember = false;
						};
					}}
				>
					<div class="input-row">
						<input
							name="email"
							type="email"
							placeholder="person@example.com"
							class="text-field grow"
							required
						/>
						<button type="submit" class="primary-button" disabled={invitingMember}>
							{invitingMember ? 'Sending…' : 'Send invite'}
						</button>
					</div>
				</form>

				{#if form?.error}
					<p class="notice error">{form.error}</p>
				{/if}
				{#if form?.invite}
					{#if form.invite.email_sent}
						<p class="notice success">Invite emailed to {form.invite.invited_email}.</p>
					{:else}
						<p class="notice warning">
							Couldn't email the invite ({form.invite.email_error}). Share this link instead:
							<br /><span class="mono">{form.invite.invite_url}</span>
						</p>
					{/if}
				{/if}

				{#if data.invites.length > 0}
					<p class="section-label">Outstanding invites</p>
					<ul class="invite-list">
						{#each data.invites as invite (invite.code)}
							<li>{invite.invited_email} — expires {invite.expires_at.slice(0, 10)}</li>
						{/each}
					</ul>
				{/if}
			</GlassPanel>
		{/if}
	</div>
</div>

<style>
	.page-head {
		margin-bottom: 1.5rem;
	}

	.page-head h1 {
		font-size: clamp(1.6rem, 2.8vw, 2.1rem);
		margin-top: 0.4rem;
	}

	.layout {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.25rem;
		align-items: start;
	}

	@media (max-width: 960px) {
		.layout {
			grid-template-columns: 1fr;
		}
	}

	.column {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.identity-row {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		margin-bottom: 1.3rem;
	}

	.avatar {
		width: 48px;
		height: 48px;
		border-radius: 50%;
		background: var(--color-graphite);
		color: var(--color-brass);
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 600;
		flex-shrink: 0;
	}

	.identity-name {
		font-size: 1rem;
		color: var(--color-ivory);
	}

	.identity-sub {
		font-size: 0.82rem;
		color: var(--color-ivory-faint);
	}

	h2 {
		font-size: 1.02rem;
		font-weight: 500;
		margin-bottom: 0.9rem;
	}

	.field-label {
		display: block;
		font-size: 0.75rem;
		letter-spacing: 0.02em;
		color: var(--color-ivory-dim);
		margin-bottom: 0.35rem;
		margin-top: 0.8rem;
	}

	.text-field {
		width: 100%;
		background: var(--color-obsidian);
		border: 1px solid var(--color-graphite-2);
		border-radius: 8px;
		padding: 0.6rem 0.75rem;
		color: var(--color-ivory);
		font-size: 0.88rem;
	}

	.text-field.grow {
		flex: 1;
		width: auto;
	}

	.text-field:disabled {
		opacity: 0.55;
	}

	.text-field:focus {
		border-color: var(--color-brass);
		outline: none;
	}

	.primary-button {
		padding: 0.6rem 1.1rem;
		border-radius: 10px;
		border: none;
		background: var(--color-brass);
		color: var(--color-obsidian);
		font-weight: 600;
		font-size: 0.85rem;
		margin-top: 1rem;
	}

	.primary-button:hover:not(:disabled) {
		background: var(--color-brass-bright);
	}

	.primary-button:disabled {
		opacity: 0.6;
	}

	.ghost-button {
		padding: 0.6rem 1rem;
		border-radius: 8px;
		border: 1px solid var(--color-graphite-2);
		background: transparent;
		color: var(--color-ivory-dim);
		font-size: 0.85rem;
	}

	.ghost-button.full {
		width: 100%;
	}

	.ghost-button:hover {
		border-color: var(--color-ivory-faint);
		color: var(--color-ivory);
	}

	.button-stack {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}

	.notice {
		border-radius: 8px;
		padding: 0.6rem 0.9rem;
		font-size: 0.85rem;
		margin-top: 0.8rem;
	}

	.notice.success {
		color: var(--color-good);
		background: color-mix(in srgb, var(--color-good) 12%, transparent);
		border: 1px solid color-mix(in srgb, var(--color-good) 30%, transparent);
	}

	.notice.error {
		color: var(--color-risk);
		background: color-mix(in srgb, var(--color-risk) 12%, transparent);
		border: 1px solid color-mix(in srgb, var(--color-risk) 30%, transparent);
	}

	.notice.warning {
		color: var(--color-brass);
		background: color-mix(in srgb, var(--color-brass) 12%, transparent);
		border: 1px solid color-mix(in srgb, var(--color-brass) 30%, transparent);
	}

	.muted {
		color: var(--color-ivory-dim);
		font-size: 0.88rem;
	}

	.muted.small {
		font-size: 0.8rem;
		color: var(--color-ivory-faint);
		line-height: 1.5;
	}

	.muted a {
		color: var(--color-brass);
	}

	.workspace-name {
		font-size: 0.95rem;
		color: var(--color-ivory);
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin-bottom: 0.8rem;
	}

	.role-tag {
		font-size: 0.68rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-ivory-faint);
		border: 1px solid var(--color-graphite-2);
		border-radius: 999px;
		padding: 0.15rem 0.55rem;
	}

	.section-label {
		font-size: 0.72rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-ivory-faint);
		margin: 1rem 0 0.5rem;
	}

	.member-list,
	.invite-list {
		list-style: none;
		margin: 0;
		padding: 0;
		font-size: 0.88rem;
		color: var(--color-ivory);
	}

	.member-list li {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.4rem 0;
		border-bottom: 1px solid var(--color-graphite-2);
	}

	.member-meta {
		color: var(--color-ivory-faint);
		font-size: 0.8rem;
	}

	.pending-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}

	.pending-list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
		font-size: 0.86rem;
		color: var(--color-ivory);
	}

	.pending-actions {
		display: flex;
		gap: 0.4rem;
	}

	.small-button {
		padding: 0.35rem 0.7rem;
		border-radius: 6px;
		border: 1px solid var(--color-graphite-2);
		background: var(--color-brass);
		color: var(--color-obsidian);
		font-size: 0.78rem;
		font-weight: 600;
	}

	.small-button.ghost {
		background: transparent;
		color: var(--color-ivory-dim);
	}

	.input-row {
		display: flex;
		gap: 0.6rem;
		align-items: flex-start;
	}

	.invite-list li {
		font-size: 0.82rem;
		color: var(--color-ivory-dim);
		padding: 0.3rem 0;
	}

	.mono {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		word-break: break-all;
	}
</style>
