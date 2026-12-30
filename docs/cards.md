# One card per phrase

[Try the bike conversation](https://damienharry.github.io/bilingual-subtitle-weaver/#cards) · [中文操作](#cn-cards) · [Main guide](../README.md)

Imagine turning the same clip into captions and a study deck. A good caption file must change when **either** speaker’s line changes. A good study card should usually contain the whole reply. The two tasks need different outputs.

The [English SRT](../examples/bike-en.srt) and [Chinese WebVTT](../examples/bike-zh.vtt) cover exactly the same five seconds. In the middle, “Sure.” runs from 3 to 4 seconds. The Chinese cut sits halfway through it.

- **Choice 1** puts “Sure.” with the question. The first card matches 2,500 ms and the second matches 2,000 ms.
- **Choice 2** puts “Sure.” with “Bring it back by six.” The first card matches 2,000 ms and the second matches 2,500 ms.

Both ways score 4,500 ms. Only the second keeps the answer together. Move the cut [1 ms earlier](https://damienharry.github.io/bilingual-subtitle-weaver/#earlier) or [1 ms later](https://damienharry.github.io/bilingual-subtitle-weaver/#later). One choice now wins by 2 ms. The words have stayed the same.

![Subtitle Weaver highlighting both choices for the same reply](cards-en.png)

## Try a complete round trip

1. Open **Study cards** and select **Borrow a bike**. With an offline copy you can also open `index.html#cards`.
2. Choose **A2** and compare the two groups. Lock **A2+A3/B2**. The next calculation also settles **A1/B1**.
3. Choose **Show answer**. Try **Swap sides** if you want to recall the English from the Chinese. The first side in the TSV follows this switch.
4. Save **Pairs JSON**. Choose **Clear locks**, then **Resume from a pairs JSON**. Select the file, confirm the lesson and apply the saved choices.
5. Give the lesson an optional label under **Import into Anki**. Download **Anki TSV**. Use your own label again if you plan to update the same lesson.

Try [Two thank-yous](https://damienharry.github.io/bilingual-subtitle-weaver/#thanks) for a phrase with two translations. Each “Thanks!” carries the original cue number and start time so the two fronts differ. A bell caption stays unpaired. In the [lake example](https://damienharry.github.io/bilingual-subtitle-weaver/#joined), playback displays B3 across two intervals. The study deck includes B3 once.

## Use your own tracks

Open two UTF-8 files together or paste them in **Timing**. The first track is A. Align B first if you see a constant offset or a changing lag. Switching tabs shares those corrections. A change in timing, the input files or the grouping rules clears the locks, so save the JSON first.

- Select **Tied** to find lines whose best group depends on a choice. Clicking one shows the cost of each alternative. A zero cost means at least one current optimum includes this choice.
- **Lock** fixes the full group. **Leave out** holds a cue out of the deck. Both can change which other choices are possible. Use **Undo** to remove the most recent decision, or select a locked cue to undo that one.
- **Unpaired** lists cues that are single in every optimum. Unpaired lines stay in the regular subtitle export. If you need a language on its own, keep the original input files.
- With unresolved ties, you can rehearse one example plan. **Stable only** is available if any cards survive in every optimum. To export the complete deck, resolve the remaining ties.
- The small timeline shows the current neighbourhood. Dense passages can exceed its lane count. Use the full searchable list for every cue that survived timing correction.

### Import in Anki Desktop

Choose **File → Import** and inspect the preview. The UTF-8 text file provides tab, HTML and column headers. Use a **Basic** note type with the first column mapped to Front and the second to Back. Leave HTML processing enabled so line breaks and small cue references render. No media files are required.

Each note uses fixed field markup. Subtitle text and the lesson label are escaped, including special syntax such as `[sound:…]`. Check the duplicate policy in the import window. Anki can use the first field to decide whether to update notes. A distinct label per lesson helps keep identical phrases at the same time in different lessons apart. Edits to the front, position or direction can create new notes. Back up an existing collection before bulk updates.

If you already study these cards, use the [correction guide](updates.md) to compare an original labeled TSV, revised TSV and Anki notes export. The [interactive example](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#en) keeps a personal edit on one of two identical replies.

See the [Anki manual on text imports](https://docs.ankiweb.net/importing/text-files.html). Subtitle Weaver is an independent tool.

### Resume without sharing the words

A `subtitle-weaver/cards-1` JSON contains the corrected cue numbers and times on both tracks, count of dropped cues, rules, lock list and grouping results. It omits file names, dialogue and lesson labels. Timing patterns can still identify a recording. Review the JSON before sharing it. The TSV and subtitle exports **do** contain the words.

To resume, reopen the two tracks in the same order and apply the same timing adjustments. The tool compares the surviving cue numbers and every adjusted boundary, including unpaired lines. It checks the count of dropped cues. It then revalidates the locks and calculates the results again. A changed boundary stops the import. Translations edited in place can reuse a review. Two different lessons with identical cue positions and times can also match. Verify the text before applying. The report does not authenticate a lesson or recreate a lost subtitle file.

## Run without a browser

Run from the project root with Node 22 or 24. These examples each create a new output file. Output paths may not already exist.

```sh
node weave.cjs examples/bike-en.srt examples/bike-zh.vtt --format cards
node weave.cjs examples/bike-en.srt examples/bike-zh.vtt --format cards --keep A2+A3/B2 --check -o choices.json
node weave.cjs examples/bike-en.srt examples/bike-zh.vtt --format anki --restore choices.json --label Bicycle -o lesson.tsv
node weave.cjs examples/lake-en.srt examples/lake-zh.vtt --shift -450 --snap 80 --format cards --keep A3+A4/B3,A5
```

- `--group 1` allows one-to-one pairs only. The default `--group 3` also allows two or three cues on one side. Set `--join-gap 750` to permit pauses up to 750 ms inside a group. The CLI accepts integer values from 0 through 3,000.
- `--keep A2+A3/B2,A5` joins A2 and A3 with B2 and holds A5 out. These numbers follow file order starting at 1. The embedded SRT identifiers are ignored. A skipped or dropped cue never renumbers the others.
- `--restore` reads the JSON and supplies the grouping rules and locks. Use it separately from `--group`, `--join-gap` or `--keep`. Timing corrections still come from the regular alignment options.
- With `--format cards --check`, exit 1 means the plan is empty or tied. Add `--min-lead 50` to flag leads under 50 ms. If the locks leave a single possible nonempty plan there is no runner-up and the check passes. A report is written even if a valid review needs attention.
- `--format anki` returns 1 for an unresolved tie or empty export. `--stable-only` explicitly allows a nonempty stable subset. `--flip` puts B on the front. An input, review or output error returns 2.

## How the comparison works

Each candidate contains one cue on at least one side. Every fragment must overlap its partner by a positive time. The fragments must be consecutive in chronological order and satisfy the pause limit. A plan can skip cues. It cannot reuse a cue or reverse the order of the groups in either language.

The score sums the A/B intersection durations inside the selected groups. A millisecond can count several times if a track has simultaneous speakers. **Bilingual coverage** counts each instant once and divides by the time any subtitle is visible. Neither number measures translation quality.

[The matcher](../lib/phrase-matching.cjs) sweeps cue positions and keeps the best earlier score and its exact path count in a Fenwick tree. A reverse sweep calculates what can follow each group. Joining the two summaries gives the best complete plan that includes that group. Skipped cues create no extra paths. A lock splits the problem into independent intervals, whose counts multiply. The preview selects one plan among all ties. A group is stable when its support equals the total number of best plans. Support is a count, without a probability model.

For a selected cue, the unpaired alternative can require an extra solve. The lead is the difference between the best and next distinct plan after locks, zero for ties and `null` when no other plan exists. Any different plan either adds a group outside the preview or removes at least one unlocked group. Both cases are checked.

The matching engine limits each run to 70,000 candidate groups, 1,200,000 pair visits, 12,000 locks and 8,192 bits per exact count. Very large ambiguity reports also have a size limit. Try shorter chapters or `--group 1` if needed. Ordinary playback exports use their own limits.

## Reproduce the checks

Run `node --test cards.test.cjs` and `node dev/card_oracle.cjs 20000`. The independent enumerator checks small timelines against every feasible plan, including manual choices. Run `python card_browser.py` with Playwright to exercise downloads and the offline page. The optional `python dev/import_anki.py` uses the Python `anki` package in a fresh temporary collection. It checks reimport behaviour and escaped fields without touching a personal profile.

## <a name="cn-cards"></a>中文操作

[打开借车示例](https://damienharry.github.io/bilingual-subtitle-weaver/#cards-zh) · [两句谢谢](https://damienharry.github.io/bilingual-subtitle-weaver/#thanks-zh) · [湖边对话](https://damienharry.github.io/bilingual-subtitle-weaver/#joined-zh)

![借车台词中，两种分组的总分相同。可逐组锁定并试背。](cards-zh.png)

1. 在「时间轴」校准两份字幕，切换到「学习卡片」。也可以直接打开两份 UTF-8 字幕。A 轨是时间基准。
2. 借车示例中，英文的 “Sure.” 占第 3 到第 4 秒，中文分界刚好在中间。无论把它归到前句还是后句，合计重叠都是 4,500 毫秒。向两侧各移动 1 毫秒，领先方案就会反转。请按语义决定。
3. 点「正中」，选择 A2，锁定 **A2+A3/B2**。这样可以把答应借车和约定还车时间放到一起。点「查看答案」，也可以交换正反面。
4. 筛选「待定」能看到其余分歧。分组必须保持两轨顺序，同一条字幕只能用一次。某侧最多合并三条连续台词，另一侧只能有一条，每条都要与对侧在时间上相交。「损失」表示本次选择让全局最高分减少的毫秒数。
5. 「一致」表示在当前规则和锁定条件下，每个最优方案都包含该组。若仍有并列，可以只导出一致项。没有一致项时请先作选择。完全没有配对的台词不会进卡组，原来的字幕合并功能仍会保留它们。
6. 导入 Anki 桌面版前可填写课程标签，区分不同课中同一位置的相同台词。用「文件 → 导入」，选基础笔记、制表符分隔、允许 HTML。核对字段顺序和重复项策略。字幕表格含台词，分享前请检查。
7. 选择「配对 JSON」可以保存进度。下次先打开相同的两轨、恢复时间校准，再导入 JSON。它只恢复分组规则和锁定项。应用前检查教材，时间相同的不同课程也可能匹配。JSON 不含台词、文件名和课程标签，时间信息仍可能暴露录音特征。

已学过的卡片可以按[修订指南](updates.md#chinese-updates)比对原始表格、修订版和 Anki 笔记。[体验两个“谢谢”](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#zh)，看看个人批注如何保留。

命令行的 `--format cards --check` 会对并列和空卡组返回 1。加上 `--min-lead 50` 可筛出领先不足 50 毫秒的方案。`--restore choices.json` 恢复选择，不能和 `--group`、`--join-gap`、`--keep` 同用。重新运行时仍需提供相同的时间校准参数。
