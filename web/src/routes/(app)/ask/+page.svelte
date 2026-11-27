<script lang="ts">
	import { resolve } from '$app/paths';
	import GlassPanel from '#lib/components/app/GlassPanel.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Source = { filename: string; chunk_number: number };
	type Message =
		| { role: 'user'; content: string }
		| { role: 'assistant'; content: string; sources: Source[] }
		| { role: 'assistant'; error: string };

	const SUGGESTIONS = [
		'What was decided?',
		'Who owns which task?',
		'When are the deadlines?',
		'What are the open risks?'
	];

	// Writable derived: re-syncs when `data` changes (e.g. navigating here with a
	// different ?document= from a document's "Ask Synk about this" link), but the
	// dropdown's onchange can still assign a manual override.
	let selectedDocumentId = $derived(data.initialDocumentId ?? data.documents[0]?.document_id ?? '');
	let messages = $state<Message[]>([]);
	let questionInput = $state('');
	let asking = $state(false);

	const selectedDocument = $derived(
		data.documents.find((d) => d.document_id === selectedDocumentId)
	);

	function resetConversation() {
		messages = [];
	}

	type AskSuccess = { answer: string; sources?: Source[] };
	type AskFailure = { error: string };

	async function submitQuestion(question: string) {
		if (!question.trim() || !selectedDocumentId || asking) return;

		messages.push({ role: 'user', content: question.trim() });
		questionInput = '';
		asking = true;

		try {
			const response = await fetch('/ask/query', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ document_id: selectedDocumentId, question: question.trim() })
			});

			if (response.ok) {
				const payload = (await response.json()) as AskSuccess;
				messages.push({
					role: 'assistant',
					content: payload.answer,
					sources: payload.sources ?? []
				});
			} else {
				const payload = (await response.json()) as AskFailure;
				messages.push({
					role: 'assistant',
					error: payload.error ?? 'Could not answer that question.'
				});
			}
		} catch {
			messages.push({ role: 'assistant', error: 'Could not reach the server.' });
		} finally {
			asking = false;
		}
	}

	function onDocumentChange() {
		resetConversation();
	}
</script>

<svelte:head>
	<title>Ask Synk — SynkAI</title>
</svelte:head>

<header class="page-head">
	<p class="label label-signal">Assistant</p>
	<h1>Ask Synk</h1>
	<p class="subhead">
		Ask anything about a meeting. Answers are grounded in the indexed transcript and always cite the
		passages they came from.
	</p>
</header>

