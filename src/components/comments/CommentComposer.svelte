<script module lang="ts">
import type { CommentFormInput } from "@utils/comments/validation";

export type CommentComposerSubmitDetail = CommentFormInput & {
	rememberProfile: boolean;
	notifyOnReply: boolean;
};
</script>

<script lang="ts">
import type { I18nKey as I18nKeyType } from "@i18n/i18nKey";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import type { CommenterProfile } from "@utils/comments/commenter-profile";
import {
	type CommentAuthorField,
	type CommentCaptchaState,
	type CommentInputLimits,
	DEFAULT_COMMENT_INPUT_LIMITS,
} from "@utils/comments/provider";
import {
	type CommentFormValidationField,
	collectCommentFormInvalidFields,
} from "@utils/comments/validation";
import type { QingYanBootstrapViewer } from "@utils/qingyan/contracts";
import { tick } from "svelte";
import { fade, scale } from "svelte/transition";
import EmojiPicker from "./EmojiPicker.svelte";
import InlineCommentCaptcha from "./InlineCommentCaptcha.svelte";

type ReplyTarget = {
	authorName: string;
	avatarUrl?: string | null;
} | null;

type Props = {
	submitting?: boolean;
	replyParentId?: string | null;
	replyTarget?: ReplyTarget;
	showCaptcha?: boolean;
	allowedFields?: CommentAuthorField[];
	inputLimits?: CommentInputLimits;
	requiredFields?: CommentAuthorField[];
	verifiedAuthor?: QingYanBootstrapViewer["verifiedAuthor"] | null;
	supportsReplyEmailNotification?: boolean;
	replyEmailNotificationDefaultChecked?: boolean;
	initialProfile?: CommenterProfile | null;
	captchaState?: CommentCaptchaState | null;
	captchaBusy?: boolean;
	captchaValue?: string;
	captchaError?: string;
	captchaPrompt?: string;
	onSubmit?:
		| ((detail: CommentComposerSubmitDetail) => boolean | Promise<boolean>)
		| null;
	onCancelReply?: (() => void) | null;
	onRefreshCaptcha?: (() => void | Promise<void>) | null;
};

let {
	submitting = false,
	replyParentId,
	replyTarget,
	showCaptcha = false,
	allowedFields = ["nickname", "email", "website"],
	inputLimits = DEFAULT_COMMENT_INPUT_LIMITS,
	requiredFields = ["nickname", "email"],
	verifiedAuthor,
	supportsReplyEmailNotification = false,
	replyEmailNotificationDefaultChecked = false,
	initialProfile,
	captchaState,
	captchaBusy = false,
	captchaValue = $bindable(""),
	captchaError = "",
	captchaPrompt = "",
	onSubmit,
	onCancelReply,
	onRefreshCaptcha,
}: Props = $props();

const emojiPopoverDuration = 180;

let authorName = $state("");
let authorEmail = $state("");
let authorWebsite = $state("");
let content = $state("");
let rememberProfile = $state(true);
let appliedProfileSignature = "";
let showEmojiPicker = $state(false);
let composerForm = $state<HTMLFormElement>();
let emojiTriggerWrap = $state<HTMLDivElement>();
let authorNameInput = $state<HTMLInputElement>();
let authorEmailInput = $state<HTMLInputElement>();
let authorWebsiteInput = $state<HTMLInputElement>();
let contentInput = $state<HTMLTextAreaElement>();
let failedReplyAvatarUrl = $state<string | null>(null);
let hasTriedSubmit = $state(false);

const useVerifiedAuthor = $derived(Boolean(verifiedAuthor));
const showNameField = $derived(
	!useVerifiedAuthor && allowedFields.includes("nickname"),
);
const showEmailField = $derived(
	!useVerifiedAuthor && allowedFields.includes("email"),
);
const showWebsiteField = $derived(
	!useVerifiedAuthor && allowedFields.includes("website"),
);
const metaFieldCount = $derived(
	Number(showNameField) + Number(showEmailField) + Number(showWebsiteField),
);
const canNotifyOnReply = $derived(
	supportsReplyEmailNotification && showEmailField,
);
let notifyOnReply = $derived(
	canNotifyOnReply && replyEmailNotificationDefaultChecked,
);

