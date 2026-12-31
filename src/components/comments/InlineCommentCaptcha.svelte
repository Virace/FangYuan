<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import type { CommentCaptchaState } from "@utils/comments/provider";
import InlineFeedbackNotice from "../misc/InlineFeedbackNotice.svelte";
import CommentCaptchaHost from "./CommentCaptchaHost.svelte";

type Props = {
	captchaState?: CommentCaptchaState | null;
	captchaBusy?: boolean;
	captchaError?: string;
	captchaPrompt?: string;
	compact?: boolean;
	variant?: "card" | "popover";
	captchaValue?: string;
	stacked?: boolean;
	autoFocusCaptchaInput?: boolean;
	onRefreshCaptcha?: (() => void | Promise<void>) | null;
	onSubmitCaptcha?: (() => void | Promise<void>) | null;
};

let {
	captchaState,
	captchaBusy = false,
	captchaError = "",
	captchaPrompt = "",
	compact = false,
	variant = "card",
	captchaValue = $bindable(""),
	stacked = false,
	autoFocusCaptchaInput = false,
	onRefreshCaptcha,
	onSubmitCaptcha,
}: Props = $props();

const isPopoverLayout = $derived(variant === "popover");
</script>

<section
	class={!isPopoverLayout ? ["rounded-panel border border-line-divider bg-card-bg", compact ? "p-3" : "px-4 py-4"] : undefined}
>
	{#if !isPopoverLayout}
		<p class="text-xs font-medium text-90">{i18n(I18nKey.commentsCaptcha)}</p>
	{/if}

	<InlineFeedbackNotice
		message={captchaPrompt}
		tone="info"
		compact={true}
		duration={180}
		className={isPopoverLayout ? "mb-3" : "mt-2"}
	/>

	{#if captchaState && !captchaState.verified}
		<div class={!isPopoverLayout ? "mt-2" : undefined}>
			{#if captchaState.challenge?.mode === "token_widget"}
				<button
					type="button"
					class="comment-action"
					aria-label={i18n(I18nKey.commentsCaptchaUnsupported)}
					disabled={captchaBusy}
					onclick={() => void onRefreshCaptcha?.()}
				>
					{i18n(I18nKey.commentsCaptchaRefresh)}
				</button>
			{:else}
				<CommentCaptchaHost
					bind:captchaValue
					inline={true}
					{stacked}
					{autoFocusCaptchaInput}
					{captchaState}
					{captchaBusy}
					onRefreshCaptcha={onRefreshCaptcha}
					onSubmitCaptcha={onSubmitCaptcha}
				/>
			{/if}
		</div>
	{/if}

	<InlineFeedbackNotice
		message={captchaError}
		tone="error"
		compact={true}
		duration={180}
		className="mt-2"
	/>
</section>
