<script lang="ts">
import type { I18nKey as I18nKeyType } from "@i18n/i18nKey";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { type AutoDismissTone, getAutoDismissMs } from "@utils/browser/notice";
import { getPageNoticeScope, showNotice } from "@utils/browser/notifications";
import {
	type CommenterProfile,
	clearCommenterProfile,
	loadCommenterProfile,
	saveCommenterProfile,
} from "@utils/comments/commenter-profile";
import {
	DEFAULT_COMMENT_SORT_BY,
	normalizeCommentOffset,
} from "@utils/comments/options";
import {
	type CommentAuthorField,
	type CommentCapability,
	CommentCaptchaRequiredError,
	type CommentCaptchaState,
	type CommentCaptchaWriteInput,
	type CommentForm,
	type CommentSortBy,
	DEFAULT_COMMENT_INPUT_LIMITS,
} from "@utils/comments/provider";
import {
	countCommentsInTree,
	insertPendingComment,
	replaceCommentInTree,
} from "@utils/comments/tree";
import {
	applyPersistedViewerVotes,
	persistViewerVote,
} from "@utils/comments/vote-state";
import { getQingYanClient, QingYanApiError } from "@utils/qingyan/client";
import type {
	QingYanBootstrapViewer,
	QingYanClientConfig,
} from "@utils/qingyan/contracts";
import { onDestroy, onMount, tick } from "svelte";
import { fade } from "svelte/transition";
import type { CanonicalComment, CommentVoteChoice } from "@/types/comment";
import CommentComposer, {
	type CommentComposerSubmitDetail,
} from "./CommentComposer.svelte";
import CommentHeader from "./CommentHeader.svelte";
import CommentList from "./CommentList.svelte";

const contentTransitionDuration = 180;

type CaptchaTarget =
	{ kind: "composer" } | { kind: "comment"; commentId: string } | null;

type VoteConfirmTarget = {
	commentId: string;
	choice: CommentVoteChoice;
} | null;

type PendingCommentAction = {
	kind: "comment_submit";
};

type PendingVoteAction = {
	kind: "comment_vote";
	commentId: string;
	choice: CommentVoteChoice;
};

type PendingAction = PendingCommentAction | PendingVoteAction | null;

type FangYuanDebugWindow = Window & {
	__FANGYUAN_QINGYAN_DEBUG__?: Record<string, unknown>;
};

type Props = {
	postKey: string;
	postTitle?: string;
	postUrl?: string;
	rootLimit?: number;
	maxDepth?: number;
	qingyan?: QingYanClientConfig | null;
};

let {
	postKey,
	postTitle = "",
	postUrl = "",
	rootLimit = 5,
	maxDepth = 3,
	qingyan = null,
}: Props = $props();

const qingyanClient = $derived(getQingYanClient(qingyan));
const pageScope = getPageNoticeScope();

let capability = $state.raw<CommentCapability | null>(null);
let commentForm = $state.raw<CommentForm | null>(null);
let viewer = $state.raw<QingYanBootstrapViewer>({});
let commenterProfile = $state.raw<CommenterProfile | null>(null);
let comments = $state.raw<CanonicalComment[]>([]);
let loading = $state(true);
let submitting = $state(false);
let captchaBusy = $state(false);
let captchaError = $state("");
let captchaPrompt = $state("");
let activeReplyParentId = $state<string | null>(null);
let captchaState = $state.raw<CommentCaptchaState | null>(null);
let activeCaptchaTarget = $state.raw<CaptchaTarget>(null);
let currentSortBy = $state<CommentSortBy>(DEFAULT_COMMENT_SORT_BY);
let currentOffset = $state(0);
let totalRootCount = $state(0);
let captchaFeedbackTimer: ReturnType<typeof setTimeout> | null = null;
let refreshBeamTimer: ReturnType<typeof setTimeout> | null = null;
let voteBusyCommentId = $state<string | null>(null);
let pendingVoteTarget = $state.raw<VoteConfirmTarget>(null);
let pendingAction = $state.raw<PendingAction>(null);
let captchaValue = $state("");
let pendingSortBy = $state<CommentSortBy | null>(null);
let isRefreshingList = $state(false);
let showSlowRefreshBeam = $state(false);
let threadRevision = $state(0);
const defaultAllowedFields: CommentAuthorField[] = [
	"nickname",
	"email",
	"website",
];
const defaultRequiredFields: CommentAuthorField[] = ["nickname", "email"];

