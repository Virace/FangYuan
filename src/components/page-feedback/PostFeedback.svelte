<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { getAutoDismissMs } from "@utils/browser/notice";
import { getPageNoticeScope, showNotice } from "@utils/browser/notifications";
import { resolveRewardAccent } from "@utils/browser/reward-projection";
import {
	CommentCaptchaRequiredError,
	type CommentCaptchaState,
	type CommentCaptchaWriteInput,
} from "@utils/comments/provider";
import type {
	PageFeedbackCapability,
	RewardOption,
} from "@utils/page-feedback/provider";
import { getQingYanClient } from "@utils/qingyan/client";
import type { QingYanClientConfig } from "@utils/qingyan/contracts";
import { onDestroy, onMount } from "svelte";
import { fade, scale } from "svelte/transition";
import InlineCommentCaptcha from "../comments/InlineCommentCaptcha.svelte";
import RewardModal from "./RewardModal.svelte";

let {
	postKey,
	postTitle = "",
	postUrl = "",
	enableLike = true,
	rewardItems = [],
	qingyan = null,
}: {
	postKey: string;
	postTitle?: string;
	postUrl?: string;
	enableLike?: boolean;
	rewardItems?: RewardOption[];
	qingyan?: QingYanClientConfig | null;
} = $props();

const qingyanClient = $derived(getQingYanClient(qingyan));
const pageScope = getPageNoticeScope();

type FangYuanDebugWindow = Window & {
	__FANGYUAN_QINGYAN_DEBUG__?: Record<string, unknown>;
};

let capability = $state.raw<PageFeedbackCapability | null>(null);
let likeCount = $state(0);
let liked = $state(false);
let loading = $state(true);
let likeBusy = $state(false);
let captchaBusy = $state(false);
let celebrating = $state(false);
let celebrationTimer: ReturnType<typeof setTimeout> | null = null;
const confetti = Array.from({ length: 12 }, (_, index) => ({
	x: Math.cos((index * Math.PI) / 6) * (28 + (index % 3) * 8),
	y: Math.sin((index * Math.PI) / 6) * (28 + (index % 3) * 8),
	angle: index * 37,
}));
let captchaError = $state("");
let captchaPrompt = $state("");
let captchaValue = $state("");
let rewardOpen = $state(false);
let rewardTriggerEl = $state<HTMLButtonElement | null>(null);
const rewardEmitterEls = $state<Array<HTMLElement | null>>([]);
let captchaState = $state.raw<CommentCaptchaState | null>(null);
let showCaptcha = $state(false);
let pendingLikeAction = $state(false);
let captchaFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

const showLike = $derived(enableLike && (capability?.supportsLike ?? false));
const showReward = $derived(rewardItems.length > 0);
const showCard = $derived(showLike || showReward);
const rewardEmitterOptions = $derived(
	rewardItems.length === 2 ? rewardItems : rewardItems.slice(0, 1),
);

function clearCaptchaFeedbackTimer() {
	if (captchaFeedbackTimer) {
		clearTimeout(captchaFeedbackTimer);
		captchaFeedbackTimer = null;
	}
}

function clearCaptchaFeedback() {
	captchaPrompt = "";
	captchaError = "";
	clearCaptchaFeedbackTimer();
}

function setCaptchaPrompt(message: string) {
	captchaPrompt = message;
	captchaError = "";
	clearCaptchaFeedbackTimer();
	captchaFeedbackTimer = setTimeout(
		() => {
			captchaPrompt = "";
		},
		getAutoDismissMs(message, "info"),
	);
}

function setCaptchaError(message: string) {
	captchaError = message;
	clearCaptchaFeedbackTimer();
	captchaFeedbackTimer = setTimeout(
		() => {
			captchaError = "";
		},
		getAutoDismissMs(message, "error"),
	);
}

function updatePageFeedbackDebugHook() {
	if (!import.meta.env.DEV || typeof window === "undefined") {
		return;
	}

	const nextDebug = {
		...((window as FangYuanDebugWindow).__FANGYUAN_QINGYAN_DEBUG__ ?? {}),
		pageFeedback: {
			postKey,
			likeBusy,
			liked,
			likeCount,
			showCaptcha,
			pendingLikeAction,
			captchaState,
			captchaPrompt,
			captchaError,
			retryPendingAction: () => void handleLike(),
			refreshCaptcha: () => void handleRefreshCaptcha(),
		},
	};
	(window as FangYuanDebugWindow).__FANGYUAN_QINGYAN_DEBUG__ = nextDebug;
}

