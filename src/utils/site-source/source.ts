import { defaultSiteConfig } from "../../default-config.ts";
import type {
	AliasValidationMode,
	TrailingSlashStrategy,
	UpdatedDateFallback,
	UpdatedDateMode,
} from "../../types/config";
import { resolveSiteSourceContext } from "./context.ts";
import {
	type ExternalSiteConfigYaml,
	loadExternalSiteConfigYaml,
} from "./external-config.ts";
import {
	normalizeConfiguredBase,
	normalizeConfiguredSite,
} from "./runtime-config.ts";

type ContentRoot = "./src/content" | string;

export type ExternalPermalinkConfig = {
	postsPattern?: string | null;
	pagesPattern?: string | null;
	trailingSlash?: TrailingSlashStrategy | null;
	aliasValidation?: AliasValidationMode | null;
	updatedDateMode?: UpdatedDateMode | null;
	updatedDateFallback?: UpdatedDateFallback | null;
	postPatternRulePatterns: string[];
};

export type ExternalAstroSiteConfig = {
	site: string | null;
	base: string | null;
};

function loadResolvedExternalSiteConfig(): ExternalSiteConfigYaml | null {
	const siteSourceContext = resolveSiteSourceContext();
	if (
		!siteSourceContext.useExternalConfig ||
		siteSourceContext.externalConfigPath === null
	) {
		return null;
	}

	return loadExternalSiteConfigYaml(siteSourceContext.externalConfigPath);
}

export function resolveContentRoot(): ContentRoot {
	return resolveSiteSourceContext().contentRoot;
}

export function extractExternalPermalinkConfig(
	config: ExternalSiteConfigYaml | null,
): ExternalPermalinkConfig | null {
	const permalink = config?.siteConfig?.permalink;
	if (!permalink) {
		return null;
	}

	return {
		postsPattern: permalink.postsPattern ?? null,
		pagesPattern: permalink.pagesPattern ?? null,
		trailingSlash: (permalink.trailingSlash ??
			null) as TrailingSlashStrategy | null,
		aliasValidation: (permalink.aliasValidation ??
			null) as AliasValidationMode | null,
		updatedDateMode: (permalink.updatedDateMode ??
			null) as UpdatedDateMode | null,
		updatedDateFallback: (permalink.updatedDateFallback ??
			null) as UpdatedDateFallback | null,
		postPatternRulePatterns:
			permalink.postPatternRules?.map((rule) => rule.pattern) ?? [],
	};
}

export function extractExternalAstroSiteConfig(
	config: ExternalSiteConfigYaml | null,
): ExternalAstroSiteConfig | null {
	const siteConfig = config?.siteConfig;
	if (!siteConfig) {
		return null;
	}

	return {
		site: normalizeConfiguredSite(siteConfig.site),
		base:
			siteConfig.base == null ? null : normalizeConfiguredBase(siteConfig.base),
	};
}

/** Astro 和历史路由必须使用相同的部署前缀，显式的根路径也优先于环境变量。 */
export function resolveBuildSiteConfig(
	config: ExternalSiteConfigYaml | null,
	env: NodeJS.ProcessEnv = process.env,
): { site: string | null; base: string } {
	const external = extractExternalAstroSiteConfig(config);
	return {
		site:
			external?.site ??
			normalizeConfiguredSite(env.FANGYUAN_SITE) ??
			normalizeConfiguredSite(defaultSiteConfig.site),
		base:
			external?.base ??
			normalizeConfiguredBase(env.FANGYUAN_BASE ?? defaultSiteConfig.base),
	};
}

export function resolveAstroBasePath(
	configuredBase: string,
	devBaseOverride: string | null | undefined,
): string {
	const devBase = devBaseOverride?.trim();
	return devBase ? normalizeConfiguredBase(devBase) : configuredBase;
}

export function loadExternalPermalinkConfig(): ExternalPermalinkConfig | null {
	return extractExternalPermalinkConfig(loadResolvedExternalSiteConfig());
}

export function loadExternalExpressiveCodeConfig(): { theme?: string } | null {
	return loadResolvedExternalSiteConfig()?.expressiveCodeConfig ?? null;
}

export function loadExternalQingYanDevProxyTarget(): string | null {
	return loadResolvedExternalSiteConfig()?.qingyanDevProxyTarget ?? null;
}