const pageSize = $derived(Math.max(1, rootLimit));
const currentPage = $derived(
	totalRootCount === 0 ? 1 : Math.floor(currentOffset / pageSize) + 1,
);
const totalPages = $derived(Math.max(1, Math.ceil(totalRootCount / pageSize)));
const hasPreviousPage = $derived(currentOffset > 0);
const hasNextPage = $derived(currentOffset + pageSize < totalRootCount);
const activeCaptchaCommentId = $derived(
	activeCaptchaTarget?.kind === "comment"
		? activeCaptchaTarget.commentId
		: null,
);
const activeCaptchaVoteChoice = $derived(
	activeCaptchaTarget?.kind === "comment" &&
		pendingAction?.kind === "comment_vote" &&
		pendingAction.commentId === activeCaptchaTarget.commentId
		? pendingAction.choice
		: null,
);
const activeVoteConfirmCommentId = $derived(
	pendingVoteTarget?.commentId ?? null,
);
const pendingVoteChoice = $derived(pendingVoteTarget?.choice ?? null);
const supportsVote = $derived(capability?.supportsVote ?? false);
const supportsCaptcha = $derived(capability?.supportsCaptcha ?? false);
const supportsReplyEmailNotification = $derived(
	capability?.supportsReplyEmailNotification ?? false,
);
const replyEmailNotificationDefaultChecked = $derived(
	capability?.replyEmailNotificationDefaultChecked ?? false,
);
const verifiedAuthor = $derived(viewer.verifiedAuthor ?? null);
const usingVerifiedAuthor = $derived(Boolean(verifiedAuthor));
const allowedFields = $derived(commentForm?.allow ?? defaultAllowedFields);
const inputLimits = $derived(
	commentForm?.limits ?? DEFAULT_COMMENT_INPUT_LIMITS,
);
const requiredFields = $derived(
	usingVerifiedAuthor ? [] : (commentForm?.require ?? defaultRequiredFields),
);
const showComposerCaptcha = $derived(
	supportsCaptcha &&
		activeCaptchaTarget?.kind === "composer" &&
		Boolean(captchaState?.required),
);
const displaySortBy = $derived(pendingSortBy ?? currentSortBy);
const showCommentInitialSkeleton = $derived(
	loading && comments.length === 0 && !capability,
);
const showCommentEmptyState = $derived(
	comments.length === 0 && capability?.enabled,
);
const showCommentSection = $derived(loading || capability?.enabled === true);
const submitBlockedByCaptcha = $derived(
	pendingAction?.kind === "comment_submit" && showComposerCaptcha,
);
const activeReplyTarget = $derived.by(() => {
	if (!activeReplyParentId) return null;
	const author = getCommentById(comments, activeReplyParentId)?.author;
	return author
		? { authorName: author.name, avatarUrl: author.avatarUrl }
		: null;
});

function logCommentError(context: string, error: unknown) {
	console.error(`[comments] ${context}`, error);
}

function clearCaptchaFeedbackTimer() {
	if (captchaFeedbackTimer) {
		clearTimeout(captchaFeedbackTimer);
		captchaFeedbackTimer = null;
	}
}