function buildLikeCaptchaPayload(): CommentCaptchaWriteInput | null {
	if (captchaState?.challenge?.mode !== "inline_value") {
		return null;
	}

	const challengeId = captchaState.challenge.metadata?.challengeId;
	const value = captchaValue.trim();
	if (!challengeId || !value) {
		return null;
	}

	return {
		challengeId,
		mode: "inline_value",
		value,
	};
}

onMount(() => {
	if (!qingyanClient) {
		loading = false;
		return;
	}

	void qingyanClient
		.fetchPostEngagementBootstrap({
			pageKey: postKey,
			pageTitle: postTitle,
			pageUrl: postUrl,
		})
		.then((payload) => {
			capability = {
				supportsLike: payload.pageFeedback.supportsLike,
			};
			likeCount = payload.pageFeedback.likeCount;
			liked = payload.pageFeedback.liked;
		})
		.catch(() => {
			showNotice({
				message: i18n(I18nKey.engagementLoadFailed),
				tone: "error",
				priority: "important",
				scope: pageScope,
				key: "engagement-bootstrap",
			});
		})
		.finally(() => {
			loading = false;
		});
});

async function handleLike() {
	if (!qingyanClient || !showLike || liked || likeBusy) {
		return;
	}

	if (pendingLikeAction && showCaptcha) {
		if (!buildLikeCaptchaPayload()) {
			setCaptchaError(i18n(I18nKey.commentsValidationCaptchaRequired));
			return;
		}
	} else if (captchaState?.required && !captchaState.verified) {
		showCaptcha = true;
		setCaptchaPrompt(i18n(I18nKey.commentsCaptchaRequiredTip));
		pendingLikeAction = true;
		return;
	}

	likeBusy = true;

	try {
		const nextState = await qingyanClient.likePage({
			pageKey: postKey,
			pageTitle: postTitle,
			pageUrl: postUrl,
			captcha: pendingLikeAction ? buildLikeCaptchaPayload() : null,
		});
		likeCount = nextState.likeCount;
		liked = nextState.liked;
		if (liked && pageScope === getPageNoticeScope()) {
			celebrating = true;
			celebrationTimer = setTimeout(() => {
				celebrating = false;
			}, 700);
		}
		showCaptcha = false;
		pendingLikeAction = false;
		captchaValue = "";
		clearCaptchaFeedback();
		captchaState = null;
	} catch (caughtError) {
		if (caughtError instanceof CommentCaptchaRequiredError) {
			captchaState = caughtError.state;
			showCaptcha = true;
			pendingLikeAction = true;
			captchaValue = "";
			setCaptchaPrompt(i18n(I18nKey.commentsCaptchaRequiredTip));
			return;
		}
		if (pendingLikeAction) {
			setCaptchaError(i18n(I18nKey.commentsCaptchaVerifyFailed));
		} else {
			showNotice({
				message: i18n(I18nKey.pageFeedbackLikeFailed),
				tone: "error",
				priority: "important",
				scope: pageScope,
				key: "page-like-failed",
			});
		}
	} finally {
		likeBusy = false;
	}
}

async function handleRefreshCaptcha() {
	if (!qingyanClient) {
		return;
	}

	captchaBusy = true;
	captchaError = "";

	try {
		captchaState = await qingyanClient.refreshCaptcha({
			pageKey: postKey,
			pageTitle: postTitle,
			pageUrl: postUrl,
		});
		captchaValue = "";
	} catch {
		setCaptchaError(i18n(I18nKey.commentsCaptchaRefreshFailed));
	} finally {
		captchaBusy = false;
	}
}

$effect(updatePageFeedbackDebugHook);

onDestroy(() => {
	if (celebrationTimer) clearTimeout(celebrationTimer);
	clearCaptchaFeedbackTimer();
	if (import.meta.env.DEV && typeof window !== "undefined") {
		const nextDebug = {
			...((window as FangYuanDebugWindow).__FANGYUAN_QINGYAN_DEBUG__ ?? {}),
		};
		delete nextDebug.pageFeedback;
		(window as FangYuanDebugWindow).__FANGYUAN_QINGYAN_DEBUG__ = nextDebug;
	}
});
</script>

