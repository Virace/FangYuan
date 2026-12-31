<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { url } from "@utils/permalink/urls.ts";
import { onMount } from "svelte";
import type { SearchResult } from "@/global";

let { searchLabel }: { searchLabel: string } = $props();
let keyword = $state("");
let isOpen = $state(false);
let result = $state.raw<SearchResult[]>([]);
let status = $state<"loading" | "done" | "failed">("loading");
let query = $derived(keyword.trim());
let desktopInput: HTMLInputElement;
let mobileToggle: HTMLButtonElement;
let searchGeneration = 0;

const fakeResult: SearchResult[] = [
	{
		url: url("/"),
		meta: {
			title: "This Is a Fake Search Result",
		},
		excerpt:
			"Because the search cannot work in the <mark>dev</mark> environment.",
	},
	{
		url: url("/"),
		meta: {
			title: "If You Want to Test the Search",
		},
		excerpt:
			"Try running <mark>aube run build && aube run preview</mark> instead.",
	},
];

function splitExcerpt(excerpt: string) {
	// 只还原 Pagefind 添加的高亮标记，其余摘要按文本渲染。
	return excerpt
		.split(/<mark>(.*?)<\/mark>/gs)
		.map((text) => text.replaceAll("&lt;", "<").replaceAll("&gt;", ">"));
}

function closePanel() {
	isOpen = false;
	searchGeneration++;
}

async function search() {
	const generation = ++searchGeneration;
	result = [];
	if (!isOpen || !query) return;

	if (import.meta.env.DEV) {
		result = fakeResult;
		status = "done";
		return;
	}
	if (!window.pagefind) {
		status = "failed";
		return;
	}

	status = "loading";
	try {
		const response = await window.pagefind.search(query);
		if (generation !== searchGeneration) return;
		const matches = await Promise.all(
			response.results.map((item) => item.data()),
		);
		// 读取摘要期间可能已经换词、关闭面板或切页。
		if (generation !== searchGeneration) return;
		result = matches;
		status = "done";
	} catch {
		if (generation === searchGeneration) status = "failed";
	}
}

function updateKeyword(value: string, desktop: boolean) {
	keyword = value;
	isOpen = !desktop || Boolean(query);
	void search();
}

function togglePanel() {
	if (isOpen) {
		closePanel();
	} else {
		updateKeyword(keyword, false);
	}
}

onMount(() => {
	const controller = new AbortController();
	const options = { signal: controller.signal };
	document.addEventListener(
		"pagefindready",
		() => {
			if (isOpen) void search();
		},
		options,
	);
	document.addEventListener("swup:visit:start", closePanel, options);
	document.addEventListener(
		"click",
		(event) => {
			if (!isOpen || !(event.target instanceof Element)) return;
			if (
				!event.target.closest("#search-panel, #search-bar, #search-switch") ||
				event.target.closest("#search-panel a")
			)
				closePanel();
		},
		options,
	);
	document.addEventListener(
		"keydown",
		(event) => {
			if (!isOpen || event.key !== "Escape") return;
			if (document.activeElement?.closest("#search-panel")) {
				(mobileToggle.offsetWidth ? mobileToggle : desktopInput).focus();
			}
			closePanel();
		},
		options,
	);
	return () => {
		controller.abort();
		closePanel();
	};
});
</script>

