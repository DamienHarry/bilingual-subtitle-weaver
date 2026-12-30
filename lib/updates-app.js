"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const translated = Array.from(document.querySelectorAll("[data-zh]"), el => [el, el.textContent]);
  const identityDemo = ["#identity", "#identity-zh"].includes(location.hash);
  let zh = location.hash === "#zh" || location.hash === "#identity-zh";
  let action = "different", stopped = null;
  const t = (en, cn) => zh ? cn : en;
  let demo = true, plan = null, filter = "all", page = 0;
  let generation = 0, busy = false, message = "", saved = 0;
  let verifyImport = null, verified = false;
  const picks = [$("old"), $("next"), $("now")];
  const selected = new Set(), limit = 6;
  const source = i => $("source" + i);

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function reason(code) {
    const labels = {
      front: ["Front changed", "正面修订"], back: ["Back changed", "背面修订"], timing: ["Time changed", "仅时间变化"],
      same: ["No change", "未改动"], applied: ["Already updated", "已更新"],
      added: ["New group", "新增配对"], removed: ["Old group", "原有配对"],
      absent: ["No match", "未找到原卡"], multiple: ["Ambiguous", "对应不唯一"],
      edited: ["Edited in Anki", "Anki 内容有改动"], uncertain: ["Check manually", "请手动核对"]
    };
    return t(...labels[code]);
  }

  function why(state) {
    const reasons = {
      added: ["No original with this group of cues. New notes are excluded.", "原版没有这一组编号。此工具不新增笔记。"],
      removed: ["No correction with these references. No notes will be deleted.", "新版没有这一组编号。不会删除任何笔记。"],
      absent: ["Neither side could be identified in the notes export.", "无法在导出的笔记中识别正反面的编号。"],
      multiple: ["More than one match for these cues. Check for copies and reused lesson labels.", "同一编号有多项匹配。请检查副本和重复的课程名。"],
      edited: ["Anki differs from both exports. Your version stays private and will be skipped.", "Anki 笔记与两个版本都不相同。个人内容不展示，不会导出。"],
      uncertain: ["Both sides changed, or text and timing changed together. Check the meaning in Anki.", "双面文字都改变，或文字和时间同时改变。请在 Anki 中核对原意。"],
      same: ["The original, correction and Anki note match.", "原版、修订版和 Anki 笔记一致。"],
      applied: ["The note already matches the correction.", "当前笔记已经与修订版一致。"]
    };
    return t(...reasons[state]);
  }

  // Mark the changed span, respecting emoji and combining characters.
  // Long lines and browsers without segmenters still show both full texts.
  function highlight(el, text, other) {
    if (text === other || Math.max(text.length, other.length) > 2000 || !Intl.Segmenter) return;
    const parts = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    const a = Array.from(parts.segment(text), x => x.segment);
    const b = Array.from(parts.segment(other), x => x.segment);
    let start = 0, end = 0;
    while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++;
    while (end + start < Math.min(a.length, b.length) && a.at(-end - 1) === b.at(-end - 1)) end++;
    if (start + end && start + end < a.length) {
      el.replaceChildren(a.slice(0, start).join(""),
        node("mark", "", a.slice(start, a.length - end).join("")), a.slice(a.length - end).join(""));
    }
  }

  function card(row) {
    const article = node("article", row.category);
    const header = node("div", "line");
    header.append(node("h3", "", row.key.replace("/", " / ")),
      node("span", "badge", reason(row.change || row.state)));
    article.append(header);
    const changes = node("div", "changes");
    for (const side of ["front", "back"]) {
      const name = side === "front" ? t("Front", "正面") : t("Back", "背面");
      const a = row.before?.[side], b = row.after?.[side];
      const diff = a && b && (a.body !== b.body || a.time !== b.time);
      const field = node("section", diff ? "new" : "");
      const heading = node("h4", "", name);
      field.append(heading);
      function show(part, label, changed) {
        const line = node("div", "field"), meta = node("div", "meta");
        const clock = node("span", "clock", part.time);
        meta.append(node("span", "", label), clock);
        const text = node("div", changed ? "text changed" : "text", part.body);
        text.dir = "auto";
        if (diff) {
          const other = part === a ? b : a;
          highlight(text, part.body, other.body);
          highlight(clock, part.time, other.time);
        }
        line.append(meta, text);
        field.append(line);
      }
      if (diff) {
        show(a, t("Original", "原版"), false);
        show(b, t("Corrected", "修订版"), true);
      } else {
        show(a || b, !b ? t("Original", "原版") : !a ? t("Corrected", "修订版") :
          t("Same in both files", "两版相同"), false);
      }
      changes.append(field);
    }
    article.append(changes);
    if (row.category === "review") {
      const label = node("label", "approve");
      const checkbox = node("input");
      checkbox.type = "checkbox";
      checkbox.value = row.key;
      checkbox.checked = selected.has(row.key);
      checkbox.disabled = busy;
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) selected.add(row.key);
        else selected.delete(row.key);
        saved = 0;
        message = "";
        if (filter === "selected") {
          if (!selected.size) filter = "review";
          render();
          $("lesson").focus();
        }
        refresh();
      });
      label.append(checkbox, node("span", "", t("Include change", "选中此修订") + " · " + row.key));
      article.append(label);
    } else {
      article.append(node("p", "", why(row.state)));
    }
    return article;
  }

  function render() {
    $("area").hidden = !plan;
    if (!plan) {
      $("list").replaceChildren();
      $("lesson").textContent = "";
      return;
    }
    $("lesson").textContent = plan.label;
    for (const button of $("filters").children) {
      const kind = button.dataset.filter;
      button.setAttribute("aria-pressed", String(kind === filter));
      button.firstElementChild.textContent = kind === "all" ? plan.rows.length : plan.totals[kind];
    }
    const sortKey = { review: 0, held: 1, settled: 2 };
    const query = $("search").value.trim().toLowerCase();
    const results = plan.rows.filter(row => (filter === "all" || row.category === filter ||
      (filter === "selected" && selected.has(row.key))) &&
      (!query || [row.key, row.before?.front.body, row.before?.back.body,
        row.after?.front.body, row.after?.back.body].some(s => s?.toLowerCase().includes(query))));
    results.sort((a, b) => sortKey[a.category] - sortKey[b.category]);
    const pages = Math.max(1, Math.ceil(results.length / limit));
    page = Math.min(Math.max(page, 0), pages - 1);
    $("list").replaceChildren(...results.slice(page * limit, (page + 1) * limit).map(card));
    $("info").textContent = results.length ?
      (query || filter !== "all" ? t(results.length + " matching groups", "符合条件的配对共 " + results.length + " 组") : "") :
      t("No matching cues. Try another filter or search.", "没有找到配对，请更换筛选项或搜索词。");
    $("pager").hidden = pages === 1;
    $("position").textContent = (page + 1) + " / " + pages;
    $("prev").disabled = page === 0;
    $("more").disabled = page === pages - 1;
  }

  const errors = {
    size: ["Use smaller files. Each file must fit in 16 MiB and the Anki export in 50,000 notes.", "请缩小文件。每份最多 16 MiB，Anki 笔记最多 50,000 条。"],
    utf8: ["Use UTF-8 exports without invalid characters.", "请使用没有错误字符的 UTF-8 导出文件。"],
    weaver: ["Use two original Weaver TSVs with lesson labels. Check their headers, times and markup.", "请使用两份带有课程名的 Weaver 原始表格，检查文件头、时间和格式。"],
    lesson: ["Both TSVs must use the same lesson label and card direction.", "两份表格的课程名和正反方向必须完全一致。"],
    repeated: ["A cue occurs in more than one group. Re-export each version separately.", "存在编号重复。请分别重新导出两个版本。"],
    anki: ["Export Basic notes as plain text with HTML and GUIDs only. Exclude tags, deck and note type.", "请将 Basic 笔记导出为纯文本，仅含 HTML 和 GUID。关闭标签、牌组和笔记类型。"],
    identifier: ["A GUID is invalid or repeated. Re-export from Anki without editing the file.", "唯一标识符无效或重复。请从 Anki 重新导出，不要编辑文件。"],
    stale: ["A selected note changed, disappeared or has another ID. No file was created. Compare again with a fresh export.", "所选笔记已更改、消失或标识符不同。未生成文件。请用最新导出重新比对。"],
    unverified: ["The selected changes and IDs could not all be verified. No baseline saved. Check the import in Anki.", "未能核实所有选中项及其标识。未保存比对文件，请在 Anki 中检查导入结果。"],
    file: ["Could not read these files or prepare the download. Select the files again.", "无法读取文件或准备下载，请重新选择文件。"]
  };

  function practice() {
    $("trial").hidden = !demo;
    if (!demo || !plan || !$("trial").open) return;
    const notes = example[2];
    const lines = notes.trimEnd().split("\n");
    const options = {
      different: notes.replace("sample1\t", "new13\t"),
      edit: notes.replace("Thanks!", "Thanks! (class)"),
      done: notes.replace("Thanks!", "Thank you!"),
      same: [...lines.slice(0, 3), ...lines.slice(3).reverse()].join("\n") + "\n",
    };
    const report = plan.recheck(options[action]);
    const table = $("trialCounts");
    table.replaceChildren();
    for (const key of ["initial", "latest"]) {
      const row = node("tr");
      const label = node("th", "", key === "initial" ? t("First", "最初") : t("Fresh", "最新"));
      label.scope = "row";
      row.append(label);
      for (const field of ["review", "held", "settled"]) row.append(node("td", "", String(report[key][field])));
      table.append(row);
    }
    for (const button of $("trial").querySelectorAll("[data-case]")) {
      button.setAttribute("aria-pressed", String(button.dataset.case === action));
    }
    const verdict = $("verdict");
    verdict.dataset.stable = String(report.stable === 1);
    verdict.querySelector("strong").textContent = report.stable ?
      t("Same note, same text", "原笔记、原内容") : t("Stop before importing", "暂停导入");
    verdict.querySelector("p").textContent = report.reasons.differentId ?
      t("Both exports read 1 / 1 / 1. The words match, but the new note has a different ID. An old update could recreate the deleted note.",
        "两次统计都是 1 / 1 / 1。内容一样，新笔记的标识却变了。旧的更新文件可能把删掉的笔记重新建出来。") :
      report.reasons.edited ? t("The text changed after review. Check the edit in Anki before deciding what to keep.",
        "审阅后笔记又有修改。请先在 Anki 中核对，决定保留哪些内容。") :
      report.reasons.applied ? t("The same note already contains the correction. Compare again to avoid a redundant update.",
        "原笔记已经应用了这次修订。请重新比对，避免重复更新。") :
      t("File order changed. The note still has the same ID and contents. Check the correction itself before approving it.",
        "文件顺序变了，笔记的标识和内容都没变。确认修订本身无误后再决定是否更新。");
  }

  function stoppedSummary() {
    if (!stopped) return "";
    const titles = {
      differentId: t("Different ID", "标识不同"), edited: t("Text changed", "内容有修改"),
      absent: t("No match", "找不到笔记"), multiple: t("Ambiguous", "对应多条笔记"),
      applied: t("Already corrected", "已完成修订")
    };
    return " " + Object.entries(titles).filter(([k]) => stopped.reasons[k])
      .map(([k, title]) => title + " " + stopped.reasons[k]).join(" · ");
  }

  function refresh() {
    $("files").hidden = demo;
    $("story").hidden = !demo;
    $("trial").hidden = !demo;
    $("demo").setAttribute("aria-pressed", String(demo));
    $("mine").setAttribute("aria-pressed", String(!demo));
    for (const [i, button] of picks.entries()) {
      const ready = !!source(i).files.length;
      button.classList.toggle("ready", ready);
      button.querySelector("small").textContent = ready ? t("Selected · Replace", "已选 · 更换") :
        t("Choose a file", "选择文件");
    }
    $("compare").disabled = busy || picks.some((_, i) => !source(i).files.length);
    $("error").textContent = message ? t(...errors[message]) + stoppedSummary() : "";
    $("status").textContent = busy ? t("Checking files…", "正在核对文件…") :
      saved && !verified && !message ? t("Prepared " + saved + " update(s). Check the mappings and import into the same collection now.",
        "已准备 " + saved + " 条修订，请检查字段映射并立即导入原集合。") : "";
    $("count").textContent = String(selected.size);
    $("finish").hidden = !saved;
    $("confirmed").hidden = !verified;
    $("afterHelp").hidden = !verifyImport;
    $("after").disabled = busy;
    $("show").hidden = !selected.size;
    $("show").setAttribute("aria-pressed", String(filter === "selected"));
    $("nextstep").textContent = demo ?
      t("Practice only. Use your own exports to save changes.", "仅供体验。使用自己的文件才能保存修订。") :
      selected.size ? t("Includes selections on other pages. Export your notes again, then choose the new file below.",
        "包含其他页面已选的修订。请重新导出 Anki 笔记，再点下方按钮选择新文件。") :
        t("Choose a correction to enable the final check.", "勾选一条修订即可进行最后核对。");
    $("jump").hidden = demo || !selected.size;
    $("jump").textContent = t("Selected changes", "已选修订") + " · " + selected.size;
    $("recheck").hidden = demo;
    $("recheck").disabled = busy || !selected.size;
  }

  function localize() {
    document.documentElement.lang = t("en", "zh");
    document.title = t("Update Anki cards", "修订 Anki 卡片") + " · Subtitle Weaver";
    $("lang").textContent = t("中文", "English");
    $("lang").lang = t("zh", "en");
    for (const [el, en] of translated) el.textContent = t(en, el.dataset.zh);
    practice();
    refresh();
    render();
  }

  function reset(clearFiles) {
    ++generation;
    stopped = null;
    action = "different";
    $("trial").open = false;
    busy = false;
    plan = null;
    saved = 0;
    message = "";
    filter = "all";
    page = 0;
    selected.clear();
    $("search").value = "";
    $("latest").value = "";
    $("imported").value = "";
    verifyImport = null;
    verified = false;
    if (clearFiles) {
      for (const i of picks.keys()) source(i).value = "";
      $("guide").open = true;
    }
    if (demo) plan = CardUpdates.compare(...example, { demo: true });
    refresh();
    render();
  }

  async function read(file) {
    if (!file || file.size > CardUpdates.maxBytes) throw Error("size");
    return CardUpdates.decode(await file.arrayBuffer());
  }

  function save(text, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 12000);
  }

  async function check(fresh) {
    if (busy || demo) return;
    if (!fresh) reset(false);
    const turn = ++generation;
    busy = true;
    stopped = null;
    saved = 0;
    message = "";
    refresh();
    render();
    try {
      if (fresh) {
        const latest = await read(fresh);
        if (turn !== generation) return;
        const patch = plan.prepare([...selected], latest);
        save(patch.text, "anki-corrections.txt");
        verifyImport = patch.verify;
        saved = selected.size;
        selected.clear();
        // Force a new comparison before another download.
        plan = null;
        for (const i of picks.keys()) source(i).value = "";
        $("search").value = "";
        $("guide").open = true;
      } else {
        const data = await Promise.all(picks.map((_, i) => read(source(i).files[0])));
        if (turn !== generation) return;
        plan = CardUpdates.compare(...data);
        $("guide").open = false;
      }
    } catch (e) {
      if (turn !== generation) return;
      message = Object.hasOwn(errors, e.message) ? e.message : "file";
      if (message === "stale") {
        stopped = e.summary;
        plan = null;
        selected.clear();
        source(2).value = "";
        $("guide").open = true;
      }
    } finally {
      if (turn === generation) {
        busy = false;
        refresh();
        render();
        $(message ? "error" : saved ? "status" : "lesson").focus();
      }
    }
  }

  for (const [i, button] of picks.entries()) {
    button.onclick = () => source(i).click();
    source(i).onchange = () => reset(false);
  }
  $("compare").onclick = () => check(null);
  $("recheck").onclick = () => $("latest").click();
  $("latest").onchange = () => {
    const file = $("latest").files[0];
    $("latest").value = "";
    if (file && selected.size) check(file);
  };
  $("after").onclick = () => $("imported").click();
  $("imported").onchange = async () => {
    const file = $("imported").files[0];
    $("imported").value = "";
    if (!file || !verifyImport || busy) return;
    const turn = ++generation;
    busy = true;
    message = "";
    refresh();
    try {
      const data = await read(file);
      if (turn !== generation) return;
      save(verifyImport(data), "study-baseline.tsv");
      verifyImport = null;
      verified = true;
    } catch (e) {
      if (turn === generation) message = Object.hasOwn(errors, e.message) ? e.message : "file";
    } finally {
      if (turn === generation) {
        busy = false;
        refresh();
        $(message ? "error" : "confirmed").focus();
      }
    }
  };
  $("show").onclick = () => {
    filter = filter === "selected" ? "all" : "selected";
    $("search").value = "";
    page = 0;
    refresh();
    render();
    $("lesson").focus();
  };
  $("jump").onclick = () => $("show").focus();
  $("clear").onclick = () => { reset(true); $("old").focus(); };
  $("mine").onclick = () => { if (demo) { demo = false; reset(true); } };
  $("demo").onclick = () => { if (!demo) { demo = true; reset(true); } };
  $("trial").ontoggle = practice;
  for (const button of $("trial").querySelectorAll("[data-case]")) {
    button.onclick = () => { action = button.dataset.case; practice(); };
  }
  $("lang").onclick = () => {
    zh = !zh;
    const hash = demo && $("trial").open ? (zh ? "#identity-zh" : "#identity") : (zh ? "#zh" : "#en");
    try { history.replaceState(null, "", hash); }
    catch { location.hash = hash; }
    localize();
  };
  window.addEventListener("hashchange", () => { zh = location.hash === "#zh"; localize(); });
  $("search").oninput = () => { page = 0; render(); };
  $("prev").onclick = () => { page--; render(); $("lesson").focus(); };
  $("more").onclick = () => { page++; render(); $("lesson").focus(); };
  for (const button of $("filters").children) {
    button.onclick = () => { filter = button.dataset.filter; page = 0; refresh(); render(); };
  }
  window.addEventListener("pagehide", () => { demo = true; reset(true); });
  reset(true);
  $("trial").open = identityDemo;
  localize();
})();
