<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import type { CommentCaptchaState } from "@utils/comments/provider";
import { fade, scale } from "svelte/transition";
import type { CanonicalComment, CommentVoteChoice } from "@/types/comment";
import CommentItem from "./CommentItem.svelte";
import InlineCommentCaptcha from "./InlineCommentCaptcha.svelte";

type VoteHandler = (
	commentId: string,
	choice: CommentVoteChoice,
) => void | Promise<void>;
type Props = {
	comment: CanonicalComment;
	activeReplyParentId?: string | null;
	activeCaptchaCommentId?: string | null;
	activeCaptchaVoteChoice?: CommentVoteChoice | null;
	activeVoteConfirmCommentId?: string | null;
	depth?: number;
	maxDepth?: number;
	supportsVote?: boolean;
	voteBusy?: boolean;
	pendingVoteChoice?: CommentVoteChoice | null;
	captchaState?: CommentCaptchaState | null;
	captchaBusy?: boolean;
	captchaValue?: string;
	captchaError?: string;
	captchaPrompt?: string;
	onVote?: VoteHandler | null;
	onConfirmVote?: VoteHandler | null;
	onCancelVoteConfirm?: (() => void) | null;
	onReply?: ((commentId: string) => void) | null;
	onRefreshCaptcha?: (() => void | Promise<void>) | null;
	onSubmitCaptcha?: (() => void | Promise<void>) | null;
};

let {
	comment,
	activeReplyParentId,
	activeCaptchaCommentId,
	activeCaptchaVoteChoice,
	activeVoteConfirmCommentId,
	depth = 1,
	maxDepth = 3,
	supportsVote = false,
	voteBusy = false,
	pendingVoteChoice = null,
	captchaState,
	captchaBusy,
	captchaValue = $bindable(""),
	captchaError,
	captchaPrompt,
	onVote,
	onConfirmVote,
	onCancelVoteConfirm,
	onReply,
	onRefreshCaptcha,
	onSubmitCaptcha,
}: Props = $props();

let failedAvatarKey = $state<string | null>(null);
let voteUpButton = $state<HTMLButtonElement>();
let voteDownButton = $state<HTMLButtonElement>();

function floatingVotePopover(
	node: HTMLElement,
	trigger: HTMLElement | undefined,
	align: "start" | "end",
) {
	let frame = 0;
	let pageSpacer: HTMLDivElement | null = null;

	function ensurePageSpacer(height: number) {
		if (!pageSpacer) {
			pageSpacer = document.createElement("div");
			pageSpacer.className = "comment-vote-popover-page-spacer";
			pageSpacer.setAttribute("aria-hidden", "true");
			document.body.appendChild(pageSpacer);
		}
		pageSpacer.style.height = `${height}px`;
	}

	function clearPageSpacer() {
		pageSpacer?.remove();
		pageSpacer = null;
	}

	function queuePositionUpdate() {
		if (frame) {
			cancelAnimationFrame(frame);
		}
		frame = requestAnimationFrame(() => {
			frame = 0;
			updatePosition();
		});
	}

	function updatePosition() {
		if (!trigger || !document.body.contains(trigger)) {
			return;
		}

		const gap = 12;
		const viewportMargin = 16;
		const triggerBox = trigger.getBoundingClientRect();
		const popoverBox = node.getBoundingClientRect();
		const popoverWidth = popoverBox.width;
		const popoverHeight = popoverBox.height;
		let left =
			align === "end" ? triggerBox.right - popoverWidth : triggerBox.left;

		left = Math.min(
			Math.max(left, viewportMargin),
			window.innerWidth - popoverWidth - viewportMargin,
		);

		let top = triggerBox.bottom + gap;
		const bottomOverflow =
			top + popoverHeight + viewportMargin - window.innerHeight;
		if (bottomOverflow > 0) {
			ensurePageSpacer(popoverHeight + gap + viewportMargin);
			const documentElement = document.documentElement;
			const availableScroll =
				documentElement.scrollHeight - window.innerHeight - window.scrollY;
			const scrollDelta = Math.min(
				bottomOverflow,
				Math.max(0, availableScroll),
			);
			if (scrollDelta > 0.5) {
				window.scrollBy({ top: scrollDelta, behavior: "auto" });
				queuePositionUpdate();
				return;
			}
			top = Math.min(top, window.innerHeight - popoverHeight - viewportMargin);
		}

		node.style.left = `${left}px`;
		node.style.top = `${Math.max(viewportMargin, top)}px`;
	}

	node.style.position = "fixed";
	node.style.zIndex = "80";
	document.body.appendChild(node);
	queuePositionUpdate();
	window.addEventListener("resize", queuePositionUpdate);
	window.addEventListener("scroll", queuePositionUpdate, true);

	return () => {
		if (frame) {
			cancelAnimationFrame(frame);
		}
		window.removeEventListener("resize", queuePositionUpdate);
		window.removeEventListener("scroll", queuePositionUpdate, true);
		clearPageSpacer();
		node.remove();
	};
}

