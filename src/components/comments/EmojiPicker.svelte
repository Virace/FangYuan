<script lang="ts">
import { COMMENT_EMOJIS } from "@constants/comment-emojis";

let { onSelect }: { onSelect?: ((emoji: string) => void) | null } = $props();
</script>

<div class="comment-emoji-grid">
	{#each COMMENT_EMOJIS as emoji}
		<button
			type="button"
			class="comment-action comment-emoji-cell text-base"
			onclick={() => onSelect?.(emoji)}
		>
			{emoji}
		</button>
	{/each}
</div>
