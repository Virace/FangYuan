import { spawn } from "node:child_process";
import { buildSiteOutput } from "./build-output.mjs";

function runTool(env, ...args) {
	return new Promise((resolve, reject) => {
		const commandLabel = `aube exec ${args.join(" ")}`;
		const child = spawn("aube", ["exec", "--no-install", ...args], {
			stdio: "inherit",
			env,
		});

		child.on("error", reject);
		child.on("exit", (code, signal) => {
			if (signal) {
				reject(new Error(`${commandLabel} exited by ${signal}`));
				return;
			}
			if (code) {
				reject(new Error(`${commandLabel} failed with exit code ${code}`));
				return;
			}
			resolve();
		});
	});
}

await buildSiteOutput(async (staged, cacheDir) => {
	const env = { ...process.env, FANGYUAN_BUILD_OUT_DIR: staged };
	if (cacheDir) env.FANGYUAN_BUILD_CACHE_DIR = cacheDir;
	await runTool(env, "astro", "build");
	await runTool(env, "pagefind", "--site", staged);
});
