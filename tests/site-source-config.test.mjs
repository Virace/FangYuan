import assert from "node:assert/strict";
import test from "node:test";
import {
	normalizeConfiguredBase,
	normalizeConfiguredSite,
} from "../src/utils/site-source/runtime-config.ts";
import {
	extractExternalAstroSiteConfig,
	resolveAstroBasePath,
	resolveBuildSiteConfig,
} from "../src/utils/site-source/source.ts";

test("normalizeConfiguredSite keeps origin-only site URLs", () => {
	assert.equal(
		normalizeConfiguredSite("https://example.com/"),
		"https://example.com",
	);
	assert.equal(
		normalizeConfiguredSite(" https://example.com "),
		"https://example.com",
	);
	assert.equal(normalizeConfiguredSite(null), null);
});

test("normalizeConfiguredSite rejects site URLs that still contain a path", () => {
	assert.throws(
		() => normalizeConfiguredSite("https://example.com/blog/"),
		/siteConfig\.site/i,
	);
});

test("normalizeConfiguredBase normalizes common base path inputs", () => {
	assert.equal(normalizeConfiguredBase(undefined), "/");
	assert.equal(normalizeConfiguredBase("/"), "/");
	assert.equal(normalizeConfiguredBase("blog"), "/blog/");
	assert.equal(normalizeConfiguredBase("/blog"), "/blog/");
	assert.equal(normalizeConfiguredBase("/blog/"), "/blog/");
	assert.equal(normalizeConfiguredBase("nested/blog"), "/nested/blog/");
});

test("extractExternalAstroSiteConfig reads site and base from external site config", () => {
	const extracted = extractExternalAstroSiteConfig({
		siteConfig: {
			site: "https://example.com",
			base: "blog",
		},
	});

	assert.deepEqual(extracted, {
		site: "https://example.com",
		base: "/blog/",
	});
});

test("resolveAstroBasePath accepts an explicit dev-only base override", () => {
	assert.equal(resolveAstroBasePath("/test/", "/"), "/");
	assert.equal(resolveAstroBasePath("/test/", undefined), "/test/");
	assert.equal(resolveAstroBasePath("/test/", ""), "/test/");
	assert.equal(resolveAstroBasePath("/", "/dev"), "/dev/");
});

test("the deployment environment fills an omitted base but never replaces an explicit root", () => {
	const env = { FANGYUAN_BASE: "/blog/", FANGYUAN_SITE: "https://example.com" };
	const siteConfig = { title: "Example" };
	assert.deepEqual(resolveBuildSiteConfig({ siteConfig }, env), {
		site: "https://example.com",
		base: "/blog/",
	});
	assert.equal(
		resolveBuildSiteConfig({ siteConfig: { ...siteConfig, base: "/" } }, env).base,
		"/",
	);
});
