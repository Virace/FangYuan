import { siteConfig } from "../config";
import type { I18nKey } from "./i18nKey";
import { en } from "./languages/en";
import { es } from "./languages/es";
import { id } from "./languages/id";
import { ja } from "./languages/ja";
import { ko } from "./languages/ko";
import { th } from "./languages/th";
import { tr } from "./languages/tr";
import { vi } from "./languages/vi";
import { zh_CN } from "./languages/zh_CN";
import { zh_TW } from "./languages/zh_TW";

export type Translation = {
	[K in I18nKey]: string;
};

const defaultTranslation = en;

const translationByLocale: Record<string, Translation> = {
	es: es,
	en: en,
	en_us: en,
	en_gb: en,
	en_au: en,
	zh_cn: zh_CN,
	zh_tw: zh_TW,
	ja: ja,
	ja_jp: ja,
	ko: ko,
	ko_kr: ko,
	th: th,
	th_th: th,
	vi: vi,
	vi_vn: vi,
	id: id,
	tr: tr,
	tr_tr: tr,
};

const builtInNavKeyAliases: Record<string, I18nKey> = {
	"nav.home": "home",
	"nav.archive": "archive",
	"nav.about": "about",
};

export function getTranslation(lang: string): Translation {
	return translationByLocale[lang.toLowerCase()] || defaultTranslation;
}

function getSiteTranslation(): Translation {
	// 文章可以单独指定 html.lang，导航与交互组件始终使用站点语言。
	const language = import.meta.env.SSR
		? siteConfig.lang
		: document.getElementById("config-carrier")?.dataset.lang;
	return getTranslation(language || siteConfig.lang || "en");
}

export function i18n(key: I18nKey): string {
	return getSiteTranslation()[key];
}

export function resolveI18nKey(
	key: string,
	overrides: Record<string, string> = {},
): string {
	if (Object.hasOwn(overrides, key)) {
		return overrides[key];
	}

	const translation = getSiteTranslation() as Record<string, string>;
	const translationKey = builtInNavKeyAliases[key] ?? key;
	return translation[translationKey] ?? key;
}