function formatCommentDate(value: string): string {
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) {
		return value;
	}

	return date.toLocaleString();
}

function triggerReply() {
	onReply?.(comment.id);
}

const avatarKey = $derived(
	comment.author.avatarUrl ? `${comment.id}|${comment.author.avatarUrl}` : null,
);
const showAvatarImage = $derived(
	Boolean(avatarKey && failedAvatarKey !== avatarKey),
);
const avatarSize = $derived(depth === 1 ? "h-9 w-9" : "h-7 w-7");
const showVoteConfirm = $derived(
	comment.id === activeVoteConfirmCommentId && pendingVoteChoice !== null,
);
const voteDisabled = $derived(Boolean(comment.viewerVote) || voteBusy);
const showCommentCaptcha = $derived(
	comment.id === activeCaptchaCommentId && captchaState?.required,
);
</script>

{#snippet voteFeedback(choice: CommentVoteChoice, trigger: HTMLButtonElement | undefined)}
	{const isUp = $derived(choice === "up")}
	{#if showCommentCaptcha && activeCaptchaVoteChoice === choice}
		<div
			class={["comment-captcha-popover-wrap", isUp ? "comment-captcha-popover-wrap-start" : "comment-captcha-popover-wrap-end"]}
			data-comment-captcha-target={comment.id}
		>
			<div in:fade={{ duration: 180 }} out:fade={{ duration: 180 }}>
				<div
					class="comment-captcha-popover"
					in:scale={{ duration: 180, start: 0.96 }}
					out:scale={{ duration: 180, start: 0.96 }}
				>
					<InlineCommentCaptcha
						compact={true}
						variant="popover"
						bind:captchaValue
						{captchaBusy}
						{captchaError}
						{captchaPrompt}
						{captchaState}
						{onRefreshCaptcha}
						{onSubmitCaptcha}
					/>
				</div>
			</div>
		</div>
	{/if}

	{#if showVoteConfirm && pendingVoteChoice === choice}
		<div
			class={["comment-vote-popover-wrap", isUp ? "comment-vote-popover-wrap-start" : "comment-vote-popover-wrap-end"]}
			data-comment-vote-confirm-target={comment.id}
			{@attach (node) => floatingVotePopover(node, trigger, isUp ? "start" : "end")}
		>
			<div in:fade={{ duration: 180 }} out:fade={{ duration: 180 }}>
				<div
					class="comment-vote-popover"
					in:scale={{ duration: 180, start: 0.96 }}
					out:scale={{ duration: 180, start: 0.96 }}
				>
					<p class="text-xs leading-6 text-60">
						{i18n(isUp ? I18nKey.commentsVoteConfirmTipUp : I18nKey.commentsVoteConfirmTipDown)}
					</p>
					<div class="comment-vote-actions">
						<button
							type="button"
							class="comment-action comment-vote-confirm-btn comment-vote-confirm-btn-primary"
							onclick={() => onConfirmVote?.(comment.id, choice)}
						>
							{i18n(I18nKey.commentsVoteConfirmProceed)}
						</button>
						<button
							type="button"
							class="comment-action comment-vote-confirm-btn comment-vote-confirm-btn-secondary"
							onclick={() => onCancelVoteConfirm?.()}
						>
							{i18n(I18nKey.commentsVoteConfirmCancel)}
						</button>
					</div>
				</div>
			</div>
		</div>
	{/if}
{/snippet}

<article class={["comment-item", depth === 1 ? "comment-root" : "comment-nested"]}>
	<div class="flex items-start gap-3">
		{#if comment.author.avatarUrl && showAvatarImage}
			<img
				alt={comment.author.name}
				class={["comment-avatar shrink-0 rounded-full object-cover", avatarSize]}
				src={comment.author.avatarUrl}
				onerror={() => {
					failedAvatarKey = avatarKey;
				}}
			/>
		{:else}
			<div
				class={["comment-avatar flex shrink-0 items-center justify-center rounded-full text-xs font-bold text-accent-foreground", avatarSize]}
			>
				{comment.author.name.slice(0, 1).toUpperCase()}
			</div>
		{/if}

		<div class="min-w-0 flex-1">
			<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
				<span class="text-sm font-semibold text-90">{comment.author.name}</span>
				{#if comment.author.badge?.label}
					<span class="comment-author-badge">{comment.author.badge.label}</span>
				{/if}
				<span class="text-xs font-mono tabular-nums text-muted">{formatCommentDate(comment.createdAt)}</span>
				{#if comment.status !== "approved"}
					<span class="optical-chip-static rounded-md px-2 py-0.5 text-xs text-muted">
						{i18n(I18nKey.commentsModerationNotice)}
					</span>
				{/if}
			</div>

			<div class="comment-body mt-1.5 text-sm leading-7 text-75">
				{@html comment.content.html}
			</div>

			{#if depth < maxDepth || supportsVote}
				<div class="comment-actions-shell mt-2.5">
					<div class="comment-actions">
						{#if depth < maxDepth}
							<button
								class={["comment-action", activeReplyParentId === comment.id && "comment-action-active"]}
								type="button"
								onclick={triggerReply}
							>
								<svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M9 14 4 9l5-5" />
									<path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11" />
								</svg>
								<span>
									{activeReplyParentId === comment.id
										? i18n(I18nKey.commentsCancelReply)
										: i18n(I18nKey.commentsReply)}
								</span>
							</button>
						{/if}

						{#if supportsVote}
							<div class="comment-action-anchor">
								<button
									type="button"
									bind:this={voteUpButton}
									class={["comment-action", comment.viewerVote === "up" && "comment-action-active"]}
									aria-label={i18n(I18nKey.commentsVoteUp)}
									disabled={voteDisabled}
									onclick={() => onVote?.(comment.id, "up")}
								>
									<svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3Zm0 0 4.2-7.1a1.5 1.5 0 0 1 2.7.9V8h5.2a2 2 0 0 1 2 2.3l-1.2 8A2 2 0 0 1 17.9 20H7" />
									</svg>
									<span class="comment-action-count">{comment.voteUp}</span>
								</button>

								{@render voteFeedback("up", voteUpButton)}
							</div>

							<div class="comment-action-anchor">
								<button
									type="button"
									bind:this={voteDownButton}
									class={["comment-action", comment.viewerVote === "down" && "comment-action-active"]}
									aria-label={i18n(I18nKey.commentsVoteDown)}
									disabled={voteDisabled}
									onclick={() => onVote?.(comment.id, "down")}
								>
									<svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M17 14V3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-3Zm0 0-4.2 7.1a1.5 1.5 0 0 1-2.7-.9V16H4.9a2 2 0 0 1-2-2.3l1.2-8A2 2 0 0 1 6.1 4H17" />
									</svg>
									<span class="comment-action-count">{comment.voteDown}</span>
								</button>

								{@render voteFeedback("down", voteDownButton)}
							</div>
						{/if}
					</div>
				</div>
			{/if}

			{#if depth < maxDepth && comment.children.length > 0}
				<div class="comment-children mt-4 space-y-3">
					{#each comment.children as child (child.id)}
						<CommentItem
							comment={child}
							{activeReplyParentId}
							{activeCaptchaCommentId}
							{activeCaptchaVoteChoice}
							{activeVoteConfirmCommentId}
							depth={depth + 1}
							{maxDepth}
							{supportsVote}
							{voteBusy}
							{pendingVoteChoice}
							{captchaState}
							{captchaBusy}
							bind:captchaValue
							{captchaError}
							{captchaPrompt}
							{onVote}
							{onConfirmVote}
							{onCancelVoteConfirm}
							{onReply}
							{onRefreshCaptcha}
							{onSubmitCaptcha}
						/>
					{/each}
				</div>
			{/if}
		</div>
	</div>
</article>