<div class="context-row">
	{#if data.documentsError}
		<p class="notice error">{data.documentsError}</p>
	{:else if data.documents.length === 0}
		<p class="empty-state">No documents indexed yet.</p>
		<a href={resolve('/(app)/documents')} class="primary-button">Upload a document</a>
	{:else}
		<select class="text-field" bind:value={selectedDocumentId} onchange={onDocumentChange}>
			{#each data.documents as doc (doc.document_id)}
				<option value={doc.document_id}>{doc.filename}</option>
			{/each}
		</select>
	{/if}
</div>

{#if selectedDocument}
	<GlassPanel>
		{#if messages.length === 0}
			<p class="label">Try asking</p>
			<div class="suggestion-row">
				{#each SUGGESTIONS as suggestion (suggestion)}
					<button
						type="button"
						class="suggestion-button"
						onclick={() => submitQuestion(suggestion)}
					>
						{suggestion}
					</button>
				{/each}
			</div>
		{/if}

		<div class="message-list">
			{#each messages as message, i (i)}
				{#if message.role === 'user'}
					<div class="message user-message">{message.content}</div>
				{:else if 'error' in message}
					<p class="notice error">{message.error}</p>
				{:else}
					<div class="message assistant-message">
						<p>{message.content}</p>
						{#if message.sources.length > 0}
							<div class="sources">
								<span class="sources-label">Sources</span>
								{#each message.sources as source, j (j)}
									<span class="source-chip">{source.filename} · chunk {source.chunk_number}</span>
								{/each}
							</div>
						{/if}
					</div>
				{/if}
			{/each}

			{#if asking}
				<p class="progress-note" role="status">
					<span class="spinner" aria-hidden="true"></span>
					Searching this meeting and composing an answer…
				</p>
			{/if}
		</div>

		<form
			onsubmit={(event) => {
				event.preventDefault();
				void submitQuestion(questionInput);
			}}
		>
			<div class="input-row">
				<input
					class="text-field grow"
					placeholder="Ask anything about this meeting…"
					bind:value={questionInput}
					disabled={asking}
				/>
				<button type="submit" class="primary-button" disabled={asking || !questionInput.trim()}>
					Ask
				</button>
			</div>
		</form>

		{#if messages.length > 0}
			<button type="button" class="quiet-link" onclick={resetConversation}>
				Clear conversation
			</button>
		{/if}
	</GlassPanel>
{/if}

<style>
	.page-head {
		margin-bottom: 1.5rem;
	}

	.page-head h1 {
		font-size: clamp(1.6rem, 2.8vw, 2.1rem);
		margin-top: 0.4rem;
	}

	.subhead {
		color: var(--color-ivory-dim);
		font-size: 0.92rem;
		margin-top: 0.5rem;
		max-width: 42rem;
	}

	.context-row {
		margin-bottom: 1.25rem;
	}

	.text-field {
		background: var(--color-obsidian-2);
		border: 1px solid var(--color-graphite-2);
		border-radius: 8px;
		padding: 0.55rem 0.75rem;
		color: var(--color-ivory);
		font-size: 0.88rem;
	}

	.text-field.grow {
		flex: 1;
	}

	.empty-state {
		color: var(--color-ivory-faint);
		font-size: 0.9rem;
		margin-bottom: 0.8rem;
	}

	.primary-button {
		display: inline-block;
		padding: 0.6rem 1.1rem;
		border-radius: 10px;
		border: none;
		background: var(--color-brass);
		color: var(--color-obsidian);
		font-weight: 600;
		font-size: 0.85rem;
		text-decoration: none;
	}

	.primary-button:hover:not(:disabled) {
		background: var(--color-brass-bright);
	}

	.primary-button:disabled {
		opacity: 0.6;
	}

	.suggestion-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0.6rem 0 1.2rem;
	}

	.suggestion-button {
		padding: 0.5rem 0.85rem;
		border-radius: 999px;
		border: 1px solid var(--color-graphite-2);
		background: transparent;
		color: var(--color-ivory-dim);
		font-size: 0.82rem;
	}

	.suggestion-button:hover {
		border-color: var(--color-brass);
		color: var(--color-ivory);
	}

	.message-list {
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
		margin-bottom: 1.2rem;
	}

	.message {
		font-size: 0.9rem;
		line-height: 1.6;
		padding: 0.75rem 1rem;
		border-radius: 12px;
	}

	.user-message {
		background: color-mix(in srgb, var(--color-brass) 10%, transparent);
		color: var(--color-ivory);
		align-self: flex-end;
		max-width: 80%;
	}

	.assistant-message {
		background: var(--color-obsidian-2);
		border: 1px solid var(--color-graphite-2);
		color: var(--color-ivory);
	}

	.sources {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin-top: 0.7rem;
	}

	.sources-label {
		font-size: 0.68rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--color-ivory-faint);
		margin-right: 0.2rem;
	}

	.source-chip {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		color: var(--color-signal);
		background: color-mix(in srgb, var(--color-signal) 10%, transparent);
		border: 1px solid color-mix(in srgb, var(--color-signal) 25%, transparent);
		border-radius: 6px;
		padding: 0.15rem 0.5rem;
	}

	.notice {
		border-radius: 8px;
		padding: 0.6rem 0.9rem;
		font-size: 0.85rem;
	}

	.notice.error {
		color: var(--color-risk);
		background: color-mix(in srgb, var(--color-risk) 12%, transparent);
		border: 1px solid color-mix(in srgb, var(--color-risk) 30%, transparent);
	}

	.progress-note {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 0.85rem;
		color: var(--color-ivory-dim);
	}

	.spinner {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		border: 2px solid var(--color-graphite-2);
		border-top-color: var(--color-brass);
		animation: spin 0.8s linear infinite;
		flex-shrink: 0;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.spinner {
			animation-duration: 2s;
		}
	}

	.input-row {
		display: flex;
		gap: 0.6rem;
	}

	.quiet-link {
		margin-top: 0.9rem;
		font-size: 0.8rem;
		color: var(--color-ivory-faint);
		background: none;
		border: none;
		cursor: pointer;
	}

	.quiet-link:hover {
		color: var(--color-ivory);
	}
</style>
