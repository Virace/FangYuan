<script lang="ts">
import type { ComponentProps } from "svelte";
import type { CanonicalComment } from "@/types/comment";
import CommentItem from "./CommentItem.svelte";

type Props = Omit<ComponentProps<typeof CommentItem>, "comment" | "depth"> & {
	comments?: CanonicalComment[];
};

let {
	comments = [],
	captchaValue = $bindable(""),
	...itemProps
}: Props = $props();
</script>

<div class="comment-list-stream">
	{#each comments as comment, index (comment.id)}
		{#if index > 0}
			<div class="optical-hairline" aria-hidden="true"></div>
		{/if}
		<CommentItem {...itemProps} {comment} bind:captchaValue />
	{/each}
</div>
