import SwupA11yPlugin from "@swup/a11y-plugin";
import SwupHeadPlugin from "@swup/head-plugin";
import SwupPreloadPlugin from "@swup/preload-plugin";
import SwupScriptsPlugin from "@swup/scripts-plugin";
import SwupScrollPlugin from "@swup/scroll-plugin";
import Swup from "swup";

/** 只加载实际启用的导航插件，保留 Astro 页面与 island 依赖的切页事件。 */
export function installSiteNavigation(): void {
	if (window.swup) return;
	const swup = new Swup({
		containers: ["main", "#toc"],
		// 避免将 Tailwind 的 transition-all 等通用类当成切页动画。
		animationSelector: '[class*="transition-swup-"]',
		plugins: [
			new SwupA11yPlugin(),
			new SwupPreloadPlugin({
				preloadHoveredLinks: true,
				preloadVisibleLinks: false,
			}),
			new SwupScrollPlugin(),
			new SwupHeadPlugin({ awaitAssets: true }),
			new SwupScriptsPlugin(),
		],
	});
	window.swup = swup;
	const dispatch = (name: string) => {
		document.dispatchEvent(new Event(name));
	};
	swup.hooks.before("content:replace", () => dispatch("astro:before-swap"));
	swup.hooks.on("content:replace", () => dispatch("astro:after-swap"));
	swup.hooks.on("page:view", () => dispatch("astro:page-load"));
}