$effect(() => {
	if (useVerifiedAuthor) {
		appliedProfileSignature = "";
		return;
	}
	if (!initialProfile) return;
	const nextProfileSignature = JSON.stringify(initialProfile);
	if (nextProfileSignature === appliedProfileSignature) return;
	appliedProfileSignature = nextProfileSignature;
	if (showNameField) authorName = initialProfile.authorName;
	if (showEmailField) authorEmail = initialProfile.authorEmail;
	if (showWebsiteField) authorWebsite = initialProfile.authorWebsite;
	rememberProfile = true;
});

const submitButtonLabel = $derived(
	submitting
		? i18n(I18nKey.commentsSubmitting)
		: showCaptcha
			? i18n(I18nKey.commentsVoteConfirmProceed)
			: i18n(I18nKey.commentsSubmit),
);
const replyTargetName = $derived(replyTarget?.authorName ?? "");
const replyAvatarUrl = $derived(replyTarget?.avatarUrl ?? null);
const showReplyAvatarImage = $derived(
	Boolean(replyAvatarUrl) && failedReplyAvatarUrl !== replyAvatarUrl,
);
const replyingMessage = $derived(
	replyTargetName
		? i18n(I18nKey.commentsReplyingTo).replace("{author}", replyTargetName)
		: i18n(I18nKey.commentsReplying),
);

$effect(() => {
	if (!replyParentId) return;
	composerForm?.scrollIntoView({ behavior: "smooth", block: "start" });
	contentInput?.focus();
});

const currentInvalidFields = $derived(
	hasTriedSubmit
		? collectCommentFormInvalidFields(
				{ authorName, authorEmail, authorWebsite, content },
				{ requiredFields },
			)
		: [],
);
const invalidFieldState = $derived({
	nickname: currentInvalidFields.includes("nickname"),
	email: currentInvalidFields.includes("email"),
	website: currentInvalidFields.includes("website"),
	content: currentInvalidFields.includes("content"),
});

function formatFieldLabel(key: I18nKeyType, field: CommentAuthorField): string {
	const label = i18n(key);
	return requiredFields.includes(field)
		? `${label}*`
		: `${label}${i18n(I18nKey.commentsFormOptionalSuffix)}`;
}

function focusInvalidField(field: CommentFormValidationField) {
	const target =
		field === "nickname"
			? authorNameInput
			: field === "email"
				? authorEmailInput
				: field === "website"
					? authorWebsiteInput
					: contentInput;

	target?.focus();
}

async function handleSubmit(event: SubmitEvent) {
	event.preventDefault();
	if (submitting) return;

	hasTriedSubmit = true;
	const firstInvalidField = currentInvalidFields[0];
	if (firstInvalidField) {
		await tick();
		focusInvalidField(firstInvalidField);
		return;
	}
	hasTriedSubmit = false;
	const submitSucceeded = await onSubmit?.({
		authorName: authorName.trim(),
		authorEmail: authorEmail.trim(),
		authorWebsite: authorWebsite.trim(),
		content: content.trim(),
		rememberProfile: !useVerifiedAuthor && rememberProfile,
		notifyOnReply: canNotifyOnReply && notifyOnReply,
	});
	if (submitSucceeded) {
		content = "";
		hasTriedSubmit = false;
		showEmojiPicker = false;
	}
}

function handleCancelReply() {
	hasTriedSubmit = false;
	showEmojiPicker = false;
	onCancelReply?.();
}

function insertEmoji(emoji: string) {
	content = `${content}${emoji}`;
	showEmojiPicker = false;
}

function handleEmojiFocusOut(event: FocusEvent) {
	const nextTarget = event.relatedTarget;

	if (nextTarget instanceof Node && emojiTriggerWrap?.contains(nextTarget)) {
		return;
	}

	showEmojiPicker = false;
}

function handleEmojiKeydown(event: KeyboardEvent) {
	if (!showEmojiPicker || event.key !== "Escape") {
		return;
	}

	showEmojiPicker = false;
}
</script>

<svelte:window onkeydown={handleEmojiKeydown} />

<form
	bind:this={composerForm}
	class="comment-composer-shell rounded-panel"
	novalidate
	onsubmit={handleSubmit}
