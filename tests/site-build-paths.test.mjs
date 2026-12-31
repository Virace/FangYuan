import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { resolveSiteBuildPaths } from "../scripts/site/build-paths.mjs";
import { buildSiteOutput } from "../scripts/site/build-output.mjs";

const repoRoot = path.resolve("fixtures", "fangyuan-root");
const externalSiteRoot = path.resolve("..", "fixture-sites", "x-item.com");

test("resolveSiteBuildPaths keeps default build output in repo dist", () => {
	const paths = resolveSiteBuildPaths({
		cwd: repoRoot,
		env: {},
	});

	assert.equal(paths.finalOutDir, path.join(repoRoot, "dist"));
	assert.equal(paths.cacheDir, null);
});

test("resolveSiteBuildPaths respects a custom destination inside the repo", () => {
	const customOutDir = path.join(repoRoot, ".temp", "custom-dist");
	const paths = resolveSiteBuildPaths({
		cwd: repoRoot,
		env: {
			FANGYUAN_BUILD_OUT_DIR: customOutDir,
		},
	});

	assert.equal(paths.finalOutDir, customOutDir);
	assert.equal(paths.cacheDir, null);
});

test("resolveSiteBuildPaths stages out-of-repo output inside the repo before copy", () => {
	const externalDist = path.join(externalSiteRoot, "dist");
	const paths = resolveSiteBuildPaths({
		cwd: repoRoot,
		env: {
			FANGYUAN_BUILD_OUT_DIR: externalDist,
		},
	});

	assert.equal(paths.finalOutDir, externalDist);
	assert.ok(paths.stagingRoot.startsWith(repoRoot + path.sep));
	assert.equal(paths.cacheDir, path.join(paths.stagingRoot, ".astro"));
});

test("resolveSiteBuildPaths allows an explicit custom cache directory", () => {
	const externalCacheDir = path.join(externalSiteRoot, ".cache", "astro");
	const paths = resolveSiteBuildPaths({
		cwd: repoRoot,
		env: {
			FANGYUAN_BUILD_OUT_DIR: path.join(externalSiteRoot, "dist"),
			FANGYUAN_BUILD_CACHE_DIR: externalCacheDir,
		},
	});

	assert.equal(paths.cacheDir, externalCacheDir);
});

async function createWorkspace(t) {
	const root = await mkdtemp(path.join(os.tmpdir(), "fangyuan-output-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const cwd = path.join(root, "theme");
	const site = path.join(root, "site");
	await mkdir(cwd);
	await mkdir(path.join(site, "content"), { recursive: true });
	return { cwd, site };
}

test("a build cannot replace site inputs, a parent, a linked source or an unrelated directory", async (t) => {
	const { cwd, site } = await createWorkspace(t);
	const content = path.join(site, "content");
	const linked = path.join(cwd, "linked");
	await symlink(content, linked, "junction");
	const other = path.join(site, "notes");
	await mkdir(other);
	await writeFile(path.join(other, "keep.txt"), "notes");
	for (const target of [site, cwd, path.dirname(site), "src", content, path.join(site, "assets"),
		linked, path.join(linked, "posts"), other]) {
		const env = { FANGYUAN_SITE_ROOT: site, FANGYUAN_BUILD_OUT_DIR: target };
		await assert.rejects(buildSiteOutput(() => assert.fail("build should not start"), { cwd, env }),
			/FANGYUAN_BUILD_OUT_DIR|非空输出目录/);
	}
	assert.equal(await readFile(path.join(other, "keep.txt"), "utf8"), "notes");
});

test("failed indexing keeps the previous site, successful rebuilds replace stale files", async (t) => {
	const { cwd, site } = await createWorkspace(t);
	const out = path.join(site, "dist");
	const options = { cwd, env: { FANGYUAN_SITE_ROOT: site, FANGYUAN_BUILD_OUT_DIR: out } };
	await buildSiteOutput(async (stage) => {
		await writeFile(path.join(stage, "index.html"), "old");
		await writeFile(path.join(stage, "stale.html"), "removed article");
	}, options);
	await assert.rejects(buildSiteOutput(async (stage) => {
		await writeFile(path.join(stage, "index.html"), "partial");
		throw new Error("index failed");
	}, options), /index failed/);
	assert.equal(await readFile(path.join(out, "index.html"), "utf8"), "old");
	await buildSiteOutput((stage) => writeFile(path.join(stage, "index.html"), "new"), options);
	assert.equal(await readFile(path.join(out, "index.html"), "utf8"), "new");
	assert.ok(!(await readdir(out)).includes("stale.html"));
});
