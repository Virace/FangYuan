<script lang="ts">
import type { AutoDismissTone } from "@utils/browser/notice";

let {
	message = "",
	tone = "info",
	compact = false,
	duration = 180,
	className = "",
}: {
	message?: string;
	tone?: AutoDismissTone;
	compact?: boolean;
	duration?: number;
	className?: string;
} = $props();

type NoticePhase = "hidden" | "entering" | "entered" | "exiting";
let renderedMessage = $state("");
let renderedTone = $state<AutoDismissTone>("info");
let phase = $state<NoticePhase>("hidden");

const toneClass = $derived(
	renderedTone === "success"
		? "bg-primary/10 text-primary"
		: renderedTone === "error"
			? "bg-red-500/10 text-red-500"
			: "bg-soft-contrast text-60",
);
const paddingClass = $derived(
	compact ? "px-3 py-2 text-xs" : "px-4 py-3 text-sm",
);

$effect(() => {
	const visible = Boolean(message);
	if (visible) {
		renderedMessage = message;
		renderedTone = tone;
		phase = "entering";
	} else if (renderedMessage) {
		phase = "exiting";
	} else {
		return;
	}
	const timer = setTimeout(() => {
		if (!visible) renderedMessage = "";
		phase = visible ? "entered" : "hidden";
	}, duration);
	return () => clearTimeout(timer);
});
</script>

{#if renderedMessage}
	<div
		class={`inline-feedback-notice ${className}`.trim()}
		style={`--inline-feedback-duration: ${duration}ms;`}
		data-feedback-state={phase}
	>
		<div class="inline-feedback-notice__body">
			<p
				class={`rounded-xl leading-6 ${toneClass} ${paddingClass}`}
				data-inline-feedback-notice
			>
				{renderedMessage}
			</p>
		</div>
	</div>
{/if}

<style>
	.inline-feedback-notice {
		overflow: hidden;
		max-height: 6rem;
		opacity: 1;
		transform: translateY(0);
	}

	.inline-feedback-notice[data-feedback-state="entering"] {
		animation: inline-feedback-enter var(--inline-feedback-duration, 180ms)
			cubic-bezier(0.16, 1, 0.3, 1) both;
	}

	.inline-feedback-notice[data-feedback-state="exiting"] {
		animation: inline-feedback-exit var(--inline-feedback-duration, 180ms)
			cubic-bezier(0.16, 1, 0.3, 1) both;
	}

	@keyframes inline-feedback-enter {
		from {
			max-height: 0;
			opacity: 0;
			transform: translateY(-0.375rem);
		}

		to {
			max-height: 6rem;
			opacity: 1;
			transform: translateY(0);
		}
	}

	@keyframes inline-feedback-exit {
		from {
			max-height: 6rem;
			opacity: 1;
			transform: translateY(0);
		}

		to {
			max-height: 0;
			opacity: 0;
			transform: translateY(-0.375rem);
		}
	}
</style>
