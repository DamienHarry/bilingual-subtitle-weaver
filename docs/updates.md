# Correct a subtitle you already study

[Try the example](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#en) · [Save the offline page](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/updates.html) · [Make study cards](cards.md) · [中文操作](#chinese-updates)

You imported a lesson last week. The two speakers both say “Thanks!” Now you want the first reply to read “Thank you!” and the second card has a reminder you typed in Anki.

Anki can use the first field to recognize a note. Change that field and a normal TSV import can add another card. The **Update Anki cards** page looks for the exact old fields in your notes export and reuses the [identifier Anki already assigned](https://docs.ankiweb.net/importing/text-files.html#guid-column). You review each change. Nothing connects to your collection.

[![A2 / B3 is eligible for a correction. A4 / B4 has a personal edit. No changes are selected.](updates-en.png)](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#en)

## Follow one correction

1. In **Example**, see A2/B3 at 13 seconds. The front changes and the back stays the same. Tick **Include change**.
2. Open **On hold**. The 17-second reply has a personal edit. Its two subtitle versions appear here. Your own version stays out of the preview.
3. **Review selection** still contains just the 13-second reply. The example cannot save an import file.

## Use your own lesson

**Back up your collection first.** Use this only with your own trusted exports from the same collection and the same two-field Basic note type. Do not edit the files in a spreadsheet.

| Input | How to get it |
| --- | --- |
| Original TSV | Keep the exact Weaver TSV you imported. When making a lesson, set a unique **Lesson label** under **Import into Anki**. The same label must appear on both fields. |
| Corrected TSV | Correct the subtitle, keep the same label and front language, then export **Anki TSV** again. A [pairs JSON](cards.md#resume-without-sharing-the-words) can restore choices when cue times are unchanged. |
| Anki notes | In Anki Desktop, select all Basic notes for this lesson, including duplicates. Export **Notes in Plain Text**. Include **HTML** and **unique identifier (GUID)**. Turn off tags, deck and note type. |

1. In **Use my files**, choose the three exports in order and press **Compare notes**. The app accepts UTF-8 files up to 16 MiB each and up to 50,000 exported notes.
2. Check the lesson, timestamps, wording and meaning. Tick each change you want and open **Review selection**. Selections persist across filters and pages.
3. Export the same notes again in Anki. Press **Check fresh export & save** and choose this latest export. A selected note that disappeared, changed identifier, changed text or gained a competing match stops the entire download.
4. Open **File → Import** in the same collection immediately. Choose `anki-corrections.txt`, set existing notes to **Update** and enable HTML. Check the preview for tab separation, the original Basic note type, column 1 as GUID, column 2 as Front and column 3 as Back. Cancel if the GUID is treated as regular text.
5. Check the import summary. Expect zero new notes. Check your edits and review dates before syncing. If you accepted only some corrections, keep the page open for step 6.
6. Optionally export the notes again and choose **Verify import & save baseline**. Every selected ID and both fields must match the intended correction. Use `study-baseline.tsv` as the original in your next comparison. It updates only selected rows and keeps the original wording elsewhere, without copying personal annotations or GUIDs. **Never import the baseline into Anki.**

**Exports can go stale.** The page cannot know when you exported, detect notes you omitted or verify that two lessons really belong together. A deleted note can be recreated. A stale file can overwrite an edit. Discard the update after editing, syncing or changing collections and start again. Files include private text and identifiers. The hosted page loads from GitHub Pages. The downloaded page works disconnected.

## How each decision works

- **To review** requires one unambiguous match for the same labeled, ordered group of cue numbers. Both current fields must match the original exactly. Either one side’s text changes while both starts stay fixed, or only the start times change.
- **On hold** includes edits in Anki, missing or competing matches, new or removed groups, both texts changing, or timing and words changing together. The tool writes no instructions to add or delete notes.
- **Up to date** includes identical versions and corrections already present in Anki. A split or merge can count as one old group and several new groups. Counts refer to groups.
- A missing label, invalid ID, repeated cue inside either subtitle version, mixed direction or unexpected column layout stops comparison. A completely rewritten note may lack a recognizable reference. Check your deck manually if the export is incomplete or use Anki’s editor for unlabeled notes.

## Same counts, same note?

[Try the identity check](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#identity). Choose **Recreate the note**. The new note has the same words and a different GUID. The table still shows 1 / 1 / 1 on both rows. Only one of the three notes needed review, and that is the one that changed.

[![Both totals are 1 / 1 / 1. A different note ID stops the update.](identity-en.png)](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#identity)

Switch to **Reorder the export**. The same totals now mean the original candidate still matches. The browser checks the selected notes against a fresh file on every save. A single mismatch blocks the entire selection. Choose a new export to compare again.

## Terminal and reproducible test

The standalone [counts tool](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/updates.cjs) needs Node.js 18 or later. It only prints JSON counts, with exit code 2 for a read or input error. It never writes an import.

```sh
node updates.cjs --demo
node updates.cjs original.tsv corrected.tsv notes.txt
node updates.cjs --recheck original.tsv corrected.tsv notes.txt fresh.txt
```

- `--demo` uses the fictional replacement and returns 0. Expect `checked = 1`, `stable = 0`, `changed = 1` and `reasons.differentId = 1`. The three-file command prints the initial counts.
- `--recheck` compares **every originally reviewable note** against a second export of the same lesson. It returns 1 if any of those notes changed and 0 otherwise, including the case `checked = 0`. A zero exit code does not approve new candidates or validate the whole deck. The CLI never produces an import file.
- `initial` and `latest` count all cue groups. The five reason counts refer only to the original candidates. A changed GUID on a recognized original or corrected pair counts as `differentId`. A recognized correction on the original ID counts as `applied`. Other changes, missing references and ambiguous matches count as `edited`, `absent` and `multiple`. Export order is irrelevant.
- Only aggregate counts and format flags are printed. Counts can still reveal lesson size or activity. No tool can check what happened after the latest export. Back up the collection first.

The [integration test](../dev/import_updates.py) creates three temporary collections from the [fictional bike shop subtitles](../examples/thanks-en.srt). With Python's `anki` package 26.11, a direct import of the correction added one extra note. Reviewing the same change updated one note, added zero and kept the student edit. The test checks note and card IDs, tags, due dates, intervals, review counts and lapses. Importing the same correction twice skipped the duplicate.

In the replacement test, Anki created a new note with the same fields after deletion. Importing the stale file into the test collection added a fourth note. The fresh check reported one changed ID and refused to create that file.

To reproduce, install `anki==26.11` in a separate Python environment and run `python dev/import_updates.py` from the repository. You do not need a real collection. Results from this small test do not predict every deck or Anki version.

## <a name="chinese-updates"></a>修订已经学过的卡片

[打开中文示例](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#zh) · [离线页面](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/updates.html) · [如何制卡](cards.md#cn-cards)

[试一下笔记重建](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#identity-zh)，切换「删掉再新建」和「仅调换顺序」。两者的统计都是 1 / 1 / 1，但前者会让旧修订指向已删除的笔记。

[![两次统计相同，笔记已更换，更新被拦下](identity-zh.png)](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#identity-zh)

`node updates.cjs --demo` 使用虚构示例，返回 0。`node updates.cjs --recheck original.tsv corrected.tsv notes.txt fresh.txt` 将最初所有待审核的笔记与新导出核对。原有待审核笔记发生变化返回 1，输入错误返回 2，否则返回 0。没有待审核项也返回 0。命令只显示汇总数字，不生成导入文件。网页保存时只复核已勾选的笔记。

[![同样说了两次谢谢，第 13 秒可以修订，第 17 秒有个人批注。](updates-zh.png)](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#zh)

直接重新导入改过正面的表格可能产生重复笔记。示例中，第 13 秒的 “Thanks!” 要改为 “Thank you!”。第 17 秒也说了谢谢，但你在 Anki 里写过批注，所以这张卡暂不修改。示例仅供体验。

1. **先备份 Anki 集合。** 保留最初导入的 Weaver 表格，以及用同一课程标签、同一正反方向导出的修订版。课程标签在「如何导入 Anki」里设置。原来没有标签的卡片请在 Anki 中手动修改。
2. 在桌面版 Anki 中选中本课全部 Basic 笔记，包含重复项。导出「纯文本笔记」，仅勾选 HTML 和唯一标识符（GUID），关闭标签、牌组和笔记类型。每份都是 UTF-8，最大 16 MiB，笔记最多 50,000 条。
3. 在「使用我的文件」中依次选择三份文件。核实每组字幕的含义后勾选需要的修订，点「只看已选修订」。个人修改、匹配不唯一、分组合并或拆分、双面文字同时改动、时间和文字一起变化都会保留原样。
4. 用同样的设置重新导出 Anki 笔记。点「选择最新导出并保存修订」。只要任何一条已选笔记的标识、内容或匹配情况改变，整个下载就会停止。
5. 立即将 `anki-corrections.txt` 导入原集合。核实使用原来的 Basic 类型、制表符、HTML 和「更新已有笔记」。第 1 列必须识别为 GUID，第 2、3 列分别是正面和背面。检查新增笔记数应为零，同步前核对复习记录。
6. 若仅采用了部分修订，可再次导出 Anki 笔记，点击「核对导入并保存比对文件」选择新文件。所选笔记的标识和两面内容必须全部与预期相符。保存的 `study-baseline.tsv` 仅更新已选记录，其余行沿用最初的字幕，不写入个人批注或 GUID。下次将它当作原版，请勿将它导入 Anki。

工具不能判断文件是否最新，也无法识别遗漏的笔记。旧文件可能覆盖后续编辑，已经删除的笔记也可能被重新创建。编辑、同步或切换集合后，请放弃旧文件并重新比对。更新文件含有私人内容和标识符，请勿分享或用电子表格编辑。
