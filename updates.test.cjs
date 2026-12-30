"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { spawnSync } = require("node:child_process");
const { compare, decode, maxBytes } = require("./updates.cjs");
const { example, build } = require("./build-updates.cjs");
const T = require("./lib/timing.cjs"), C = require("./lib/cards.cjs");
const [old, corrected, current] = example();
const header = "#separator:tab\n#html:true\n#guid column:1\n";
const weaver = "#separator:Tab\n#html:true\n#columns:Front\tBack\n";
const rows = file => file.trimEnd().split("\n").slice(3);
const [one, two, three] = rows(old);
const key = "A2/B3";
const note = (id, row) => '"' + id + '"\t' + row + "\n";
const live = (file, ids = []) => header + rows(file).map((row, i) => note(ids[i] || "s" + i, row)).join("");
const actual = (pair, cfg) => C.anki(C.analyze(T.weave(...pair.map(f => T.readTrack(f).cues))), cfg);
const fail = (fn, message) => assert.throws(fn, { message });
const summary = plan => plan.rows.map(row => row.state);

test("the two replies at 13 and 17 seconds remain distinct", () => {
  const plan = compare(old, corrected, current);
  assert.deepEqual(plan.totals, { review: 1, held: 1, settled: 1 });
  assert.deepEqual(summary(plan), ["same", "review", "edited"]);
  assert.equal(plan.rows[1].change, "front");
  assert.equal(plan.rows[1].key, key);
  assert.equal(plan.rows[1].before.front.time, "00:00:13.000");
  assert.equal(plan.rows[1].after.front.body, "Thank you!");
  assert.equal(plan.patch([key], current), header + note("sample1", rows(corrected)[1]));
  assert.doesNotMatch(JSON.stringify(plan), /sample\d|my note|GUID|<span>/);
  assert.throws(() => { plan.rows[1].after.front.body = "change"; });
  fail(() => plan.patch([], current), "selection");
  fail(() => plan.patch(["A4/B4"], current), "selection");
  fail(() => plan.patch([key, key], current), "selection");
  fail(() => plan.patch(["__proto__"], current), "selection");
});