function showActionNotice(
	message: string,
	tone: AutoDismissTone,
	key = `comment-result:${tone}`,
) {
	showNotice({
		message,
		tone,
		priority: tone === "error" ? "important" : "normal",
		scope: pageScope,
		key,
	});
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

function clearVoteTransientState() {
	pendingVoteTarget = null;
}

function resetCaptchaFlow() {
	pendingAction = null;
	activeCaptchaTarget = null;
	captchaState = null;
	captchaValue = "";
	clearCaptchaFeedback();
}

function updateCommentDebugHook() {
	if (!import.meta.env.DEV || typeof window === "undefined") {
		return;
	}

	const nextDebug = {
		...((window as FangYuanDebugWindow).__FANGYUAN_QINGYAN_DEBUG__ ?? {}),
		comments: {
			postKey,
			activeCaptchaTarget,
			activeCaptchaVoteChoice,
			pendingAction,
			captchaState,
			captchaPrompt,
			captchaError,
			viewer,
			retryPendingAction: () => void handleSubmitCaptchaAction(),
			refreshCaptcha: () => void handleRefreshCaptcha(),
		},
	};
	(window as FangYuanDebugWindow).__FANGYUAN_QINGYAN_DEBUG__ = nextDebug;
}

function buildCaptchaWriteInput(): CommentCaptchaWriteInput | null {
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

function handleCancelVoteConfirm() {
	pendingVoteTarget = null;
}

function toCommentErrorMessage(
	error: unknown,
	fallbackKey: I18nKeyType,
): string {
	if (!(error instanceof Error)) {
		return i18n(fallbackKey);
	}

	if (error instanceof QingYanApiError) {
		const message = error.message.trim();
		const normalizedMessage = message.toLowerCase();
		if (
			!message ||
			normalizedMessage.includes("failed to fetch") ||
			error.status === null ||
			error.status >= 500
		) {
			return i18n(fallbackKey);
		}

		return message;
	}

	return i18n(fallbackKey);
}

function getCaptchaTargetSelector(target: CaptchaTarget): string | null {
	if (!target) {
		return null;
	}

	return target.kind === "composer"
		? '[data-comment-captcha-target="composer"]'
		: `[data-comment-captcha-target="${target.commentId}"]`;
}

async function revealCaptchaTarget(target: CaptchaTarget) {
	await tick();
	const selector = getCaptchaTargetSelector(target);
	if (!selector) {
		return;
	}

	const targetElement = document.querySelector<HTMLElement>(selector);
	targetElement?.scrollIntoView({
		behavior: "smooth",
		block: "center",
	});
}

function applyBootstrap(
	payload: Awaited<
		ReturnType<
			NonNullable<typeof qingyanClient>["fetchPostEngagementBootstrap"]
		>
	>,
) {
	capability = payload.capability;
	commentForm = payload.commentForm;
	viewer = payload.viewer;
	commenterProfile =
		qingyan && !payload.viewer.verifiedAuthor
			? loadCommenterProfile(qingyan.siteKey, payload.commentForm.allow)
			: null;
	comments = applyPersistedViewerVotes(postKey, payload.comments);
	currentSortBy = payload.pagination.sortBy;
	currentOffset = payload.pagination.offset;
	totalRootCount = payload.pagination.rootCount;
	captchaState = payload.captcha;
}

async function promptForCaptcha(
	nextState: CommentCaptchaState | null,
	target: CaptchaTarget,
) {
	if (!supportsCaptcha) {
		return;
	}

	try {
		activeCaptchaTarget = target;
		captchaValue = "";
		captchaState =
			nextState ??
			(qingyanClient
				? await qingyanClient.refreshCaptcha({
						pageKey: postKey,
						pageTitle: postTitle,
						pageUrl: postUrl,
					})
				: null);
		setCaptchaPrompt(i18n(I18nKey.commentsCaptchaRequiredTip));
		await revealCaptchaTarget(target);
	} catch (error) {
		logCommentError("prepare captcha prompt failed", error);
		const message = toCommentErrorMessage(
			error,
			I18nKey.commentsCaptchaRefreshFailed,
		);
		if (captchaState) setCaptchaError(message);
		else showActionNotice(message, "error", "captcha-prepare");
	}
}

async function loadInitialState() {
	loading = true;

	try {
		if (!qingyanClient) {
			capability = null;
			commentForm = null;
			viewer = {};
			commenterProfile = null;
			comments = [];
			captchaState = null;
			return;
		}

		const bootstrap = await qingyanClient.fetchPostEngagementBootstrap({
			pageKey: postKey,
			pageTitle: postTitle,
			pageUrl: postUrl,
		});
		applyBootstrap(bootstrap);
		activeCaptchaTarget = null;
		clearCaptchaFeedback();
		if (!bootstrap.capability.enabled) {
			comments = [];
			totalRootCount = 0;
			captchaState = null;
			activeCaptchaTarget = null;
			clearCaptchaFeedback();
		}
	} catch (error) {
		logCommentError("load comments failed", error);
		showActionNotice(
			i18n(I18nKey.engagementLoadFailed),
			"error",
			"engagement-bootstrap",
		);
	} finally {
		loading = false;
	}
}

function clearRefreshBeamTimer() {
	if (!refreshBeamTimer) {
		return;
	}
	clearTimeout(refreshBeamTimer);
	refreshBeamTimer = null;
}

async function loadComments(nextOptions?: {
	sortBy?: CommentSortBy;
	offset?: number;
}) {
	const hasExistingComments = comments.length > 0;
	loading = true;
	clearRefreshBeamTimer();
	isRefreshingList = hasExistingComments;
	showSlowRefreshBeam = false;
	if (hasExistingComments) {
		refreshBeamTimer = setTimeout(() => {
			showSlowRefreshBeam = true;
		}, 140);
	}

	try {
		if (!qingyanClient) {
			capability = null;
			commentForm = null;
			viewer = {};
			commenterProfile = null;
			comments = [];
			captchaState = null;
			return;
		}

		const nextSortBy = nextOptions?.sortBy ?? currentSortBy;
		const nextOffset = normalizeCommentOffset(
			nextOptions?.offset ?? currentOffset,
		);
		const threadPage = await qingyanClient.fetchCommentThread({
			pageKey: postKey,
			pageTitle: postTitle,
			pageUrl: postUrl,
			sortBy: nextSortBy,
			limit: pageSize,
			offset: nextOffset,
		});

		currentSortBy = threadPage.pagination.sortBy;
		currentOffset = threadPage.pagination.offset;
		totalRootCount = threadPage.pagination.rootCount;
		comments = applyPersistedViewerVotes(postKey, threadPage.comments);
		if (hasExistingComments) {
			threadRevision += 1;
		}
	} catch (error) {
		logCommentError("load comments failed", error);
		showActionNotice(
			i18n(I18nKey.commentsLoadFailed),
			"error",
			"comments-load",
		);
	} finally {
		clearRefreshBeamTimer();
		isRefreshingList = false;
		showSlowRefreshBeam = false;
		loading = false;
	}
}

function handleReply(commentId: string) {
	activeReplyParentId = activeReplyParentId === commentId ? null : commentId;
	clearVoteTransientState();
}

function handleCancelReply() {
	activeReplyParentId = null;
	clearVoteTransientState();
}

async function handleRefreshCaptcha() {
	captchaBusy = true;
	captchaError = "";

	try {
		if (!qingyanClient || !supportsCaptcha) {
			return;
		}

		captchaState = await qingyanClient.refreshCaptcha({
			pageKey: postKey,
			pageTitle: postTitle,
			pageUrl: postUrl,
		});
		captchaValue = "";
	} catch (error) {
		logCommentError("refresh captcha failed", error);
		setCaptchaError(
			toCommentErrorMessage(error, I18nKey.commentsCaptchaRefreshFailed),
		);
	} finally {
		captchaBusy = false;
	}
}

async function handleSubmitCaptchaAction() {
	if (
		pendingAction?.kind === "comment_vote" &&
		pendingAction.commentId &&
		pendingAction.choice
	) {
		await submitVote(pendingAction.commentId, pendingAction.choice);
	}
}

$effect(updateCommentDebugHook);

async function handleSortChange(sortBy: CommentSortBy) {
	if (sortBy === currentSortBy || pendingSortBy === sortBy) {
		return;
	}

	activeReplyParentId = null;
	resetCaptchaFlow();
	clearVoteTransientState();
	pendingSortBy = sortBy;
	try {
		await loadComments({
			sortBy,
			offset: 0,
		});
	} finally {
		pendingSortBy = null;
	}
}

async function handlePageChange(offset: number) {
	const nextOffset = normalizeCommentOffset(offset);
	if (nextOffset === currentOffset) {
		return;
	}

	activeReplyParentId = null;
	resetCaptchaFlow();
	clearVoteTransientState();
	await loadComments({ offset: nextOffset });
}

function getCommentById(
	items: CanonicalComment[],
	commentId: string,
): CanonicalComment | null {
	for (const comment of items) {
		if (comment.id === commentId) {
			return comment;
		}

		const childMatch = getCommentById(comment.children, commentId);
		if (childMatch) {
			return childMatch;
		}
	}

	return null;
}

function requestVoteConfirm(commentId: string, choice: CommentVoteChoice) {
	activeCaptchaTarget = null;
	clearCaptchaFeedback();
	clearVoteTransientState();
	pendingVoteTarget = { commentId, choice };
}

async function handleSubmit(
	detail: CommentComposerSubmitDetail,
): Promise<boolean> {
	submitting = true;
	clearVoteTransientState();

	try {
		if (!qingyanClient) {
			return false;
		}

		if (submitBlockedByCaptcha && !buildCaptchaWriteInput()) {
			setCaptchaError(i18n(I18nKey.commentsValidationCaptchaRequired));
			await revealCaptchaTarget({ kind: "composer" });
			return false;
		}

		const result = await qingyanClient.createComment({
			postKey,
			postTitle,
			pageUrl: postUrl,
			parentId: activeReplyParentId,
			author: {
				name: verifiedAuthor?.displayName ?? detail.authorName,
				email: detail.authorEmail,
				website: detail.authorWebsite || null,
			},
			content: detail.content,
			captcha: submitBlockedByCaptcha ? buildCaptchaWriteInput() : null,
			notifyOnReply: detail.notifyOnReply,
		});

		comments = insertPendingComment(comments, result.createdComment);
		if (!verifiedAuthor && qingyan) {
			if (detail.rememberProfile) {
				saveCommenterProfile(
					qingyan.siteKey,
					{
						authorName: detail.authorName,
						authorEmail: detail.authorEmail,
						authorWebsite: detail.authorWebsite,
					},
					allowedFields,
				);
				commenterProfile = loadCommenterProfile(qingyan.siteKey, allowedFields);
			} else {
				clearCommenterProfile(qingyan.siteKey);
				commenterProfile = null;
			}
		}
		totalRootCount = result.thread.rootCommentCount;
		activeReplyParentId = null;
		qingyanClient.invalidateBootstrap(postKey);
		resetCaptchaFlow();
		showActionNotice(
			result.comment.status === "approved"
				? i18n(I18nKey.commentsSubmitSuccess)
				: i18n(I18nKey.commentsModerationNotice),
			"success",
		);
		return true;
	} catch (error) {
		if (error instanceof CommentCaptchaRequiredError) {
			pendingAction = { kind: "comment_submit" };
			await promptForCaptcha(error.state, { kind: "composer" });
		} else {
			const message = toCommentErrorMessage(
				error,
				I18nKey.commentsSubmitFailed,
			);
			if (submitBlockedByCaptcha) {
				setCaptchaError(message);
				await revealCaptchaTarget({ kind: "composer" });
			} else {
				logCommentError("submit comment failed", error);
				showActionNotice(message, "error");
			}
		}
		return false;
	} finally {
		submitting = false;
	}
}

async function submitVote(commentId: string, choice: CommentVoteChoice) {
	if (!qingyanClient || !capability?.supportsVote || voteBusyCommentId) {
		return;
	}

	const previousComment = getCommentById(comments, commentId);
	if (!previousComment || previousComment.viewerVote) {
		return;
	}

	const isRetryingCaptchaVote =
		pendingAction?.kind === "comment_vote" &&
		pendingAction.commentId === commentId &&
		pendingAction.choice === choice;
	if (isRetryingCaptchaVote && !buildCaptchaWriteInput()) {
		setCaptchaError(i18n(I18nKey.commentsValidationCaptchaRequired));
		await revealCaptchaTarget({ kind: "comment", commentId });
		return;
	}

	voteBusyCommentId = commentId;
	pendingVoteTarget = null;

	try {
		const updatedVote = await qingyanClient.voteComment({
			pageKey: postKey,
			pageTitle: postTitle,
			pageUrl: postUrl,
			commentId,
			choice,
			captcha: isRetryingCaptchaVote ? buildCaptchaWriteInput() : null,
		});
		comments = replaceCommentInTree(comments, {
			...previousComment,
			voteUp: updatedVote.voteUp,
			voteDown: updatedVote.voteDown,
			viewerVote: updatedVote.viewerVote ?? choice,
		});
		persistViewerVote(postKey, commentId, updatedVote.viewerVote ?? choice);
		qingyanClient.invalidateBootstrap(postKey);
		resetCaptchaFlow();
	} catch (error) {
		if (error instanceof CommentCaptchaRequiredError) {
			pendingAction = {
				kind: "comment_vote",
				commentId,
				choice,
			};
			await promptForCaptcha(error.state, {
				kind: "comment",
				commentId,
			});
		} else {
			const message = toCommentErrorMessage(error, I18nKey.commentsVoteFailed);
			if (isRetryingCaptchaVote) {
				setCaptchaError(message);
				await revealCaptchaTarget({ kind: "comment", commentId });
			} else {
				logCommentError("vote comment failed", error);
				showActionNotice(message, "error", `comment-vote:${commentId}`);
			}
		}
	} finally {
		voteBusyCommentId = null;
	}
}

async function handleVote(commentId: string, choice: CommentVoteChoice) {
	if (!qingyanClient || !capability?.supportsVote || voteBusyCommentId) {
		return;
	}

	const previousComment = getCommentById(comments, commentId);
	if (!previousComment || previousComment.viewerVote) {
		return;
	}

	if (
		pendingAction?.kind === "comment_vote" &&
		pendingAction.commentId === commentId &&
		pendingAction.choice === choice
	) {
		await submitVote(commentId, choice);
		return;
	}

	if (pendingAction) {
		await revealCaptchaTarget(activeCaptchaTarget);
		return;
	}

	requestVoteConfirm(commentId, choice);
}

async function handleConfirmVote(commentId: string, choice: CommentVoteChoice) {
	if (
		pendingVoteTarget?.commentId !== commentId ||
		pendingVoteTarget.choice !== choice
	) {
		return;
	}

	await submitVote(commentId, choice);
}

onMount(() => {
	void loadInitialState();
});

onDestroy(() => {
	clearCaptchaFeedbackTimer();
	clearRefreshBeamTimer();
	if (import.meta.env.DEV && typeof window !== "undefined") {
		const nextDebug = {
			...((window as FangYuanDebugWindow).__FANGYUAN_QINGYAN_DEBUG__ ?? {}),
		};
		delete nextDebug.comments;
		(window as FangYuanDebugWindow).__FANGYUAN_QINGYAN_DEBUG__ = nextDebug;
	}
});
</script>

{#if showCommentSection}
	<section
		class="card-base panel-edge mt-4 px-6 md:px-9 pt-6 pb-6 relative w-full"
		data-post-title={postTitle}
	>
		<CommentHeader count={countCommentsInTree(comments)} loading={loading}>
			{#snippet actions()}
				{#if capability?.enabled}
					<div
						class="comment-sort-segmented optical-chip-static inline-grid grid-cols-2 rounded-lg text-xs"
						data-active-index={displaySortBy === "date_asc" ? "1" : "0"}
					>
						<span class="comment-sort-thumb" aria-hidden="true"></span>
						<button
							type="button"
							class={["comment-sort-tab", displaySortBy === "date_desc" ? "comment-sort-tab-active" : "comment-sort-tab-idle"]}
							disabled={currentSortBy === "date_desc"}
							aria-pressed={currentSortBy === "date_desc"}
							onclick={() => void handleSortChange("date_desc")}
						>
							{i18n(I18nKey.commentsSortNewest)}
						</button>
						<button
							type="button"
							class={["comment-sort-tab", displaySortBy === "date_asc" ? "comment-sort-tab-active" : "comment-sort-tab-idle"]}
							disabled={currentSortBy === "date_asc"}
							aria-pressed={currentSortBy === "date_asc"}
							onclick={() => void handleSortChange("date_asc")}
						>
							{i18n(I18nKey.commentsSortOldest)}
						</button>
					</div>
				{/if}
			{/snippet}
		</CommentHeader>

		<div class="optical-hairline mb-5" aria-hidden="true"></div>

		<div
			class="comments-content-shell space-y-5"
			aria-busy={loading}
		>
			<CommentComposer
				showCaptcha={showComposerCaptcha}
				allowedFields={allowedFields}
				inputLimits={inputLimits}
				requiredFields={requiredFields}
				verifiedAuthor={verifiedAuthor}
				supportsReplyEmailNotification={supportsReplyEmailNotification}
				replyEmailNotificationDefaultChecked={replyEmailNotificationDefaultChecked}
				initialProfile={commenterProfile}
				captchaState={captchaState}
				captchaBusy={captchaBusy}
				bind:captchaValue
				captchaError={captchaError}
				captchaPrompt={captchaPrompt}
				replyParentId={activeReplyParentId}
				replyTarget={activeReplyTarget}
				submitting={submitting}
				onSubmit={handleSubmit}
				onCancelReply={handleCancelReply}
				onRefreshCaptcha={handleRefreshCaptcha}
			/>

			{#if showCommentInitialSkeleton}
				<div
					class="comment-thread-skeleton"
					in:fade={{ duration: contentTransitionDuration }}
					out:fade={{ duration: contentTransitionDuration }}
				></div>
			{:else if comments.length > 0}
				<div
					class={["comments-content-stack", isRefreshingList && "comments-content-updating"]}
					in:fade={{ duration: contentTransitionDuration }}
					out:fade={{ duration: contentTransitionDuration }}
				>
					{#if showSlowRefreshBeam}
						<div class="comment-refresh-beam" aria-hidden="true"></div>
					{/if}

					{#key threadRevision}
						<div class="comment-stream-frame">
							<CommentList
								comments={comments}
								activeReplyParentId={activeReplyParentId}
								activeCaptchaCommentId={activeCaptchaCommentId}
								activeCaptchaVoteChoice={activeCaptchaVoteChoice}
								activeVoteConfirmCommentId={activeVoteConfirmCommentId}
								maxDepth={maxDepth}
								supportsVote={supportsVote}
								voteBusy={Boolean(voteBusyCommentId)}
								pendingVoteChoice={pendingVoteChoice}
								captchaState={captchaState}
								captchaBusy={captchaBusy}
								bind:captchaValue
								captchaError={captchaError}
								captchaPrompt={captchaPrompt}
								onVote={handleVote}
								onConfirmVote={handleConfirmVote}
								onCancelVoteConfirm={handleCancelVoteConfirm}
								onReply={handleReply}
								onRefreshCaptcha={handleRefreshCaptcha}
								onSubmitCaptcha={handleSubmitCaptchaAction}
							/>
						</div>
					{/key}

					{#if totalRootCount > pageSize}
						<div class="optical-hairline mt-2 mb-4" aria-hidden="true"></div>
						<div class="flex flex-wrap items-center justify-between gap-3 text-xs">
							<span class="tabular-nums text-muted">
								{i18n(I18nKey.commentsPaginationStatus)} {currentPage} / {totalPages}
							</span>
							<div class="inline-flex items-center gap-1.5">
								<button
									type="button"
									class="comment-action disabled:pointer-events-none disabled:opacity-40"
									disabled={!hasPreviousPage}
									onclick={() => void handlePageChange(currentOffset - pageSize)}
								>
									{i18n(I18nKey.commentsPaginationPrevious)}
								</button>
								<button
									type="button"
									class="comment-action optical-chip-static disabled:pointer-events-none disabled:opacity-40"
									disabled={!hasNextPage}
									onclick={() => void handlePageChange(currentOffset + pageSize)}
								>
									{i18n(I18nKey.commentsPaginationNext)}
								</button>
							</div>
						</div>
					{/if}
				</div>
			{:else if showCommentEmptyState}
				<div
					class="comment-empty-state"
					in:fade={{ duration: contentTransitionDuration }}
					out:fade={{ duration: contentTransitionDuration }}
				>
					<div class="optical-chip-static w-10 h-10 mx-auto rounded-xl grid place-items-center text-accent-solid" aria-hidden="true">
						<svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
							<path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1L3 21l1.5-5.3A8.5 8.5 0 1 1 21 12Z" />
							<path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
						</svg>
					</div>
					<p class="text-xs font-medium text-muted">{i18n(I18nKey.commentsEmpty)}</p>
				</div>
			{/if}
		</div>
	</section>
{/if}
