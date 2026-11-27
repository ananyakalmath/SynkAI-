<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import GlassPanel from '#lib/components/app/GlassPanel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const summary = $derived(form?.summary ?? data.summary);
	const analysis = $derived(form?.analysis ?? data.analysis);

	let submittingSummary = $state(false);
	let submittingAnalysis = $state(false);
</script>

<svelte:head>
	<title>{data.document.filename} — SynkAI</title>
</svelte:head>

<header class="page-head">
	<a href={resolve('/(app)/documents')} class="back-link">← Documents</a>
	<h1>{data.document.filename}</h1>
	<p class="meta-line">
		{data.document.number_of_chunks} chunks
		{#if data.document.indexed_at}· indexed {data.document.indexed_at.slice(0, 10)}{/if}
	</p>
	<a href={resolve(`/(app)/ask?document=${data.document.document_id}`)} class="ask-link">
		Ask Synk about this document →
	</a>
</header>

{#if form?.error}
	<p class="notice error">{form.error}</p>
{/if}

<div class="panel-grid">
	<GlassPanel>
		<div class="panel-head">
			<h2>Executive summary</h2>
			<form
				method="POST"
				action="?/runSummary"
				use:enhance={() => {
					submittingSummary = true;
					return async ({ update }) => {
						await update();
						submittingSummary = false;
					};
				}}
			>
				<button type="submit" class="quiet-link" disabled={submittingSummary}>
					{submittingSummary ? 'Working…' : summary ? 'Re-run' : 'Generate'}
				</button>
			</form>
		</div>

		{#if summary}
			<p class="prose">{summary.executive_summary}</p>
			{#if summary.key_discussion_points.length > 0}
				<p class="section-label">Key discussion points</p>
				<ol class="numbered-list">
					{#each summary.key_discussion_points as point (point)}
						<li>{point}</li>
					{/each}
				</ol>
			{/if}
			<p class="section-label">Meeting outcome</p>
			<p class="prose">{summary.meeting_outcome}</p>
			<p class="model-note">Generated locally by {summary.model_used} via Ollama.</p>
		{:else}
			<p class="empty-state">No summary yet. Click "Generate" to write one.</p>
		{/if}
	</GlassPanel>

	<GlassPanel>
		<div class="panel-head">
			<h2>Meeting analysis</h2>
			<form
				method="POST"
				action="?/runAnalysis"
				use:enhance={() => {
					submittingAnalysis = true;
					return async ({ update }) => {
						await update();
						submittingAnalysis = false;
					};
				}}
			>
				<button type="submit" class="quiet-link" disabled={submittingAnalysis}>
					{submittingAnalysis ? 'Working…' : analysis ? 'Re-run' : 'Run analysis'}
				</button>
			</form>
		</div>

		{#if submittingAnalysis}
			<p class="progress-note" role="status">
				<span class="spinner" aria-hidden="true"></span>
				Running the agent workflow — parser, summary, action items, decisions, deadlines and risks, one
				at a time on your local model…
			</p>
		{:else if analysis}
			{#if analysis.agent_errors.length > 0}
				<p class="notice warning">
					Partial analysis —
					{analysis.agent_errors.map((e) => `${e.agent}: ${e.error}`).join('; ')}
				</p>
			{/if}

			{#if analysis.meeting_overview}
				<p class="section-label">Overview</p>
				<p class="prose">{analysis.meeting_overview}</p>
			{/if}

			<p class="section-label">Action items</p>
			{#if analysis.action_items.length === 0}
				<p class="empty-state">No action items were identified.</p>
			{:else}
				<ul class="detail-list">
					{#each analysis.action_items as item, i (i)}
						<li>
							<strong>{item.task}</strong>
							<span class="detail-meta">
								Owner: {item.owner}
								{#if item.due_date}· Due: {item.due_date}{/if}
								{#if item.priority}· Priority: {item.priority}{/if}
								{#if item.status}· Status: {item.status}{/if}
							</span>
						</li>
					{/each}
				</ul>
			{/if}

			<p class="section-label">Decisions</p>
			{#if analysis.decisions.length === 0}
				<p class="empty-state">No decisions were recorded.</p>
			{:else}
				<ol class="numbered-list">
					{#each analysis.decisions as decision (decision)}
						<li>{decision}</li>
					{/each}
				</ol>
			{/if}

			<p class="section-label">Deadlines</p>
			{#if analysis.deadlines.length === 0}
				<p class="empty-state">No deadlines or milestones were mentioned.</p>
			{:else}
				<ul class="detail-list">
					{#each analysis.deadlines as d, i (i)}
						<li>
							<strong>{d.deadline}</strong>
							<span class="detail-meta">
								{d.date}{#if d.milestone}· {d.milestone}{/if}{#if d.responsible_person}· {d.responsible_person}{/if}
							</span>
						</li>
					{/each}
				</ul>
			{/if}

			<p class="section-label">Risks &amp; blockers</p>
			{#if analysis.risks.length === 0}
				<p class="empty-state">No risks or blockers were raised.</p>
			{:else}
				<ul class="detail-list">
					{#each analysis.risks as r, i (i)}
						<li>
							<strong>{r.risk}</strong>
							{#if r.blocker || r.dependency || r.unresolved_issue}
								<span class="detail-meta">
									{#if r.blocker}Blocker: {r.blocker}{/if}
									{#if r.dependency}· Dependency: {r.dependency}{/if}
									{#if r.unresolved_issue}· Open: {r.unresolved_issue}{/if}
								</span>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		{:else}
			<p class="empty-state">
				Run the analysis to extract action items, decisions, deadlines and risks. Agents run
				sequentially, so this takes a few minutes locally.
			</p>
		{/if}
	</GlassPanel>
</div>

<style>
	.page-head {
		margin-bottom: 1.5rem;
	}

	.back-link {
		font-size: 0.82rem;
		color: var(--color-ivory-faint);
		text-decoration: none;
	}

	.back-link:hover {
		color: var(--color-ivory);
	}

	.page-head h1 {
		font-size: clamp(1.4rem, 2.6vw, 1.9rem);
		margin-top: 0.5rem;
		word-break: break-word;
	}

	.meta-line {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		color: var(--color-ivory-faint);
		margin-top: 0.3rem;
	}

	.ask-link {
		display: inline-block;
		margin-top: 0.6rem;
		font-size: 0.85rem;
		color: var(--color-signal);
		text-decoration: none;
	}

	.ask-link:hover {
		text-decoration: underline;
	}

	.notice {
		border-radius: 8px;
		padding: 0.6rem 0.9rem;
		font-size: 0.85rem;
		margin-bottom: 1rem;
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

	.panel-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.25rem;
	}

	@media (max-width: 960px) {
		.panel-grid {
			grid-template-columns: 1fr;
		}
	}

	h2 {
		font-size: 1.05rem;
		font-weight: 500;
	}

	.panel-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.9rem;
	}

	.quiet-link {
		font-size: 0.82rem;
		color: var(--color-brass);
		background: none;
		border: none;
		cursor: pointer;
	}

	.quiet-link:hover:not(:disabled) {
		color: var(--color-brass-bright);
	}

	.quiet-link:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.prose {
		font-size: 0.9rem;
		line-height: 1.65;
		color: var(--color-ivory);
	}

	.section-label {
		font-size: 0.72rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-ivory-faint);
		margin: 1rem 0 0.4rem;
	}

	.numbered-list {
		margin: 0;
		padding-left: 1.2rem;
		font-size: 0.88rem;
		color: var(--color-ivory);
		line-height: 1.6;
	}

	.detail-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}

	.detail-list li {
		font-size: 0.88rem;
		color: var(--color-ivory);
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}

	.detail-meta {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		color: var(--color-ivory-faint);
	}

	.model-note {
		margin-top: 0.8rem;
		font-size: 0.76rem;
		color: var(--color-ivory-faint);
	}

	.empty-state {
		color: var(--color-ivory-faint);
		font-size: 0.88rem;
	}

	.progress-note {
		display: flex;
		align-items: flex-start;
		gap: 0.6rem;
		font-size: 0.85rem;
		color: var(--color-ivory-dim);
		line-height: 1.5;
	}

	.spinner {
		width: 14px;
		height: 14px;
		margin-top: 0.15rem;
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
</style>
