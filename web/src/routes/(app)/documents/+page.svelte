<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import GlassPanel from '#lib/components/app/GlassPanel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const MEDIA_EXTENSIONS = new Set([
		'mp4',
		'mov',
		'mkv',
		'webm',
		'avi',
		'm4v',
		'mp3',
		'wav',
		'm4a',
		'aac',
		'flac',
		'ogg'
	]);

	let selectedFile = $state<File | null>(null);
	let submitting = $state(false);
	let query = $state('');
	let statusFilter = $state<'all' | 'analysed' | 'summarised' | 'indexed'>('all');

	function isMedia(file: File): boolean {
		const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
		return MEDIA_EXTENSIONS.has(ext);
	}

	const progressLabel = $derived(
		selectedFile && isMedia(selectedFile)
			? 'Transcribing audio/video locally with Whisper, then indexing and summarising — this can take several minutes…'
			: 'Parsing, indexing, and summarising — usually a few seconds to a minute…'
	);

	function statusOf(doc: {
		has_summary: boolean;
		has_analysis: boolean;
	}): 'analysed' | 'summarised' | 'indexed' {
		if (doc.has_analysis) return 'analysed';
		if (doc.has_summary) return 'summarised';
		return 'indexed';
	}

	const filtered = $derived(
		data.documents.filter((doc) => {
			if (statusFilter !== 'all' && statusOf(doc) !== statusFilter) return false;
			if (query.trim() && !doc.filename.toLowerCase().includes(query.trim().toLowerCase()))
				return false;
			return true;
		})
	);
</script>

<svelte:head>
	<title>Documents — SynkAI</title>
</svelte:head>

<header class="page-head">
	<p class="label label-signal">Workspace</p>
	<h1>Documents</h1>
	<p class="subhead">
		Bring in a transcript, or a recorded video/audio meeting — SynkAI indexes it for Ask Synk and
		analysis, then writes an executive summary.
	</p>
</header>

<GlassPanel>
	<h2>Upload a meeting</h2>

	{#if form?.uploaded}
		<p class="notice success">
			"{form.uploaded.filename}" processed. Executive summary ready.
		</p>
		<div class="result-actions">
			<a
				href={resolve('/(app)/documents/[id]', { id: form.uploaded.documentId })}
				class="primary-button"
			>
				Open document →
			</a>
		</div>
	{:else}
		<form
			method="POST"
			action="?/upload"
			enctype="multipart/form-data"
			use:enhance={() => {
				submitting = true;
				return async ({ update }) => {
					await update();
					submitting = false;
				};
			}}
		>
			<input
				type="file"
				name="file"
				required
				accept=".txt,.pdf,.docx,.mp4,.mov,.mkv,.webm,.avi,.m4v,.mp3,.wav,.m4a,.aac,.flac,.ogg"
				onchange={(event) => {
					const target = event.currentTarget;
					selectedFile = target.files?.[0] ?? null;
				}}
			/>
			<p class="hint">
				Documents — TXT, PDF, DOCX (up to 10&nbsp;MB) · Recordings — MP4, MOV, MKV, WEBM, AVI, MP3,
				WAV, M4A (up to 500&nbsp;MB, transcribed locally with Whisper)
			</p>

			{#if form?.error}
				<p class="notice error">{form.error}</p>
			{/if}

			<button type="submit" class="primary-button" disabled={submitting || !selectedFile}>
				{submitting ? 'Processing…' : 'Process meeting'}
			</button>

			{#if submitting}
				<p class="progress-note" role="status">
					<span class="spinner" aria-hidden="true"></span>
					{progressLabel}
				</p>
			{/if}
		</form>
	{/if}
</GlassPanel>

<div class="history-head">
	<h2>History</h2>
	<div class="filters">
		<input class="text-field" type="search" placeholder="Search documents…" bind:value={query} />
		<select class="text-field" bind:value={statusFilter}>
			<option value="all">All</option>
			<option value="analysed">Analysed</option>
			<option value="summarised">Summarised</option>
			<option value="indexed">Indexed</option>
		</select>
	</div>
</div>

{#if data.documentsError}
	<p class="notice error">{data.documentsError}</p>
{:else if data.documents.length === 0}
	<p class="empty-state">No documents indexed yet. Upload one above to get started.</p>
{:else if filtered.length === 0}
	<p class="empty-state">Nothing matches that search or filter.</p>
{:else}
	<ul class="doc-list">
		{#each filtered as doc (doc.document_id)}
			<li>
				<a href={resolve('/(app)/documents/[id]', { id: doc.document_id })} class="doc-row">
					<div class="doc-row-main">
						<span class="doc-title">{doc.filename}</span>
						<span class="doc-meta">
							{doc.number_of_chunks} chunks{doc.indexed_at
								? ` · indexed ${doc.indexed_at.slice(0, 10)}`
								: ''}
						</span>
					</div>
					<span class="status-badge status-{statusOf(doc)}">{statusOf(doc)}</span>
				</a>
			</li>
		{/each}
	</ul>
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

	h2 {
		font-size: 1.05rem;
		font-weight: 500;
	}

	.notice {
		border-radius: 8px;
		padding: 0.6rem 0.9rem;
		font-size: 0.85rem;
		margin: 0.8rem 0;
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

	input[type='file'] {
		width: 100%;
		color: var(--color-ivory-dim);
		font-size: 0.85rem;
		margin-top: 0.6rem;
	}

	.hint {
		font-size: 0.78rem;
		color: var(--color-ivory-faint);
		margin: 0.6rem 0;
	}

	.primary-button {
		display: inline-block;
		padding: 0.65rem 1.2rem;
		border-radius: 10px;
		border: none;
		background: var(--color-brass);
		color: var(--color-obsidian);
		font-weight: 600;
		font-size: 0.88rem;
		text-decoration: none;
	}

	.primary-button:hover:not(:disabled) {
		background: var(--color-brass-bright);
	}

	.primary-button:disabled {
		opacity: 0.6;
	}

	.result-actions {
		margin-top: 0.8rem;
	}

	.progress-note {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin-top: 0.9rem;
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

	.history-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
		margin: 2rem 0 1rem;
	}

	.filters {
		display: flex;
		gap: 0.6rem;
	}

	.text-field {
		background: var(--color-obsidian-2);
		border: 1px solid var(--color-graphite-2);
		border-radius: 8px;
		padding: 0.5rem 0.7rem;
		color: var(--color-ivory);
		font-size: 0.85rem;
	}

	.empty-state {
		color: var(--color-ivory-faint);
		font-size: 0.9rem;
	}

	.doc-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}

	.doc-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.9rem 1.1rem;
		border: 1px solid var(--color-graphite-2);
		border-radius: 10px;
		text-decoration: none;
		color: var(--color-ivory);
	}

	.doc-row:hover {
		border-color: var(--color-brass);
	}

	.doc-row-main {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		min-width: 0;
	}

	.doc-title {
		font-size: 0.92rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.doc-meta {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		color: var(--color-ivory-faint);
	}

	.status-badge {
		flex-shrink: 0;
		font-size: 0.7rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		padding: 0.25rem 0.6rem;
		border-radius: 999px;
	}

	.status-analysed {
		color: var(--color-signal);
		background: color-mix(in srgb, var(--color-signal) 14%, transparent);
	}

	.status-summarised {
		color: var(--color-brass);
		background: color-mix(in srgb, var(--color-brass) 14%, transparent);
	}

	.status-indexed {
		color: var(--color-ivory-faint);
		background: color-mix(in srgb, var(--color-ivory-faint) 12%, transparent);
	}
</style>
