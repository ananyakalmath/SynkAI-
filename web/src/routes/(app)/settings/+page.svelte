<script lang="ts">
	import GlassPanel from '#lib/components/app/GlassPanel.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const rows = $derived(
		data.info
			? [
					{
						title: 'Connection',
						items: [
							['Backend', data.info.backend_url],
							['Status', 'Online'],
							['Indexed meetings', String(data.indexedMeetings)]
						]
					},
					{
						title: 'Models',
						items: [
							['Language model', data.info.ollama_model],
							['Embeddings', data.info.ollama_embed_model],
							['Inference', 'Ollama · local'],
							['Concurrency', `${data.info.ollama_max_concurrency} request(s) at a time`]
						]
					},
					{
						title: 'Retrieval',
						items: [
							['Vector store', 'ChromaDB · persistent'],
							['Collection', data.info.chroma_collection],
							['Retrieval', 'Top-5 chunks, scoped per meeting']
						]
					},
					{
						title: 'Uploads',
						items: [
							['Documents', `Up to ${data.info.max_upload_size_mb} MB — TXT, PDF, DOCX`],
							[
								'Recordings',
								`Up to ${data.info.max_media_upload_size_mb} MB — transcribed locally with Whisper`
							]
						]
					}
				]
			: []
	);
</script>

<svelte:head>
	<title>Settings — SynkAI</title>
</svelte:head>

<header class="page-head">
	<p class="label label-signal">Configuration</p>
	<h1>Settings</h1>
	<p class="subhead">SynkAI runs entirely on your own infrastructure. Nothing leaves your machine.</p>
</header>

{#if data.infoError}
	<p class="notice error">{data.infoError}</p>
{:else if data.info}
	<div class="grid">
		{#each rows as section (section.title)}
			<GlassPanel>
				<h2>{section.title}</h2>
				<dl class="definition-list">
					{#each section.items as [label, value] (label)}
						<div class="row">
							<dt>{label}</dt>
							<dd>{value}</dd>
						</div>
					{/each}
				</dl>
			</GlassPanel>
		{/each}
	</div>

	<GlassPanel>
		<h2>How SynkAI works</h2>
		<ol class="pipeline-list">
			<li>
				A transcript is parsed from TXT, PDF or DOCX — or transcribed locally from audio/video with
				Whisper — and indexed for this workspace.
			</li>
			<li>
				It's split into overlapping chunks, embedded with {data.info.ollama_embed_model}, and stored
				in ChromaDB.
			</li>
			<li>Summaries are written by {data.info.ollama_model} running locally through Ollama.</li>
			<li>Ask Synk retrieves the five most relevant passages for each question and cites them.</li>
			<li>Meeting Analysis runs seven specialised agents in sequence through LangGraph.</li>
		</ol>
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
		margin-top: 0.4rem;
		max-width: 38rem;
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

	.grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.25rem;
		margin-bottom: 1.25rem;
	}

	@media (max-width: 880px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}

	h2 {
		font-size: 1.02rem;
		font-weight: 500;
		margin-bottom: 0.4rem;
	}

	.definition-list {
		margin: 0;
	}

	.row {
		display: flex;
		justify-content: space-between;
		gap: 1.5rem;
		padding: 0.65rem 0;
		border-top: 1px solid var(--color-graphite-2);
	}

	.row:first-child {
		border-top: none;
	}

	dt {
		font-size: 0.72rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--color-ivory-faint);
		white-space: nowrap;
	}

	dd {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-ivory);
		text-align: right;
		word-break: break-word;
	}

	.pipeline-list {
		margin: 0;
		padding-left: 1.2rem;
		font-size: 0.88rem;
		color: var(--color-ivory-dim);
		line-height: 1.7;
	}
</style>