test("the offline app matches the build and the demo can never produce a patch", () => {
  assert.equal(build(), fs.readFileSync(path.join(__dirname, "updates.html"), "utf8"));
  const sample = compare(...example(), { demo: true });
  fail(() => sample.patch([key], current), "demo");
  assert.doesNotMatch(build(), /innerHTML|insertAdjacentHTML|localStorage|indexedDB|\.fetch\(|node:fs/);
});

test("each output note retains the exact decoded identifier even with # and base91 punctuation", () => {
  for (let i = 33; i < 127; i++) {
    if ([34, 39, 92].includes(i)) continue;
    const id = String.fromCharCode(i) + "X45y]{@z";
    const input = live(old, ["a", id]);
    assert.equal(compare(old, corrected, input).patch([key], input), header + note(id, rows(corrected)[1]));
  }
});

test("all selected rows must pass a second check, including ID, text and membership", () => {
  const now = live(old), plan = compare(old, corrected, now);
  assert.deepEqual(summary(plan), ["same", "review", "review"]);
  assert.equal(plan.rows[2].change, "back");
  const selection = [key, "A4/B4"];
  const patch = header + note("s1", rows(corrected)[1]) + note("s2", rows(corrected)[2]);
  const reverse = header + rows(now).reverse().join("\n") + "\n";
  assert.equal(plan.patch(selection, reverse), patch);
  assert.equal(plan.patch(selection, now.replace("bell", "bicycle bell")), patch);
  for (const stale of [
    now.replace("s2", "s9"), now.replace("多谢！", "personal text"), now.replace(note("s1", two), ""),
    live(corrected), now + note("another", three), now.replace("s1", "new").replace("s2", "s1")
  ]) fail(() => plan.patch(selection, stale), "stale");
  fail(() => plan.patch([key, "A1/B1+B2"], now), "selection");
});

test("a duplicate, existing correction, reused cue, missing note or edited note stays out", () => {
  assert.deepEqual(summary(compare(old, corrected, live(corrected))), ["same", "applied", "applied"]);
  assert.equal(compare(old, corrected, live(old) + note("other", two)).rows[1].state, "multiple");
  assert.equal(compare(old, corrected, live(old) + note("other", rows(corrected)[1])).rows[1].state, "multiple");
  assert.equal(compare(old, corrected, live(old) + note("other", two.replace("B3", "B66"))).rows[1].state, "multiple");
  assert.equal(compare(old, corrected, header + note("foo", one)).rows[1].state, "absent");
  const formatted = two.replaceAll("<span>", "<b>").replaceAll("</span>", "</b>");
  assert.equal(compare(old, corrected, live(old) + note("copy", formatted)).rows[1].state, "multiple");
  const edited = current.replace("<span>Thanks!</span>", "my copy");
  assert.equal(compare(old, corrected, edited).rows[1].state, "edited");
  const wrongLabel = current.replaceAll("Bike shop", "Another course");
  assert.equal(compare(old, corrected, wrongLabel).counts.absent, 3);
});

test("a retime alone can be reviewed, changed meaning and grouping cannot", () => {
  const moved = old.replaceAll("13.000", "13.260");
  const retime = compare(old, moved, current);
  assert.equal(retime.rows[1].change, "timing");
  assert.equal(retime.patch([key], current), header + note("sample1", rows(moved)[1]));
  for (const revision of [moved.replace("Thanks!", "Thanks"), corrected.replace("谢谢！", "谢谢。")]) {
    assert.equal(compare(old, revision, current).rows[1].state, "uncertain");
  }
  const different = compare(old, corrected.replace("A2 ·", "A2 + A3 ·"), current);
  assert.equal(different.counts.removed, 1);
  assert.equal(different.counts.added, 1);
  assert.equal(different.counts.review, 0);
});

test("quoted edits containing tabs, doubled quotes and embedded rows stay private", () => {
  const hidden = 'personal "thought"\n' + note("intruder", two) + "\tlast";
  const withEdit = current + 'private\t"' + hidden.replaceAll('"', '""') + '"\t' + "end\n";
  const plan = compare(old, corrected, withEdit);
  assert.equal(plan.patch([key], current), header + note("sample1", rows(corrected)[1]));
  assert.doesNotMatch(JSON.stringify(plan), /personal|intruder/);
});

test("regular TSV, reversed cards, labels with separators and escaped characters", () => {
  const pair = C.repeated();
  const raw = 'A & B · 一页 · " [learn] {\\}';
  const body = '🕛 e\u0301\t"[sound:clip.mp3]" {{c1::A}} & <x> \\(x\\)';
  for (const flip of [false, true]) {
    const pre = actual(pair, { label: raw, flip });
    const post = actual([pair[0].replace("Thanks!", body), pair[1]], { label: raw, flip });
    const id = flip ? "B3/A2" : key;
    const transform = s => "\ufeff" + s.trimEnd().replaceAll("\n", "\r\n");
    const p = compare(transform(pre), transform(post), transform(live(pre)));
    assert.equal(p.label, raw);
    assert.equal(p.rows[1].after[flip ? "back" : "front"].body, body);
    const patch = p.patch([id], live(pre));
    assert.equal(patch, header + note("s1", rows(post)[1]));
    assert.doesNotMatch(patch, /\[sound:|\{\{|<x>|\\\(/);
  }
});

test("reject unlabelled, mixed, malformed or hand-edited subtitle markup", () => {
  for (const broken of [
    old.replaceAll("Bike shop · ", ""), old.replace("13.000", "73.000").replace("00:00:73", "00:71:73"),
    old.replace("A2", "A0"), old.replace("A2", "A12001"), old.replace("B1 + B2", "A1 + B2"),
    old.replace("Thanks!", "<script>alert(1)</script>"), old.replace("Thanks!", "[sound:x.mp3]"),
    old.replace("Thanks!", "{{c1::v}}"), old.replace("Thanks!", "&lt;"), old.replace("Thanks!", "&#91x"),
    old.replace("Thanks!", "&#000;"), old.replace("Thanks!", "\u202Eevil"), old.replace("A2", "A2 + A3 + A5 + A6"),
    old.replace("Bike shop", "   "), old.replace("Bike shop", "X".repeat(81)), old + "\n",
    old.replace("Thanks!", "a\tb"), old.replace("Thanks!", '<img src="x">'), weaver
  ]) fail(() => compare(old, broken, current), "weaver");
  for (const mismatch of [old.replaceAll("Bike shop", "Wrong"), old.replace("Bike shop", "Wrong"),
    actual(C.repeated(), { label: "Bike shop", flip: true })]) fail(() => compare(old, mismatch, current), "lesson");
  for (const repeated of [old + two + "\n", old.replace("B3", "B2"), old.replace("B3", "B3 + B3")]) {
    fail(() => compare(old, repeated, current), "repeated");
  }
});

test("reject unsupported Anki exports and malformed quoted rows", () => {
  for (const bad of [
    header, old, current.replace("true", "false"), current.replace("column:1", "column:2"),
    current.replace("sample0", "#tags column:2"), current.replace("sample0", "#name"),
    current + 'ok\t"text"\t"open', current + 'ok\tbad"quote\tx', current + 'ok\t"x"y\tz',
    current + 'ok\t"x"\r\tz', current + "ok\tshort\n", current + "ok\ttoo\tmany\tfields\n", current + "\n"
  ]) fail(() => compare(old, corrected, bad), "anki");
  for (const id of ["sample1", "", "x 'bad", "x\\", "x'", "tooLong1234", "🌻", "x y"]) {
    fail(() => compare(old, corrected, current + note(id, one)), "identifier");
  }
});

test("byte, row and strict UTF-8 limits apply before generating anything", () => {
  assert.equal(decode(Buffer.from("木")), "木");
  fail(() => decode(Uint8Array.of(0xc3, 0x28)), "utf8");
  fail(() => decode(new Uint8Array(maxBytes + 1)), "size");
  fail(() => compare(old + "\u0000", corrected, current), "utf8");
  fail(() => compare(old, corrected + "\ud83d", current), "utf8");
  fail(() => compare(old, corrected, "a".repeat(maxBytes + 1)), "size");
  const many = header + Array.from({ length: 50001 }, (_, i) => i + "\tf\tb\n").join("");
  fail(() => compare(old, corrected, many), "size");
});

test("2,025 independent pairs of edits, omissions, duplicates and reordered notes", () => {
  let scenarios = 0;
  const options = row => [row, row.replace("Thanks!", "Thank you!"),
    row.replace("！", "。"), row.replace("Thanks!", "Yes.").replace("！", "？"), null];
  const original = [two, three], ids = ["A2/B3", "A4/B4"];
  for (const left of options(two)) for (const right of options(three)) {
    const versions = [left, right];
    const revised = weaver + [one, left, right].filter(Boolean).join("\n") + "\n";
    for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) {
      const states = [a, b], allow = [], expected = [];
      const notes = states.map((state, i) => {
        const value = original[i], id = "id" + i;
        if ((versions[i] === options(value)[1] || versions[i] === options(value)[2]) && state === 0) {
          allow.push(ids[i]);
          expected.push(note(id, versions[i]));
        }
        return [note(id, value), "", note(id, value.replace("Thanks!", "edited")),
          note(id, value.replace("！", "？")), note(id, value) + note("dupe" + i, value),
          note(id, versions[i] || value.replace("！", "!")),
          note(id, value.replace("Bike shop", "Other lesson")),
          note(id, value.replaceAll("00:00:", "00:03:")),
          note(id, value.replace("Thanks!", "<em>my words</em>"))][state];
      });
      const snapshot = header + note("base", one) + notes.reverse().join("");
      const plan = compare(old, revised, snapshot);
      assert.deepEqual(plan.rows.filter(r => r.state === "review").map(r => r.key), allow);
      if (allow.length) assert.equal(plan.patch(allow, snapshot), header + expected.join(""));
      scenarios++;
    }
  }
  assert.equal(scenarios, 2025);
});

test("CLI writes only summary counts, including on unusual input paths", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "weaver-test-"));
  const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, "updates.cjs"), ...args],
    { cwd: tmp, encoding: "utf8" });
  try {
    const names = ["sensitive old", "sensitive new", "sensitive notes"];
    for (const [i, file] of example().entries()) fs.writeFileSync(path.join(tmp, names[i]), file);
    const success = run(...names);
    assert.equal(success.status, 0);
    assert.deepEqual(JSON.parse(success.stdout).totals, { review: 1, held: 1, settled: 1 });
    assert.doesNotMatch(success.stdout + success.stderr, /sensitive|Bike shop|sample[012]|Thanks|\.txt/);
    assert.deepEqual(fs.readdirSync(tmp).sort(), [...names].sort());
    assert.match(run("--help").stdout, /counts only/);
    for (const args of [[], [...names, "-o"], ["sensitive missing", ...names.slice(1)],
      [names[0], names[1], names[0]], [".", ...names.slice(1)]]) {
      const failure = run(...args);
      assert.equal(failure.status, 2);
      assert.equal(failure.stdout, "");
      assert.doesNotMatch(failure.stderr, /sensitive|weaver-test-|Bike shop|sample[012]|Thanks/);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("after import, a baseline advances only explicitly selected, verified notes", () => {
  const selected = [key];
  const action = compare(old, corrected, current).prepare(selected, current);
  selected.push("A4/B4"); // Caller mutation must have no effect.
  assert.equal(action.text, header + note("sample1", rows(corrected)[1]));
  fail(() => action.verify(current), "unverified");
  const fresh = current.replace("Thanks!", "Thank you!");
  fail(() => action.verify(fresh.replace("sample1", "other")), "unverified");
  fail(() => action.verify(fresh + note("extra", two)), "unverified");
  fail(() => action.verify(fresh.replace("Thank you!", "Thank you.")), "unverified");
  const saved = action.verify(fresh);
  assert.equal(saved, old.replace("Thanks!", "Thank you!"));
  assert.doesNotMatch(saved, /sample|my note|太感谢/);
  assert.deepEqual(summary(compare(saved, corrected, fresh)), ["same", "same", "edited"]);
  const twoAtOnce = compare(old, corrected, live(old)).prepare([key, "A4/B4"], live(old));
  fail(() => twoAtOnce.verify(live(saved)), "unverified");
  assert.equal(twoAtOnce.verify(live(corrected)), corrected);
});

test("equal lesson totals can hide a recreated note", () => {
  const plan = compare(old, corrected, current);
  const fresh = current.replace("sample1", "new13");
  const report = plan.recheck(fresh);
  assert.deepEqual(report.initial, report.latest);
  assert.deepEqual(report.latest, { review: 1, held: 1, settled: 1 });
  assert.deepEqual([report.checked, report.changed, report.stable], [1, 1, 0]);
  assert.equal(report.reasons.differentId, 1);
  assert.doesNotMatch(JSON.stringify(report), /sample|new13|my note|Bike shop|Thanks|A2|B3|lesson/);
  assert.throws(() => plan.prepare([key], fresh), err =>
    err.message === "stale" && err.summary.reasons.differentId === 1 &&
    !/sample|new13|Thanks/.test(JSON.stringify(err)));
  assert.throws(() => { report.reasons.differentId = 0; });
  assert.equal(plan.recheck(current).stable, 1);
  fail(() => plan.prepare(Array(1), current), "selection");
});

test("all 49 pairs of fresh statuses agree with an independent recount and selected updates", () => {
  const first = live(old);
  const plan = compare(old, corrected, first);
  const [original, revised] = [rows(old), rows(corrected)];
  const entries = ["A2/B3", "A4/B4"];
  function choices(i) {
    const id = "s" + i, text = original[i];
    return [
      [note(id, text), "stable"],
      [note(id, text.replace("Thanks!", "PRIVATE_EDIT")), "edited"],
      [note(id, revised[i]), "applied"],
      [note("new" + i, text), "differentId"],
      [note("new" + i, revised[i]), "differentId"],
      ["", "absent"],
      [note(id, text) + note("copy" + i, text), "multiple"]
    ];
  }
  for (const a of choices(1)) for (const b of choices(2)) {
    const fresh = header + b[0] + note("s0", one) + a[0];
    const report = plan.recheck(fresh);
    const states = [a[1], b[1]];
    const count = state => states.filter(k => k === state).length;
    assert.deepEqual(report.latest, compare(old, corrected, fresh).totals);
    assert.equal(report.stable, count("stable"));
    assert.equal(report.changed, 2 - report.stable);
    assert.equal(report.checked, 2);
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE_EDIT|Thanks|Bike shop|B4|sample/);
    for (const [state, total] of Object.entries(report.reasons)) assert.equal(count(state), total);
    for (const [i, state] of states.entries()) {
      if (state === "stable") assert.equal(plan.patch([entries[i]], fresh), header + note("s" + (i+1), revised[i+1]));
      else assert.throws(() => plan.prepare([entries[i]], fresh), err =>
        err.message === "stale" && err.summary.checked === 1 && err.summary.reasons[state] === 1);
    }
    if (report.changed) assert.throws(() => plan.patch(entries, fresh), err =>
      err.message === "stale" && err.summary.changed === report.changed);
  }
});

test("recheck is scoped to the first review and never silently adds a new candidate", () => {
  const plan = compare(old, corrected, live(corrected));
  const fresh = live(old);
  const result = plan.recheck(fresh);
  assert.equal(result.checked, 0);
  assert.equal(result.latest.review, 2);
  assert.equal(result.stable, 0);
  assert.equal(result.changed, 0);
  fail(() => plan.patch([key], fresh), "selection");
  for (const value of [old, "\t", current + note("sample1", two)]) assert.throws(() => plan.recheck(value));
});

test("one-file demo and read-only CLI distinguish a change from an input problem", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "weaver-fresh-"));
  try {
    const script = path.join(tmp, "updates.cjs");
    fs.copyFileSync(path.join(__dirname, "updates.cjs"), script);
    const run = (...args) => {
      const out = spawnSync(process.execPath, [script, ...args], {cwd: tmp, encoding: "utf8"});
      assert.doesNotMatch(out.stdout + out.stderr, /sample[012]|new13|Thanks|weaver-fresh-|secret|Bike shop|my note/);
      return out;
    };
    const demo = run("--demo");
    assert.equal(demo.status, 0);
    const scenario = JSON.parse(demo.stdout);
    assert.equal(scenario.demo, true);
    assert.equal(scenario.reasons.differentId, 1);
    assert.deepEqual(scenario.initial, scenario.latest);
    const files = ["secret-1", "secret-2", "secret-3", "secret-4"];
    const args = ["--recheck", ...files];
    function write(i, data) { fs.writeFileSync(path.join(tmp, files[i]), data); }
    [...example(), current.replace("sample1", "new13")].forEach((s, i) => write(i, s));
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.deepEqual(JSON.parse(result.stdout), {...scenario, demo: false});
    write(3, current);
    assert.equal(run(...args).status, 0);
    write(3, "PRIVATE_EDIT");
    for (const wrong of [args, ["--demo", ...files], args.slice(0, -1), [...args, "-o"]]) {
      const res = run(...wrong);
      assert.equal(res.status, 2);
      assert.equal(res.stdout, "");
    }
    assert.deepEqual(fs.readdirSync(tmp).sort(), [...files, "updates.cjs"].sort());
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true});
  }
});
