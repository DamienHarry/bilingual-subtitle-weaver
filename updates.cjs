"use strict";
// Compare two Weaver exports with a read-only Anki text export.
// A plan keeps identifiers in a closure. Nothing is selected by default.
const CardUpdates = (() => {
  const maxBytes = 16 * 1024 * 1024;
  const header = "#separator:Tab\n#html:true\n#columns:Front\tBack\n";
  const notesHeader = "#separator:tab\n#html:true\n#guid column:1\n";
  const invalid = (code) => { throw new Error(code); };
  const check = (ok, code) => { if (!ok) invalid(code); };

  function decode(bytes) {
    check(bytes.byteLength <= maxBytes, "size");
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      invalid("utf8");
    }
  }

  function content(text, prefix, code) {
    check(typeof text === "string", code);
    check(text.length <= maxBytes && new TextEncoder().encode(text).length <= maxBytes, "size");
    check(!/[\x00\uD800-\uDFFF]/u.test(text), "utf8");
    text = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
    check(!text.includes("\r") && text.startsWith(prefix), code);
    text = text.slice(prefix.length);
    check(text.length > 0, code);
    return text.endsWith("\n") ? text.slice(0, -1) : text;
  }

  // The only generated tags are <span>, <br> and <small>. Recognize the
  // exact serializer. Decoded values are for textContent only, never HTML.
  const codes = new Set([9, 34, 38, 39, 60, 62, 91, 92, 93, 123, 125]);
  const unsafe = /[&<>"'\[\]{}\\\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/;
  const separator = "</span><br><small>";
  function plain(s, multiline) {
    const tokens = /&#([0-9]{1,3});|<br>/g;
    let i = 0, token;
    while ((token = tokens.exec(s))) {
      if (unsafe.test(s.slice(i, token.index))) return null;
      const num = token[1];
      if (num ? !codes.has(+num) || num.startsWith("0") || (!multiline && +num === 9)
              : !multiline) return null;
      i = tokens.lastIndex;
    }
    if (unsafe.test(s.slice(i))) return null;
    return s.replace(tokens, (_, n) => n ? String.fromCharCode(+n) : "\n");
  }

  // Student formatting on either side can leave only the small footer.
  // Treat a surviving reference as a possible collision, never as proof.
  function reference(raw) {
    const at = raw.lastIndexOf("<small>");
    if (at < 0 || !raw.endsWith("</small>")) return null;
    const foot = raw.slice(at + 7, -8);
    if (foot.length > 640) return null;
    const last = foot.lastIndexOf(" · ");
    const mid = foot.lastIndexOf(" · ", last - 1);
    if (mid <= 0 || mid >= last) return null;
    const time = foot.slice(last + 3);
    if (!/^\d\d:[0-5]\d:[0-5]\d\.\d{3}$/.test(time)) return null;
    const refs = foot.slice(mid + 3, last).split(" + ");
    if (refs.length > 3 || !refs.every(r => /^[AB][1-9]\d{0,4}$/.test(r) &&
        r[0] === refs[0][0] && +r.slice(1) <= 12000)) return null;
    const label = plain(foot.slice(0, mid), false);
    if (!label || label.length > 80 || label.trim() !== label) return null;
    return { label, refs, time };
  }

  function field(raw) {
    if (raw.length > 300000 || !raw.startsWith("<span>")) return null;
    const at = raw.indexOf(separator);
    if (at <= 6 || at + separator.length !== raw.lastIndexOf("<small>") + 7) return null;
    const ref = reference(raw);
    if (!ref) return null;
    const body = plain(raw.slice(6, at), true);
    if (!body || !body.trim() || body.length > 36002) return null;
    return { ...ref, body };
  }

  // A single cue cannot occur twice in one version, including split groups.
  function snapshot(input) {
    const source = content(input, header, "weaver");
    const seen = new Set(), byKey = new Map();
    let label, side, start = 0;
    while (start < source.length) {
      const end = source.indexOf("\n", start);
      const line = source.slice(start, end === -1 ? undefined : end);
      check(line.length <= 600001, "size");
      const tab = line.indexOf("\t");
      check(tab > 0 && tab === line.lastIndexOf("\t"), "weaver");
      const front = field(line.slice(0, tab)), back = field(line.slice(tab + 1));
      check(front && back, "weaver");
      if (!label) {
        label = front.label;
        side = front.refs[0][0];
      }
      check(front.label === label && back.label === label &&
        front.refs[0][0] === side && back.refs[0][0] !== side, "lesson");
      const refs = front.refs.concat(back.refs);
      for (const ref of refs) {
        check(!seen.has(ref), "repeated");
        seen.add(ref);
      }
      const key = front.refs.join("+") + "/" + back.refs.join("+");
      byKey.set(key, { key, refs, line, front, back });
      if (end === -1) break;
      start = end + 1;
    }
    check(byKey.size && !source.endsWith("\n"), "weaver");
    return { label, side, byKey };
  }

  // Anki quotes # at the start of a GUID, and may quote edited fields
  // containing tabs, newlines or double quotes. Don't split those into notes.
  function* notes(text) {
    const source = content(text, notesHeader, "anki");
    let i = 0, count = 0;
    const ids = new Set();
    function cell() {
      let start = i;
      if (source[i] !== '"') {
        while (i < source.length && source[i] !== "\n" && source[i] !== "\t") {
          check(source[i++] !== '"', "anki");
        }
        return source.slice(start, i);
      }
      start = ++i;
      for (;;) {
        i = source.indexOf('"', i);
        check(i >= 0, "anki");
        if (source[++i] !== '"') return source.slice(start, i - 1).replaceAll('""', '"');
        i++;
      }
    }
    while (i < source.length) {
      check(++count <= 50000, "size");
      check(source[i] !== "#", "anki");
      const id = cell();
      check(/^[!-~]{1,10}$/.test(id) && !/["'\\]/.test(id) && !ids.has(id), "identifier");
      ids.add(id);
      check(source[i++] === "\t", "anki");
      const front = cell();
      check(source[i++] === "\t", "anki");
      const back = cell();
      check(i === source.length || source[i] === "\n", "anki");
      i++;
      yield { id, front, back };
    }
    check(count > 0 && !source.endsWith("\n"), "anki");
  }

  // Index *all* identifiable references in the current collection, in
  // either field. A second note touching any one reference is a conflict.
  function index(text, label) {
    const map = new Map();
    for (const note of notes(text)) {
      for (const raw of [note.front, note.back]) {
        const part = reference(raw);
        if (!part || part.label !== label) continue;
        for (const ref of part.refs) {
          map.set(ref, map.has(ref) ? null : note);
        }
      }
    }
    return map;
  }

  function lookup(before, after, map) {
    if (!before) return { state: "added" };
    if (!after) return { state: "removed" };
    const found = new Set();
    for (const ref of before.refs) {
      if (map.has(ref)) found.add(map.get(ref));
    }
    if (!found.size) return { state: "absent" };
    if (found.has(null) || found.size > 1) return { state: "multiple" };
    const [note] = found;
    const actual = note.front + "\t" + note.back;
    if (actual === after.line) return { state: actual === before.line ? "same" : "applied", id: note.id };
    if (actual !== before.line) return { state: "edited" };
    const front = before.front.body !== after.front.body;
    const back = before.back.body !== after.back.body;
    const moved = before.front.time !== after.front.time || before.back.time !== after.back.time;
    if ((front && back) || (moved && (front || back))) return { state: "uncertain" };
    return { state: "review", change: front ? "front" : back ? "back" : "timing", id: note.id };
  }

  // Only expose the two local subtitle versions. Never return student edits
  // or Anki identifiers to the UI, log, summary or dry-run CLI.
  function preview(item) {
    if (!item) return null;
    const side = ({ body, time }) => Object.freeze({ body, time });
    return Object.freeze({ front: side(item.front), back: side(item.back) });
  }

  function categoryFor(state) {
    if (state === "review") return "review";
    return state === "same" || state === "applied" ? "settled" : "held";
  }

  // Compare the original review candidates, even when another note with the
  // same visible text takes one's place. Never return the old or new GUIDs.
  function inspect(entries, latest) {
    const reasons = { differentId: 0, applied: 0, edited: 0, absent: 0, multiple: 0 };
    let stable = 0;
    for (const { before, after, id } of entries) {
      const found = lookup(before, after, latest);
      if (found.id && found.id !== id) reasons.differentId++;
      else if (found.state === "review") stable++;
      else {
        check(Object.hasOwn(reasons, found.state), "selection");
        reasons[found.state]++;
      }
    }
    const changed = entries.length - stable;
    return Object.freeze({ checked: entries.length, stable, changed, reasons: Object.freeze(reasons) });
  }

  function compare(previous, corrected, current, { demo = false } = {}) {
    const a = snapshot(previous), b = snapshot(corrected);
    check(a.label === b.label && a.side === b.side, "lesson");
    const live = index(current, a.label);
    const totals = { review: 0, held: 0, settled: 0 };
    const counts = {
      review: 0, same: 0, applied: 0, added: 0, removed: 0, absent: 0,
      multiple: 0, edited: 0, uncertain: 0
    };
    const candidates = new Map(), rows = [];
    for (const key of new Set([...a.byKey.keys(), ...b.byKey.keys()])) {
      const before = a.byKey.get(key), after = b.byKey.get(key);
      const { state, change, id } = lookup(before, after, live);
      const category = categoryFor(state);
      if (state === "review") candidates.set(key, { before, after, id });
      totals[category]++;
      counts[state]++;
      rows.push(Object.freeze({ key, state, change, category, before: preview(before), after: preview(after) }));
    }

    // Whole-lesson totals and stable candidates answer different questions.
    // A switch in either direction can leave all three totals unchanged.
    function recheck(fresh) {
      const latest = index(fresh, a.label);
      const current = { review: 0, held: 0, settled: 0 };
      for (const { key } of rows) {
        const state = lookup(a.byKey.get(key), b.byKey.get(key), latest).state;
        current[categoryFor(state)]++;
      }
      return Object.freeze({ initial: totals, latest: Object.freeze(current),
        ...inspect([...candidates.values()], latest) });
    }

    // The second snapshot is checked again by contents AND identifier.
    // Reordering the export and edits to unrelated notes are harmless.
    function prepare(selected, fresh) {
      check(!demo, "demo");
      check(Array.isArray(selected) && selected.length > 0 && selected.length <= candidates.size &&
        new Set(selected).size === selected.length && [...selected].every(k => candidates.has(k)), "selection");
      const latest = index(fresh, a.label);
      const summary = inspect(selected.map(key => candidates.get(key)), latest);
      if (summary.changed) {
        const error = new Error("stale");
        error.summary = summary;
        throw error;
      }
      const lines = [], changes = new Map();
      for (const key of selected) {
        const entry = candidates.get(key);
        const { after, id } = entry;
        lines.push('"' + id + '"\t' + after.line);
        changes.set(key, entry);
      }
      const result = notesHeader + lines.join("\n") + "\n";
      check(new TextEncoder().encode(result).length <= maxBytes, "size");
      // Keep a reference version for future comparisons after a partial
      // import. Never fill it with unselected changes or personal edits.
      function verify(exported) {
        const imported = index(exported, a.label);
        for (const { before, after, id } of changes.values()) {
          const found = lookup(before, after, imported);
          check(found.state === "applied" && found.id === id, "unverified");
        }
        const next = Array.from(a.byKey, ([key, original]) => (changes.get(key)?.after || original).line);
        const baseline = header + next.join("\n") + "\n";
        check(new TextEncoder().encode(baseline).length <= maxBytes, "size");
        return baseline;
      }
      return Object.freeze({ text: result, verify });
    }
    return Object.freeze({ label: a.label, rows: Object.freeze(rows), counts: Object.freeze(counts),
      totals: Object.freeze(totals), recheck, prepare, patch: (selected, fresh) => prepare(selected, fresh).text });
  }

  return Object.freeze({ compare, decode, maxBytes });
})();

// Command-line interface. The browser embeds only the module above.
if (typeof module !== "undefined" && module.exports) {
  module.exports = CardUpdates;
  if (require.main === module) {
    // CLI fixture from build-updates.cjs
    const example = ["#separator:Tab\n#html:true\n#columns:Front\tBack\n<span>I fixed the bell.</span><br><small>Bike shop · A1 · 00:00:10.000</small>\t<span>车铃<br>我修好了。</span><br><small>Bike shop · B1 + B2 · 00:00:10.000</small>\n<span>Thanks!</span><br><small>Bike shop · A2 · 00:00:13.000</small>\t<span>谢谢！</span><br><small>Bike shop · B3 · 00:00:13.000</small>\n<span>Thanks!</span><br><small>Bike shop · A4 · 00:00:17.000</small>\t<span>多谢！</span><br><small>Bike shop · B4 · 00:00:17.000</small>\n","#separator:Tab\n#html:true\n#columns:Front\tBack\n<span>I fixed the bell.</span><br><small>Bike shop · A1 · 00:00:10.000</small>\t<span>车铃<br>我修好了。</span><br><small>Bike shop · B1 + B2 · 00:00:10.000</small>\n<span>Thank you!</span><br><small>Bike shop · A2 · 00:00:13.000</small>\t<span>谢谢！</span><br><small>Bike shop · B3 · 00:00:13.000</small>\n<span>Thanks!</span><br><small>Bike shop · A4 · 00:00:17.000</small>\t<span>太感谢了！</span><br><small>Bike shop · B4 · 00:00:17.000</small>\n","#separator:tab\n#html:true\n#guid column:1\nsample0\t<span>I fixed the bell.</span><br><small>Bike shop · A1 · 00:00:10.000</small>\t<span>车铃<br>我修好了。</span><br><small>Bike shop · B1 + B2 · 00:00:10.000</small>\nsample1\t<span>Thanks!</span><br><small>Bike shop · A2 · 00:00:13.000</small>\t<span>谢谢！</span><br><small>Bike shop · B3 · 00:00:13.000</small>\nsample2\t<span>Thanks!</span><br><small>Bike shop · A4 · 00:00:17.000</small>\t<span>多谢！ (my note)</span><br><small>Bike shop · B4 · 00:00:17.000</small>\n","#separator:tab\n#html:true\n#guid column:1\nsample0\t<span>I fixed the bell.</span><br><small>Bike shop · A1 · 00:00:10.000</small>\t<span>车铃<br>我修好了。</span><br><small>Bike shop · B1 + B2 · 00:00:10.000</small>\nnew13\t<span>Thanks!</span><br><small>Bike shop · A2 · 00:00:13.000</small>\t<span>谢谢！</span><br><small>Bike shop · B3 · 00:00:13.000</small>\nsample2\t<span>Thanks!</span><br><small>Bike shop · A4 · 00:00:17.000</small>\t<span>多谢！ (my note)</span><br><small>Bike shop · B4 · 00:00:17.000</small>\n"];
    const args = process.argv.slice(2);
    const trial = args.length === 1 && args[0] === "--demo";
    const again = args.length === 5 && args[0] === "--recheck";
    if (args.length === 1 && ["-h", "--help"].includes(args[0])) {
      console.log("Usage: node updates.cjs previous.tsv corrected.tsv notes.txt\n" +
        "       node updates.cjs --recheck previous.tsv corrected.tsv notes.txt fresh.txt\n" +
        "       node updates.cjs --demo\n" +
        "Print counts only. --recheck exits 1 if a previously reviewable note no longer matches.\n" +
        "Review individual changes and check a fresh notes export in updates.html.");
    } else if (!again && !trial && (args.length !== 3 || args[0].startsWith("--"))) {
      console.error("Expected three files or --recheck and four files. See node updates.cjs --help.");
      process.exitCode = 2;
    } else {
      const fs = require("node:fs");
      let stage = 0;
      try {
        const inputs = trial ? example : (again ? args.slice(1) : args).map(file => {
          stage++;
          const stat = fs.statSync(file);
          if (!stat.isFile() || stat.size > CardUpdates.maxBytes) throw Error("size");
          return CardUpdates.decode(fs.readFileSync(file));
        });
        stage = 0;
        const [a, b, current, fresh] = inputs;
        const plan = CardUpdates.compare(a, b, current, { demo: trial });
        if (again || trial) {
          const results = plan.recheck(fresh);
          console.log(JSON.stringify({ format: "weaver/recheck-1", demo: trial, ...results }, null, 2));
          if (again && results.changed) process.exitCode = 1;
        } else {
          const { totals, counts } = plan;
          console.log(JSON.stringify({ format: "weaver/update-counts-1", totals, counts }, null, 2));
        }
      } catch (error) {
        const known = ["size", "utf8", "weaver", "lesson", "repeated", "anki", "identifier"];
        console.error("Cannot compare" + (stage ? " input " + stage : "") + " (" +
          (known.includes(error.message) ? error.message : "read") + "). See the input guide in updates.html.");
        process.exitCode = 2;
      }
    }
  }
}
