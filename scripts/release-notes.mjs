#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";

function parseArgs(argv) {
	const values = {};
	for (let index = 0; index < argv.length; index += 1) {
		const argument = argv[index];
		if (!argument.startsWith("--")) continue;
		const key = argument.slice(2);
		const next = argv[index + 1];
		if (next && !next.startsWith("--")) {
			values[key] = next;
			index += 1;
		} else {
			values[key] = "true";
		}
	}
	return values;
}

const args = parseArgs(process.argv.slice(2));
const tag = args.tag;
if (!tag) {
	console.error("usage: node scripts/release-notes.mjs --tag v0.7.1 [--repo owner/name] [--previous v0.7.0] [--output release-notes.md]");
	process.exit(2);
}

const version = tag.replace(/^v/, "");
const changelogPath = args.changelog ?? "CHANGELOG.md";
const outputPath = args.output ?? "release-notes.md";
const repository = args.repo ?? process.env.GH_REPO ?? "";
const previous = args.previous;

const changelog = await readFile(changelogPath, "utf8");
const lines = changelog.split(/\r?\n/);
const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const heading = new RegExp(`^## \\[${escaped}\\]`);
const start = lines.findIndex((line) => heading.test(line));
if (start < 0) {
	console.warn(`No CHANGELOG section for ${version}; falling back to GitHub generated notes.`);
	await writeFile(outputPath, "", "utf8");
	process.exit(0);
}

let end = lines.findIndex((line, index) => index > start && /^## \[/.test(line));
if (end < 0) end = lines.length;

const body = lines.slice(start + 1, end).join("\n").trim();
if (!body) {
	console.warn(`CHANGELOG section for ${version} is empty; falling back to GitHub generated notes.`);
	await writeFile(outputPath, "", "utf8");
	process.exit(0);
}

const compare =
	previous && repository
		? `\n\n**Full Changelog**: https://github.com/${repository}/compare/${previous}...${tag}`
		: "";
await writeFile(outputPath, `${body}${compare}\n`, "utf8");
console.log(`Wrote release notes for ${tag} to ${outputPath}`);
