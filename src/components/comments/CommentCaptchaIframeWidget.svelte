<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { onMount } from "svelte";

type Props = {
	iframeSrc?: string;
	captchaBusy?: boolean;
	onRefresh?: (() => void | Promise<void>) | null;
	onCancel?: (() => void) | null;
	onPollCaptchaStatus?: (() => void | Promise<void>) | null;
};

let {
	iframeSrc = "",
	captchaBusy = false,
	onRefresh,
	onCancel,
	onPollCaptchaStatus,
}: Props = $props();

onMount(() => {
	const pollTimer = setInterval(() => {
		void onPollCaptchaStatus?.();
	}, 1000);
	return () => clearInterval(pollTimer);
});
</script>

<div class="mt-2 space-y-3">
	<iframe
		class="mx-auto block h-40 w-full max-w-xl rounded-xl border border-line-divider bg-card-bg"
		referrerpolicy="strict-origin-when-cross-origin"
		src={iframeSrc}
		title={i18n(I18nKey.commentsCaptcha)}
	></iframe>
	<div class="flex flex-wrap gap-2">
		<button
			type="button"
			class="comment-action"
			disabled={captchaBusy}
			onclick={() => void onRefresh?.()}
		>
			{i18n(I18nKey.commentsCaptchaRefresh)}
		</button>
		<button type="button" class="comment-action" onclick={() => onCancel?.()}>
			{i18n(I18nKey.commentsCaptchaCancel)}
		</button>
	</div>
</div>
