import { readFileSync, writeFileSync } from "node:fs";
const { version } = JSON.parse(readFileSync("version.json", "utf8"));
if (!/^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(version)) throw Error("Version invalide");
const html = readFileSync("index.html", "utf8");
const next = html.replace(/(data-version="|\?v=|>v)\d+\.\d+\.\d+[-\w.]*/g, "$1" + version);
if (process.argv.includes("--check")) {
  if (html !== next) throw Error("Exécuter node tools/version.mjs");
} else writeFileSync("index.html", next);
