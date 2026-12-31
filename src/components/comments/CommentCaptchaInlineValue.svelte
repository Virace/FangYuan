<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";

type Props = {
	imageData?: string | null;
	captchaBusy?: boolean;
	value?: string;
	placeholder?: string;
	inline?: boolean;
	stacked?: boolean;
	autoFocus?: boolean;
	onRefresh?: (() => void | Promise<void>) | null;
	onSubmit?: (() => void | Promise<void>) | null;
};

let {
	imageData,
	captchaBusy = false,
	value = $bindable(""),
	placeholder = "",
	inline = false,
	stacked = false,
	autoFocus = false,
	onRefresh,
	onSubmit,
}: Props = $props();

let inputEl = $state<HTMLInputElement>();

function handleKeydown(event: KeyboardEvent) {
	if (event.key !== "Enter" || !onSubmit) {
		return;
	}

	event.preventDefault();
	void onSubmit();
}

const focusToken = $derived(
	autoFocus ? `${imageData ?? "no-image"}:${placeholder}` : null,
);
$effect(() => {
	if (focusToken) {
		inputEl?.focus();
		inputEl?.select();
	}
});
</script>

<div
	class={["flex", !inline && "mt-2", stacked ? "flex-col items-stretch gap-3" : "flex-wrap items-center gap-2"]}
>
	<button
		type="button"
		class={["rounded-md border border-line-divider bg-white/80 px-2 py-1 disabled:cursor-not-allowed disabled:opacity-60", stacked && "self-start"]}
		aria-label={i18n(I18nKey.commentsCaptchaRefresh)}
		disabled={captchaBusy}
		title={i18n(I18nKey.commentsCaptchaRefresh)}
		onclick={() => void onRefresh?.()}
	>
		{#if imageData}
			<img alt="" class="block h-10 w-auto object-contain" src={imageData} />
		{:else}
			<span class="text-xs text-60">{i18n(I18nKey.commentsCaptchaRefresh)}</span>
		{/if}
	</button>
	<input
		bind:this={inputEl}
		bind:value
		class={["comment-form-input text-sm text-90", inline ? "min-w-32 w-32" : "min-w-24 flex-1 md:max-w-36", stacked && "w-full"]}
		placeholder={placeholder || i18n(I18nKey.commentsCaptcha)}
		type="text"
		inputmode="numeric"
		onkeydown={handleKeydown}
	/>
</div>
