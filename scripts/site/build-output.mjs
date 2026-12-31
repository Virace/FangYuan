import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { cp, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { resolveSiteBuildPaths } from "./build-paths.mjs";

const marker = ".fangyuan-output";
const signature = "FangYuan static build v1\n";

// 只为仓库默认 dist 识别迁移前的产物。自定义目录首次使用必须为空。
function isPreviousBuild(directory, cwd, files) {
	if (files.has(marker)) {
		return readFileSync(path.join(directory, marker), "utf8") === signature;
	}
	if (directory !== path.join(cwd, "dist") ||
		!files.has("index.html") || !files.has("content-index.json")) return false;
	try {
		const index = JSON.parse(readFileSync(path.join(directory, "content-index.json"), "utf8"));
		return index.version === 1 && Array.isArray(index.entries) && typeof index.base === "string";
	} catch {
		return false;
	}
}

export function assertReplaceableOutput(directory, cwd) {
	const info = lstatSync(directory, { throwIfNoEntry: false });
	if (!info) return false;
	if (!info.isDirectory()) throw new Error(`拒绝替换非目录或目录链接：${directory}`);
	const entries = readdirSync(directory, { withFileTypes: true });
	if (!entries.length) return true;
	const files = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name));
	if (entries.some((entry) => [".git", "site.config.yaml", "package.json"].includes(entry.name)) ||
		!isPreviousBuild(directory, cwd, files)) {
		throw new Error(`拒绝覆盖未确认归属的非空输出目录。请先移走旧文件或选择空目录：${directory}`);
	}
	// 手动遍历，发现目录链接时立即停止，不能沿链接访问外部目录。
	const pending = [...entries];
	while (pending.length) {
		const entry = pending.pop();
		if (entry.isSymbolicLink()) {
			throw new Error(`拒绝替换含链接的输出目录：${directory}`);
		}
		if (entry.isDirectory()) {
			for (const child of readdirSync(path.join(entry.parentPath, entry.name), { withFileTypes: true })) {
				pending.push(child);
			}
		}
	}
	return true;
}

// 跨卷先复制到目标旁的独立目录。切换失败时把旧目录放回，恢复失败则原地保留备份。
async function publish(staged, finalOutDir, options) {
	const parent = path.dirname(finalOutDir);
	await mkdir(parent, { recursive: true });
	const transaction = await mkdtemp(path.join(parent, ".fangyuan-publish-"));
	const next = path.join(transaction, "next");
	const previous = path.join(transaction, "previous");
	let keepBackup = false;
	try {
		try {
			await rename(staged, next);
		} catch (error) {
			if (error.code !== "EXDEV") throw error;
			await cp(staged, next, { recursive: true, errorOnExist: true, force: false });
		}
		if (resolveSiteBuildPaths(options).finalOutDir !== finalOutDir) {
			throw new Error("构建中途输出路径发生变化，请重新构建。");
		}
		const hasPrevious = assertReplaceableOutput(finalOutDir, options.cwd);
		if (hasPrevious) await rename(finalOutDir, previous);
		try {
			await rename(next, finalOutDir);
		} catch (error) {
			if (hasPrevious) {
				keepBackup = true;
				await rename(previous, finalOutDir);
				keepBackup = false;
			}
			throw error;
		}
	} finally {
		if (keepBackup) console.error(`恢复旧产物失败，备份保留在 ${previous}`);
		else await rm(transaction, { recursive: true, force: true });
	}
}

export async function buildSiteOutput(build, { cwd = process.cwd(), env = process.env } = {}) {
	const options = { cwd, env };
	const paths = resolveSiteBuildPaths(options);
	assertReplaceableOutput(paths.finalOutDir, cwd);
	await mkdir(paths.stagingRoot, { recursive: true });
	const workspace = await mkdtemp(path.join(paths.stagingRoot, "build-"));
	// mkdtemp 在 POSIX 上仅允许所有者访问。发布子目录沿用普通目录权限。
	const staged = path.join(workspace, "dist");
	try {
		await mkdir(staged);
		await build(staged, paths.cacheDir);
		if (paths.finalOutDir !== path.join(cwd, "dist")) {
			await writeFile(path.join(staged, marker), signature, { flag: "wx" });
		}
		await publish(staged, paths.finalOutDir, options);
	} finally {
		await rm(workspace, { recursive: true, force: true });
	}
}