>
	{#if replyParentId}
		<div class="p-3 pb-0">
			<div
				class="comment-reply-banner flex items-center justify-between gap-3"
				data-comment-replying="true"
			>
				<div class="flex min-w-0 items-center gap-2.5">
					{#if replyAvatarUrl && showReplyAvatarImage}
						<img
							alt={replyTargetName}
							class="comment-avatar h-7 w-7 rounded-full object-cover"
							src={replyAvatarUrl}
							onerror={() => {
								failedReplyAvatarUrl = replyAvatarUrl;
							}}
						/>
					{:else}
						<div class="comment-avatar flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-accent-foreground">
							{(replyTargetName || "?").slice(0, 1).toUpperCase()}
						</div>
					{/if}
					<p class="min-w-0 truncate text-xs text-75">
						{replyingMessage}
					</p>
				</div>
				<button
					class="comment-action shrink-0"
					type="button"
					onclick={handleCancelReply}
				>
					{i18n(I18nKey.commentsCancelReply)}
				</button>
			</div>
		</div>
	{/if}

	{#if metaFieldCount > 0}
		<div
			class={["comment-composer-meta", metaFieldCount === 2 && "comment-composer-meta-two", metaFieldCount >= 3 && "comment-composer-meta-three"]}
		>
			{#if showNameField}
				<div
					class={["comment-form-field comment-composer-field text-xs", invalidFieldState.nickname && "comment-form-field-invalid"]}
					data-validation-state={invalidFieldState.nickname ? "invalid" : "idle"}
				>
					<label class="comment-form-field-label shrink-0 font-medium text-muted" for="comment-author-name">
						{formatFieldLabel(I18nKey.commentsFormName, "nickname")}
					</label>
					<input
						id="comment-author-name"
						bind:this={authorNameInput}
						bind:value={authorName}
						aria-invalid={invalidFieldState.nickname}
						autocomplete="name"
						class="comment-form-input comment-form-input-embedded text-sm text-90"
						maxlength={inputLimits.authorNameMaxLength}
						required={requiredFields.includes("nickname")}
						type="text"
					/>
				</div>
			{/if}

			{#if showEmailField}
				<div
					class={["comment-form-field comment-composer-field text-xs", invalidFieldState.email && "comment-form-field-invalid"]}
					data-validation-state={invalidFieldState.email ? "invalid" : "idle"}
				>
					<label class="comment-form-field-label shrink-0 font-medium text-muted" for="comment-author-email">
						{formatFieldLabel(I18nKey.commentsFormEmail, "email")}
					</label>
					<input
						id="comment-author-email"
						bind:this={authorEmailInput}
						bind:value={authorEmail}
						aria-invalid={invalidFieldState.email}
						autocomplete="email"
						class="comment-form-input comment-form-input-embedded text-sm text-90"
						maxlength="120"
						required={requiredFields.includes("email")}
						spellcheck="false"
						type="email"
					/>
				</div>
			{/if}

			{#if showWebsiteField}
				<label
					class={["comment-form-field comment-composer-field text-xs", invalidFieldState.website && "comment-form-field-invalid"]}
					data-validation-state={invalidFieldState.website ? "invalid" : "idle"}
				>
					<span class="comment-form-field-label shrink-0 font-medium text-muted">
						{formatFieldLabel(I18nKey.commentsFormWebsite, "website")}
					</span>
					<input
						bind:this={authorWebsiteInput}
						bind:value={authorWebsite}
						aria-invalid={invalidFieldState.website}
						class="comment-form-input comment-form-input-embedded text-sm text-75"
						maxlength={inputLimits.authorWebsiteMaxLength}
						placeholder="https://"
						required={requiredFields.includes("website")}
						type="url"
					/>
				</label>
			{/if}
		</div>
	{/if}

	<label
		class={["comment-form-field comment-composer-textarea-wrap flex flex-col text-sm", invalidFieldState.content && "comment-form-field-invalid"]}
		data-validation-state={invalidFieldState.content ? "invalid" : "idle"}
	>
		<span class="sr-only">{i18n(I18nKey.commentsFormContent)}</span>
		<textarea
			bind:this={contentInput}
			bind:value={content}
			aria-invalid={invalidFieldState.content}
			aria-label={i18n(I18nKey.commentsFormContent)}
			class="comment-form-input comment-form-input-embedded min-h-28 text-sm leading-6 text-90"
			maxlength={inputLimits.contentMaxLength}
			placeholder={i18n(I18nKey.commentsFormContent)}
			required
		></textarea>
	</label>

	<div class="comment-composer-actions comment-composer-footer flex flex-wrap items-center justify-between gap-2.5">
		<div class="order-2 flex shrink-0 justify-end md:flex-1 md:min-w-0">
			<div class="flex items-center justify-end">
				<div class="comment-captcha-popover-anchor">
					<button
						class="optical-btn-primary comment-submit-btn shrink-0"
						disabled={submitting}
						type="submit"
					>
						<svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="m22 2-7 20-4-9-9-4Z" />
							<path d="M22 2 11 13" />
						</svg>
						<span>{submitButtonLabel}</span>
					</button>

					{#if showCaptcha}
						<div
							class="comment-captcha-popover-wrap comment-captcha-popover-wrap-end"
							data-comment-captcha-target="composer"
						>
							<div in:fade={{ duration: 180 }} out:fade={{ duration: 180 }}>
								<div
									class="comment-captcha-popover"
									in:scale={{ duration: 180, start: 0.92, opacity: 0.5 }}
									out:scale={{ duration: 150, start: 1, opacity: 0.4 }}
								>
									<InlineCommentCaptcha
										compact={true}
										variant="popover"
										bind:captchaValue
										captchaBusy={captchaBusy}
										captchaError={captchaError}
										captchaPrompt={captchaPrompt}
										captchaState={captchaState}
										onRefreshCaptcha={onRefreshCaptcha}
									/>
								</div>
							</div>
						</div>
					{/if}
				</div>
			</div>
		</div>

		<div class="order-1 mr-auto flex min-w-0 flex-wrap items-center gap-2">
			<div
				bind:this={emojiTriggerWrap}
				role="group"
				class="comment-emoji-trigger-wrap"
				onfocusout={handleEmojiFocusOut}
			>
				<button
					type="button"
					class={["comment-emoji-trigger comment-action", showEmojiPicker && "comment-action-active"]}
					aria-label={i18n(I18nKey.commentsEmoji)}
					aria-controls="comment-emojis-panel"
					aria-expanded={showEmojiPicker}
					title={i18n(I18nKey.commentsEmoji)}
					onclick={() => (showEmojiPicker = !showEmojiPicker)}
				>
					<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<circle cx="12" cy="12" r="9" />
						<path d="M8.5 14.5s1.4 2 3.5 2 3.5-2 3.5-2" />
						<circle cx="9" cy="10" r=".8" fill="currentColor" stroke="none" />
						<circle cx="15" cy="10" r=".8" fill="currentColor" stroke="none" />
					</svg>
				</button>

				{#if showEmojiPicker}
					<div
						id="comment-emojis-panel"
						class="comment-emoji-popover-wrap"
						in:fade={{ duration: emojiPopoverDuration }}
						out:fade={{ duration: emojiPopoverDuration }}
					>
						<div
							class="comment-emoji-popover"
							in:scale={{ duration: emojiPopoverDuration, start: 0.92, opacity: 0.5 }}
							out:scale={{ duration: 150, start: 1, opacity: 0.4 }}
						>
							<EmojiPicker onSelect={insertEmoji} />
						</div>
					</div>
				{/if}
			</div>

			{#if showNameField}
				<label class={["comment-toggle-chip", rememberProfile && "comment-toggle-chip-checked"]}>
					<input
						bind:checked={rememberProfile}
						class="comment-toggle-input"
						type="checkbox"
					/>
					<span class="comment-toggle-dot" aria-hidden="true"></span>
					<span>{i18n(I18nKey.commentsRememberProfile)}</span>
				</label>
			{/if}

			{#if canNotifyOnReply}
				<label class={["comment-toggle-chip", notifyOnReply && "comment-toggle-chip-checked"]}>
					<input
						bind:checked={notifyOnReply}
						class="comment-toggle-input"
						type="checkbox"
					/>
					<span class="comment-toggle-dot" aria-hidden="true"></span>
					<span>{i18n(I18nKey.commentsNotifyOnReply)}</span>
				</label>
			{/if}
		</div>
	</div>
</form>
