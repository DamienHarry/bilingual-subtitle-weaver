"use strict";
// Recreate the small built-in lesson with the real subtitle exporter.
const fs = require("node:fs"), path = require("node:path");
const timing = require("./lib/timing.cjs"), cards = require("./lib/cards.cjs");
const read = name => fs.readFileSync(path.join(__dirname, name), "utf8").replaceAll("\r\n", "\n");
const render = pair => cards.anki(cards.analyze(timing.weave(...pair.map(x => timing.readTrack(x).cues))),
  { label: "Bike shop" });

function example() {
  const [a, b] = cards.repeated();
  const before = render([a, b]);
  const after = render([a.replace("Thanks!", "Thank you!"), b.replace("多谢！", "太感谢了！")]);
  // Deliberately fictitious. No demo plan can generate an import file.
  const live = before.trimEnd().split("\n").slice(3)
    .map((line, i) => "sample" + i + "\t" + line.replace("多谢！", "多谢！ (my note)"));
  return [before, after, "#separator:tab\n#html:true\n#guid column:1\n" + live.join("\n") + "\n"];
}

function cli() {
  const data = example();
  const replacement = data[2].replace("sample1\t", "new13\t");
  if (data[2] === replacement) throw Error("Missing 13-second note");
  const body = read("updates.cjs");
  const marker = /^(    \/\/ CLI fixture from build-updates\.cjs\n    const example = ).*;$/m;
  if (!marker.test(body)) throw Error("Missing CLI fixture marker");
  return body.replace(marker, (_, prefix) => prefix + JSON.stringify([...data, replacement]) + ";");
}

function build() {
  const marker = "<!-- Embedded app -->";
  const template = read("lib/updates-view.html");
  const body = read("updates.cjs").split("// Command-line interface.");
  if (template.split(marker).length !== 2 || body.length !== 2) throw Error("Missing build marker");
  const script = [body[0], "const example = " + JSON.stringify(example()).replaceAll("<", "\\u003c") + ";",
    read("lib/updates-app.js")].join("\n");
  if (/<\/script/i.test(script)) throw Error("Unexpected script boundary");
  return template.replace(marker, () => "<script>\n" + script + "</script>");
}

if (require.main === module) {
  if (process.argv.includes("--check")) {
    if (read("updates.cjs") !== cli()) throw Error("Refresh the CLI example with node build-updates.cjs");
    if (read("updates.html") !== build()) throw Error("Run node build-updates.cjs first");
  } else {
    fs.writeFileSync(path.join(__dirname, "updates.cjs"), cli());
    fs.writeFileSync(path.join(__dirname, "updates.html"), build());
  }
}
module.exports = { example, build };