<!-- search bar for desktop view -->
<div id="search-bar" class="search-field-shell relative hidden lg:flex items-center h-11 mr-2 rounded-lg">
    <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true" class="absolute text-xl pointer-events-none ml-3 transition my-auto text-30"><path fill="currentColor" d="m19.6 21l-6.3-6.3q-.75.6-1.725.95T9.5 16q-2.725 0-4.612-1.888T3 9.5t1.888-4.612T9.5 3t4.613 1.888T16 9.5q0 1.1-.35 2.075T14.7 13.3l6.3 6.3zM9.5 14q1.875 0 3.188-1.312T14 9.5t-1.312-3.187T9.5 5T6.313 6.313T5 9.5t1.313 3.188T9.5 14"/></svg>
    <input
           aria-label={searchLabel}
           placeholder={searchLabel}
           aria-controls="search-panel"
           bind:this={desktopInput}
           value={keyword}
           oninput={(event) => updateKeyword(event.currentTarget.value, true)}
           onfocus={() => updateKeyword(keyword, true)}
           class={["search-field-input pl-10 text-sm h-full w-40 active:w-60 focus:w-60 placeholder:text-black/25 dark:placeholder:text-white/25", keyword ? "pr-8" : "pr-3"]}
    />
    {#if keyword}
        <button type="button" onclick={() => updateKeyword("", true)} aria-label={i18n(I18nKey.searchClear)} class="search-clear-btn right-2">
            <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true" class="text-sm"><path fill="currentColor" d="m12 13.4l-4.9 4.9q-.275.275-.7.275t-.7-.275t-.275-.7t.275-.7l4.9-4.9l-4.9-4.9q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275l4.9 4.9l4.9-4.9q.275-.275.7-.275t.7.275t.275.7t-.275.7L13.4 12l4.9 4.9q.275.275.275.7t-.275.7t-.7.275t-.7-.275z"/></svg>
        </button>
    {/if}
</div>

<!-- toggle btn for phone/tablet view -->
<button type="button" bind:this={mobileToggle} onclick={togglePanel} aria-label="Search Panel" id="search-switch"
        aria-expanded={isOpen} aria-controls="search-panel"
        class="btn-plain scale-animation lg:hidden! rounded-lg w-11 h-11 active:scale-90">
    <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true" class="text-xl"><path fill="currentColor" d="m19.6 21l-6.3-6.3q-.75.6-1.725.95T9.5 16q-2.725 0-4.612-1.888T3 9.5t1.888-4.612T9.5 3t4.613 1.888T16 9.5q0 1.1-.35 2.075T14.7 13.3l6.3 6.3zM9.5 14q1.875 0 3.188-1.312T14 9.5t-1.312-3.187T9.5 5T6.313 6.313T5 9.5t1.313 3.188T9.5 14"/></svg>
</button>

<!-- search panel -->
<div id="search-panel" inert={!isOpen}
     class={["search-panel-shell float-panel absolute rounded-2xl p-2", { "float-panel-closed": !isOpen }]}>

    <!-- search bar inside panel for phone/tablet -->
    <div id="search-bar-inside" class="search-field-shell flex relative lg:hidden items-center h-11 rounded-xl">
        <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true" class="absolute text-xl pointer-events-none ml-3 transition my-auto text-30"><path fill="currentColor" d="m19.6 21l-6.3-6.3q-.75.6-1.725.95T9.5 16q-2.725 0-4.612-1.888T3 9.5t1.888-4.612T9.5 3t4.613 1.888T16 9.5q0 1.1-.35 2.075T14.7 13.3l6.3 6.3zM9.5 14q1.875 0 3.188-1.312T14 9.5t-1.312-3.187T9.5 5T6.313 6.313T5 9.5t1.313 3.188T9.5 14"/></svg>
        <input
               aria-label={searchLabel}
               placeholder={searchLabel}
               value={keyword}
               oninput={(event) => updateKeyword(event.currentTarget.value, false)}
               class={["search-field-input pl-10 absolute inset-0 w-full text-sm placeholder:text-black/25 dark:placeholder:text-white/25", keyword ? "pr-9" : "pr-3"]}
        />
        {#if keyword}
            <button type="button" onclick={() => updateKeyword("", false)} aria-label={i18n(I18nKey.searchClear)} class="search-clear-btn right-2.5">
                <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true" class="text-sm"><path fill="currentColor" d="m12 13.4l-4.9 4.9q-.275.275-.7.275t-.7-.275t-.275-.7t.275-.7l4.9-4.9l-4.9-4.9q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275l4.9 4.9l4.9-4.9q.275-.275.7-.275t.7.275t.275.7t-.275.7L13.4 12l4.9 4.9q.275.275.275.7t-.275.7t-.7.275t-.7-.275z"/></svg>
            </button>
        {/if}
    </div>

    {#if query}
        <div class="flex items-center justify-between px-2.5 pt-2 lg:pt-1 pb-1.5" aria-hidden="true">
            <div class="flex items-center gap-2 text-xs font-semibold text-75">
                <span class="optical-panel-beam" aria-hidden="true"></span>
                <span>{searchLabel}</span>
            </div>
            <div class="flex items-center gap-1.5">
                <span class="optical-chip-static px-1.5 py-0.5 rounded text-xs tabular-nums font-medium text-accent-foreground">
                    {result.length}
                </span>
                <kbd class="hidden lg:inline-flex optical-chip-static px-1.5 py-0.5 rounded text-xs font-mono text-muted">ESC</kbd>
            </div>
        </div>
        <div class="optical-hairline mb-1" aria-hidden="true"></div>
    {/if}

    <!-- search results -->
    {#if result.length > 0}
        {#each result as item, index}
            {#if index > 0}
                <div class="optical-hairline mx-2 my-0.5" aria-hidden="true"></div>
            {/if}
            <a href={item.url}
               class="optical-menu-item optical-search-result group flex items-center justify-between gap-3 rounded-xl pl-4 pr-3 py-2.5">
                <div class="min-w-0">
                    <div class="transition text-[0.94rem] font-bold leading-snug text-90 group-hover:text-accent-foreground truncate">
                        {item.meta.title}
                    </div>
                    <div class="transition text-xs leading-5 text-muted mt-0.5 line-clamp-2">
                        {#each splitExcerpt(item.excerpt) as text, part}
                            {#if part % 2}<mark>{text}</mark>{:else}{text}{/if}
                        {/each}
                    </div>
                </div>
                <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true" class="transition text-lg shrink-0 text-muted group-hover:text-accent-solid group-hover:translate-x-0.5"><path fill="currentColor" d="M12.6 12L8.7 8.1q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275l4.6 4.6q.15.15.213.325t.062.375t-.062.375t-.213.325l-4.6 4.6q-.275.275-.7.275t-.7-.275t-.275-.7t.275-.7z"/></svg>
            </a>
        {/each}
    {:else if query && status === "failed"}
        <div role="status" class="py-6 px-4 text-center text-xs text-muted">{i18n(I18nKey.searchUnavailable)}</div>
    {:else if query && status === "done"}
        <div class="py-6 px-4 text-center space-y-1.5">
            <div class="optical-chip-static w-9 h-9 mx-auto rounded-xl grid place-items-center text-accent-solid">
                <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden="true" class="text-lg"><path fill="currentColor" d="m19.6 21l-6.3-6.3q-.75.6-1.725.95T9.5 16q-2.725 0-4.612-1.888T3 9.5t1.888-4.612T9.5 3t4.613 1.888T16 9.5q0 1.1-.35 2.075T14.7 13.3l6.3 6.3zM9.5 14q1.875 0 3.188-1.312T14 9.5t-1.312-3.187T9.5 5T6.313 6.313T5 9.5t1.313 3.188T9.5 14"/></svg>
            </div>
            <div class="text-xs font-semibold text-75">{i18n(I18nKey.searchEmpty)}</div>
            <div class="text-xs text-muted">{i18n(I18nKey.searchEmptyHint)}</div>
        </div>
    {/if}
</div>
