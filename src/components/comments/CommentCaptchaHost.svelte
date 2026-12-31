<script lang="ts">
import type { CommentCaptchaState } from "@utils/comments/provider";
import CommentCaptchaIframeWidget from "./CommentCaptchaIframeWidget.svelte";
import CommentCaptchaInlineValue from "./CommentCaptchaInlineValue.svelte";

type Props = {
	captchaState?: CommentCaptchaState | null;
	captchaBusy?: boolean;
	captchaValue?: string;
	inline?: boolean;
	stacked?: boolean;
	autoFocusCaptchaInput?: boolean;
	onRefreshCaptcha?: (() => void | Promise<void>) | null;
	onPollCaptchaStatus?: (() => void | Promise<void>) | null;
	onCancelCaptcha?: (() => void) | null;
	onSubmitCaptcha?: (() => void | Promise<void>) | null;
};

let {
	captchaState,
	captchaBusy = false,
	captchaValue = $bindable(""),
	inline = false,
	stacked = false,
	autoFocusCaptchaInput = false,
	onRefreshCaptcha,
	onPollCaptchaStatus,
	onCancelCaptcha,
	onSubmitCaptcha,
}: Props = $props();

const challenge = $derived(captchaState?.challenge);
</script>

{#if challenge?.mode === "inline_value"}
	<CommentCaptchaInlineValue
		bind:value={captchaValue}
		inline={inline}
		{stacked}
		autoFocus={autoFocusCaptchaInput}
		imageData={challenge.imageData ?? null}
		captchaBusy={captchaBusy}
		placeholder={challenge.placeholder ?? ""}
		onRefresh={onRefreshCaptcha}
		onSubmit={onSubmitCaptcha}
	/>
{:else if challenge?.mode === "iframe_widget"}
	{#key challenge.refreshToken ?? challenge.iframeSrc}
		<CommentCaptchaIframeWidget
			iframeSrc={challenge.iframeSrc}
			captchaBusy={captchaBusy}
			onRefresh={onRefreshCaptcha}
			onCancel={onCancelCaptcha}
			onPollCaptchaStatus={onPollCaptchaStatus}
		/>
	{/key}
{/if}