{#if showCard}
	<section class="post-feedback-section onload-animation">
		<div class="post-feedback-endmark">
			<p class="post-feedback-mark-label">
				<span class="optical-status-dot" aria-hidden="true"></span>
				<span>{i18n(I18nKey.pageFeedbackRewardTitle)}</span>
			</p>
		</div>

		<div class="post-feedback-dock">
			{#if showLike}
				<div class="comment-captcha-popover-anchor post-like-anchor">
					<button
						type="button"
						class={["btn-card post-feedback-button post-like-button rounded-full border border-line-divider text-75", liked && "border-primary text-primary bg-btn-plain-bg-hover"]}
						data-liked={liked ? "true" : "false"}
						disabled={loading || likeBusy || liked}
						aria-pressed={liked}
						onclick={handleLike}
					>
						<svg class="post-feedback-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="10" width="4.2" height="10.5" rx="1.4" /><path d="M9.1 20.5V10l3.1-6.1a1.65 1.65 0 0 1 3.1 1.2L14.1 10h4.4a2.2 2.2 0 0 1 2.1 2.8l-1.5 5.7a2.7 2.7 0 0 1-2.6 2H9.1Z" /></svg>
						<span class="whitespace-nowrap">
							{liked ? i18n(I18nKey.pageFeedbackLiked) : i18n(I18nKey.pageFeedbackLike)}
							{" "}
							<span class={["post-like-count", celebrating && "post-like-count-bump"]}>{likeCount}</span>
						</span>
					</button>
					{#if celebrating}<span class="post-like-burst" aria-hidden="true">{#each confetti as particle, index}<i style={`--burst-x:${particle.x}px;--burst-y:${particle.y}px;--burst-angle:${particle.angle}deg;--burst-hue:${index * 30};`}></i>{/each}</span>{/if}

					{#if showCaptcha && captchaState}
						<div
							class="comment-captcha-popover-wrap comment-captcha-popover-wrap-end"
							data-page-feedback-captcha-target="like"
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
										autoFocusCaptchaInput={true}
										captchaState={captchaState}
										captchaBusy={captchaBusy}
										captchaError={captchaError}
										captchaPrompt={captchaPrompt}
										onRefreshCaptcha={handleRefreshCaptcha}
										onSubmitCaptcha={handleLike}
									/>
								</div>
							</div>
						</div>
					{/if}
				</div>
			{/if}

			{#if showLike && showReward}
				<span class="post-feedback-dock-sep" aria-hidden="true"></span>
			{/if}

			{#if showReward}
				<button
					bind:this={rewardTriggerEl}
					type="button"
					class="btn-card post-feedback-button reward-trigger rounded-full border border-line-divider text-75"
					data-open={rewardOpen ? "true" : "false"}
					aria-haspopup="dialog"
					onclick={() => (rewardOpen = !rewardOpen)}
				>
					<span
						class="reward-emitter-rim"
						data-layout={rewardEmitterOptions.length === 2 ? "dual" : "single"}
						aria-hidden="true"
					>
						{#each rewardEmitterOptions as option, index (option.id)}
							{const accent = $derived(resolveRewardAccent(option.id, option.name))}
							<span
								bind:this={rewardEmitterEls[index]}
								class="reward-emitter-eye"
								style={`--reward-eye-color:${accent.bright};--reward-eye-main:${accent.main};`}
							></span>
						{/each}
					</span>
					<svg class="post-feedback-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h12v5.5a5.5 5.5 0 0 1-5.5 5.5h-1A5.5 5.5 0 0 1 4 14.5V9ZM16 10h1.5a3 3 0 0 1 0 6H16M3 22h15M7 3v2M11 2v3M15 3v2" /></svg>
					<span class="whitespace-nowrap">{i18n(I18nKey.pageFeedbackReward)}</span>
				</button>
			{/if}
		</div>
	</section>

	<RewardModal
		open={rewardOpen}
		options={rewardItems}
		triggerEl={rewardTriggerEl}
		emitterEls={rewardEmitterEls}
		onClose={() => (rewardOpen = false)}
	/>
{/if}
