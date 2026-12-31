import { Schema } from "yaml";

// 复用 Astro 的 YAML 时间戳规则，只解析日期字段，保留标题、别名等其他字段的原文。
const timestamp = new Schema({ customTags: ["timestamp"] }).tags.find(
	(tag) => tag.tag === "tag:yaml.org,2002:timestamp",
);

export function parseFrontmatterDate(value: unknown): Date {
	if (value instanceof Date) return value;
	const source = String(value ?? "").trim();
	if (timestamp && !timestamp.collection && timestamp.test?.test(source)) {
		const date = timestamp.resolve(
			source,
			(message) => {
				throw new Error(message);
			},
			{},
		);
		if (date instanceof Date) return date;
	}
	return new Date(source);
}
