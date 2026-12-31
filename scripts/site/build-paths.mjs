import { createHash } from "node:crypto";
import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";

function isInsideDirectory(parent, target) {
	const relativePath = path.relative(parent, target);

	return (
		relativePath === "" ||
		(relativePath !== ".." && !relativePath.startsWith(`..${path.sep}`) &&
			!path.isAbsolute(relativePath))
	);
}

// 新目录也要按已存在的父目录解析，避免通过链接把输出指回输入。
function physicalPath(target) {
	if (lstatSync(target, { throwIfNoEntry: false })) {
		return realpathSync.native(target);
	}
	const parent = path.dirname(target);
	if (parent === target) throw new Error(`无法定位构建路径所在的卷：${target}`);
	return path.join(physicalPath(parent), path.basename(target));
}

function overlaps(left, right) {
	return isInsideDirectory(left, right) || isInsideDirectory(right, left);
}

function assertSafeDirectory(target, variable, roots, sources) {
	const entry = lstatSync(target, { throwIfNoEntry: false });
	const resolved = physicalPath(target);
	if (
		(entry && !entry.isDirectory()) ||
		roots.some((root) => isInsideDirectory(resolved, root)) ||
		sources.some((source) => overlaps(source, resolved))
	) {
		throw new Error(`${variable} 必须指向独立目录，不能覆盖项目或站点输入：${target}`);
	}
	return resolved;
}

export function resolveSiteBuildPaths({
	cwd = process.cwd(),
	env = process.env,
} = {}) {
	const siteRoot = path.resolve(cwd, env.FANGYUAN_SITE_ROOT ?? "site");
	const roots = [physicalPath(cwd), physicalPath(siteRoot)];
	const sources = [
		...["src", "scripts", "tests", "docs", ".git", ".github", "node_modules", "public"]
			.map((name) => path.join(cwd, name)),
		...["content", "assets", ".git"].map((name) => path.join(siteRoot, name)),
	].map(physicalPath);
	const configuredOutDir = env.FANGYUAN_BUILD_OUT_DIR?.trim();
	const finalOutDir = assertSafeDirectory(
		path.resolve(cwd, configuredOutDir || "dist"), "FANGYUAN_BUILD_OUT_DIR", roots, sources,
	);
	const configuredCacheDir = env.FANGYUAN_BUILD_CACHE_DIR?.trim();
	const external = !isInsideDirectory(roots[0], finalOutDir);
	const stagingRoot = external
		? path.join(cwd, ".temp", "external-build", createHash("sha1").update(finalOutDir).digest("hex").slice(0, 12))
		: path.join(cwd, ".temp", "site-builds");
	const staging = assertSafeDirectory(stagingRoot, "构建暂存目录", roots, sources);
	if (!isInsideDirectory(roots[0], staging)) {
		throw new Error("构建暂存目录必须位于项目内");
	}
	const cachePath = configuredCacheDir
		? path.resolve(cwd, configuredCacheDir)
		: external ? path.join(stagingRoot, ".astro") : null;
	const cacheDir = cachePath
		? assertSafeDirectory(cachePath, "FANGYUAN_BUILD_CACHE_DIR", roots, sources)
		: null;
	const cache = cacheDir ?? physicalPath(path.join(cwd, "node_modules", ".astro"));
	if (overlaps(finalOutDir, cache) || isInsideDirectory(finalOutDir, staging)) {
		throw new Error("FANGYUAN_BUILD_OUT_DIR 不能与缓存或构建暂存根目录重叠");
	}
	return { finalOutDir, cacheDir, stagingRoot: staging };
}
