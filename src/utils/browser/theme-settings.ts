import {
	AUTO_MODE,
	DARK_MODE,
	DEFAULT_THEME,
	LIGHT_MODE,
} from "@constants/constants.ts";
import { expressiveCodeConfig } from "@/config";
import dot from "@/theme-assets/icons/cursor-dot.svg?raw";
import darkDot from "@/theme-assets/icons/cursor-dot-dark.svg?raw";
import link from "@/theme-assets/icons/cursor-link.svg?raw";
import grab from "@/theme-assets/icons/optics-grab.svg?raw";
import grabbing from "@/theme-assets/icons/optics-grabbing.svg?raw";
import type { LIGHT_DARK_MODE } from "@/types/config";

const cursorTemplates = { dot, "dot-dark": darkDot, link, grab, grabbing };
let cursorHue: number | undefined;

function readPreference(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function savePreference(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		// 禁用存储或超出配额时仍允许修改当前页面。
	}
}

export function getDefaultHue(): number {
	const fallback = "250";
	const configCarrier = document.getElementById("config-carrier");
	return Number.parseInt(configCarrier?.dataset.hue || fallback, 10);
}

export function getHue(): number {
	if (document.getElementById("config-carrier")?.dataset.hueFixed === "true")
		return getDefaultHue();
	const stored = readPreference("hue");
	const hue = stored ? Number(stored) : Number.NaN;
	return hue >= 0 && hue <= 360 ? hue : getDefaultHue();
}

export function setHue(hue: number): void {
	savePreference("hue", String(hue));
	applyHueToDocument(hue);
}

export function applyHueToDocument(hue: number): void {
	const style = document.documentElement.style;
	style.setProperty("--hue", String(hue));
	if (cursorHue === hue) return;
	const accent = `oklch(0.78 0.13 ${hue})`;
	for (const [name, svg] of Object.entries(cursorTemplates)) {
		const image = encodeURIComponent(svg.replaceAll("currentColor", accent));
		style.setProperty(
			`--cursor-${name}-image`,
			`url("data:image/svg+xml,${image}")`,
		);
	}
	cursorHue = hue;
}

export function applyThemeToDocument(theme: LIGHT_DARK_MODE): void {
	switch (theme) {
		case LIGHT_MODE:
			document.documentElement.classList.remove("dark");
			break;
		case DARK_MODE:
			document.documentElement.classList.add("dark");
			break;
		case AUTO_MODE:
			if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
				document.documentElement.classList.add("dark");
			} else {
				document.documentElement.classList.remove("dark");
			}
			break;
	}

	// Set the theme for Expressive Code
	document.documentElement.setAttribute(
		"data-theme",
		expressiveCodeConfig.theme,
	);
}

export function setTheme(theme: LIGHT_DARK_MODE): void {
	savePreference("theme", theme);
	applyThemeToDocument(theme);
}

export function getStoredTheme(): LIGHT_DARK_MODE {
	const stored = readPreference("theme");
	return stored === LIGHT_MODE || stored === DARK_MODE || stored === AUTO_MODE
		? stored
		: DEFAULT_THEME;
}
