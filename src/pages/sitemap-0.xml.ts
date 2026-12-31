import { getPostsPerPage } from "@utils/content/pagination";
import { getContentRouteManifest } from "@utils/content-routes";
import {
	getArchivePath,
	getHomePaginationPath,
	getSitemapLocation,
} from "@utils/permalink/urls";
import type { APIContext } from "astro";

export const prerender = true;

function renderXmlUrl(location: string): string {
	return `<url><loc>${location}</loc></url>`;
}

export async function GET(context: APIContext): Promise<Response> {
	const site = context.site;
	if (!site) {
		return new Response(null, { status: 204 });
	}

	const manifest = await getContentRouteManifest();
	const pageCount = Math.ceil(manifest.posts.length / getPostsPerPage());
	const pageUrls = [
		"/",
		"/rss.xml",
		getArchivePath(),
		...manifest.routes.map((route) => route.publicPath),
	];
	for (let page = 2; page <= pageCount; page++) {
		pageUrls.push(getHomePaginationPath(page));
	}
	const uniqueUrls = Array.from(
		new Set(pageUrls.map((publicPath) => getSitemapLocation(site, publicPath))),
	).sort((left, right) => left.localeCompare(right, "en", { numeric: true }));
	const body = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...uniqueUrls.map(renderXmlUrl),
		"</urlset>",
	].join("");

	return new Response(body, {
		headers: {
			"Content-Type": "application/xml; charset=utf-8",
		},
	});
}
