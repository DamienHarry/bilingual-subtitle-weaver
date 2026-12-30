# Bilingual Subtitle Weaver

**Merge SRT and WebVTT by time, even when two languages split the dialogue differently.** Check a fixed offset or a playback rate change, then preview the result before applying it. Keep both languages in one file, make an edit list or create Anki cards after resolving ambiguous phrases. Works offline in a browser or with Node.js.

[**Try the bilingual demo**](https://damienharry.github.io/bilingual-subtitle-weaver/) · [**Download HTML · v1.2.0**](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/bilingual-subtitle-weaver.html) · [Correct my Anki cards](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#en) · [Try the drift demo](https://damienharry.github.io/bilingual-subtitle-weaver/#drift) · [Try Anki cards](https://damienharry.github.io/bilingual-subtitle-weaver/#cards) · [Command line](#command-line) · [Current source ZIP](https://github.com/DamienHarry/bilingual-subtitle-weaver/archive/refs/heads/main.zip) · [中文说明](#chinese-guide) · [Issues](https://github.com/DamienHarry/bilingual-subtitle-weaver/issues)

[![After a 450 ms correction and 80 ms snap, cues A3 and A4 share translation B3. A5 remains a sound caption.](example.svg)](https://damienharry.github.io/bilingual-subtitle-weaver/)

**Offline use** · Download `bilingual-subtitle-weaver.html` and open it in a modern browser for offset estimation, grouped preview and Anki cards. No installation is required. To use the current source ZIP, extract it and open `index.html`.

[Release notes](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/tag/v1.2.0) · [SHA-256 checksums](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/SHA256SUMS.txt) · [Earlier versions](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases)

## A one-minute example

Open the demo, or extract the ZIP and open `index.html` in a modern browser. The sample combines six English cues with four Chinese cues.

1. Choose **Reset timing**. The translation starts 450 ms late. The review shows 15 intervals with some single-language fragments.
2. Select **Find offset**. All eight distinct edges in the smaller track align within 110 ms. Confirm **Use -450 ms** or enter that value manually. This leaves two flashes shorter than 300 ms.
3. Set **Snap B edges to A** to `80 ms`. You now have six intervals, including five bilingual intervals and one sound caption. The same Chinese sentence stays visible across two English cues.
4. Choose **SRT** or **WebVTT**. The download contains all intervals, regardless of the current review filter. **Timing report** exports a separate JSON file without filenames or dialogue.

| Interval | Track A above the aligned track B |
| --- | --- |
| 00:08.500 – 00:10.900 | Then a heron lifted off<br>忽然，一只苍鹭振翅飞过山脊。 |
| 00:10.900 – 00:13.400 | and crossed the ridge.<br>忽然，一只苍鹭振翅飞过山脊。 |
| 00:14.000 – 00:15.600 | [Wind in the reeds] |

## Estimate a constant shift

Choose **Offset & rate → Find offset**. Leave **B time scale** at × 1 for an ordinary shift. No change is applied until you confirm it. The estimate uses only cue times, with separate votes for start and end edges within ±120 seconds. It samples candidate offsets, checks them against the complete timelines and refines them with the median matched offset.

At least three starts and three ends must match. Ambiguous or weak candidates produce no suggestion. The percentage of matching edges is relative to the smaller count of distinct edges of each type. The estimate cannot judge whether the words match. Check both ends of the video, especially with repetitive dialogue, title cards, different cuts or drift. Use two anchors if the offset changes over time.

## When the end is out of sync

[Open the drift example](https://damienharry.github.io/bilingual-subtitle-weaver/#drift). In this fictional field recording, two languages cover the same bird count. A constant shift lines up only 3 of 48 edges. The suggested clock change lines up all 48.

1. Open **Drift demo** or load [watch-en.srt](examples/watch-en.srt) and [watch-zh.vtt](examples/watch-zh.vtt) and select **Check drift**. The preview compares timing only. The original settings still apply.
2. Check the early, middle and late matches. A time multiplier of `24/25` followed by `+750 ms` raises the bilingual share of caption time from **10.3% to 100%** in this example.
3. Choose **Apply both**. Jump to **First**, **Middle** and **Last** above the review list. The 24 English cues and their translations now share identical intervals. Use **Reset timing** to undo the calibration.

[![The drift preview compares 3 offset-only matches with 48 after a time scale change.](docs/drift-en.png)](https://damienharry.github.io/bilingual-subtitle-weaver/#drift)

**How to read the two timelines.** The upper timeline is a time window around the selected interval. When there are at least 12 review intervals, the lower strip shows them in the current filter order. It omits silent gaps. Orange marks track A, teal marks B. Drag the handle or use the arrow, Home and End keys. Long lists are grouped into at most 96 columns.

**What the clock check can infer.** It evaluates the original rate and six ratios between 24000/1001, 24 and 25 fps. It always multiplies B timestamps first and adds the offset afterwards. The result describes timing alone. It cannot identify the actual frame rate or verify the translation.

Both tracks need at least 18 distinct starts and 18 distinct ends spanning eight minutes. For each edge type, the smaller set is divided into thirds by position. At least half of each third and 68% of all possible edges must align within 110 ms, with median error at most 65 ms. The rate must improve on the offset-only result and stand out from other candidates. Short clips, repeated timing patterns and different cuts can be inconclusive. Use **Two anchors** for other steady rates.

## When both tracks match but the words do not

[Try the five-second conversation](https://damienharry.github.io/bilingual-subtitle-weaver/#cards). Both languages cover every instant. Where does “Sure.” belong? Two ways of making cards each score 4,500 ms. Moving a single cut by 1 ms in either direction changes which answer wins.

[![Select A2, compare two possible groupings and lock the reply that makes sense.](docs/cards-en.png)](https://damienharry.github.io/bilingual-subtitle-weaver/#cards)

Choose **A2** and lock **A2+A3/B2** to keep the reply together. Rehearse both sides and export an Anki TSV. You can also save a text-free pairs JSON and [resume the same choices in a browser or CLI](docs/cards.md). For repeated phrases, try [Two thank-yous](https://damienharry.github.io/bilingual-subtitle-weaver/#thanks).

## Correct a card you already study

[Try the two replies](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#en) · [Save the updates page](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/updates.html) · [Walkthrough and screenshots](docs/updates.md)

Two cards say “Thanks!” Change the first at 13 seconds to “Thank you!” and keep a personal edit on the second at 17 seconds. A normal import can create an extra note when you change the front. In the [temporary Anki test](dev/import_updates.py), the reviewed update kept all three cards, their IDs and their review schedules.

Keep your original labeled TSV. Compare it against the correction and an Anki Desktop notes export with HTML and unique IDs. **Back up first.** Choose individual changes and recheck a fresh export before importing into the same collection. A stale file can overwrite edits or recreate deleted notes. The example cannot save an import.

For [counts only](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/updates.cjs), run `node updates.cjs original.tsv corrected.tsv notes.txt`. The standalone command prints no dialogue, note identifiers or filenames.

**Same counts, same note?** [Recreate a note without changing the words](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#identity). Both exports show one to review, one on hold and one up to date. The original note has gone. In a temporary Anki collection, importing the old correction in this situation created a fourth note. [Try the counts-only check](docs/updates.md#same-counts-same-note) with `node updates.cjs --demo`.

## Review only the problem clips

In **Lake demo**, set snap to **Off** and leave the offset at `-450 ms`. Filter **Under 300 ms**, choose 250 ms padding per side, then download **Review clips · CSV**. The two short flashes become two review windows totalling **1.080 seconds**.

The CSV has `in_ms,out_ms` columns on the aligned timeline. Adjacent and overlapping padded ranges are merged. Padding stops at zero and at the end of the last subtitle. Padding may include nearby dialogue. The CSV carries timestamps only. SRT, WebVTT and JSON exports still cover the entire result.

## Command line

Use Node.js 22 or 24. No packages are required. Run these commands in the project directory. The default JSON contains timing counts and the applied settings. The two `--auto` options below explicitly request automatic fitting.

```sh
node weave.cjs examples/watch-en.srt examples/watch-zh.vtt --auto drift
node weave.cjs examples/lake-en.srt examples/lake-zh.vtt --auto offset --format srt -o merged.srt
node weave.cjs examples/lake-en.srt examples/lake-zh.vtt --auto offset --format clips --filter short --pad 250 -o flash.csv
node weave.cjs examples/bike-en.srt examples/bike-zh.vtt --format cards --keep A2+A3/B2 --check -o choices.json
node weave.cjs examples/bike-en.srt examples/bike-zh.vtt --format anki --restore choices.json -o study.tsv
```

If [Cutline Conform](https://github.com/DamienHarry/cutline-conform) is in a sibling folder, run `python ../cutline-conform/conform.py merged.srt flash.csv -o review.srt`. This remaps the subtitles for the corresponding two clips. Cut the recording separately using the same list. Cutline accepts up to 10,000 ranges and 20,000 input cues.

- Set `--scale 24/25 --shift 750` to reproduce the drift example without estimation. Use `--anchors 1,1,24,24` to align the first and last cue starts instead.
- Use `--snap 80` after the offset to remove both short flashes in the lake example. Use `--format vtt --flip` to put B above A, or `--format timing` for interval times and cue numbers.
- Run `node weave.cjs --help` for all filters. `-o` creates a new file and refuses to overwrite. Without it, output goes to the terminal. Exit 1 signals a review condition, such as an inconclusive estimate, empty export or unresolved card choice. Exit 2 means an argument, input or output error.

## Work with your own files

Drop a UTF-8 subtitle file onto each track, drop both in order, or paste text. Loading your first file removes the sample pair. Loading another file resets all timing adjustments. Original files stay untouched.

| Problem | Setting |
| --- | --- |
| B is consistently late | Use a negative offset in milliseconds. A is the reference. |
| B starts in sync but ends late | Try **Check drift** first. Or use **Two anchors**. Pick corresponding early and late cue starts by their one-based positions in each input file. |
| Brief one-language flashes | Inspect **Under 300 ms**. Try a small snap tolerance and check that it does not shorten intentional dialogue. |
| One language splits a line in two | Each interval contains every active cue. Cue numbers do not need to match. |
| Different cuts of a film | Align separate sections individually. Two anchors handle a constant rate and offset, not insertions or cuts. |

Two anchors map B times to A using `a1 + (b - b1) × (a2 - a1) / (b2 - b1)`, rounded to milliseconds. Both pairs must increase in time. Rates outside 0.5×–2× are rejected. Negative starts are clipped to zero, fully negative cues are dropped and counted. Snapping is optional and never reduces a cue to zero length.

Every start or end forms a boundary. Intervals are half-open. Silent gaps stay silent. The bilingual percentage measures time with both tracks visible divided by time with at least one track visible. It cannot judge translation quality.

## Formats and privacy

- Accepts ordinary **SRT** and **WebVTT** cue blocks with millisecond timestamps and blank lines between cues. Use UTF-8. The tool does not translate, transcribe or read video.
- Exports plain dialogue. Cue settings, original identifiers, style blocks and positioning are discarded. Common markup is simplified. Check output in the intended player, especially multi-speaker or styled captions.
- Limits per input are 4 MiB and 12,000 cues, with timestamps below 100 hours. Oversized lines, more than 24 simultaneous cues or excessive merged text trigger an error.
- Files are processed locally. No account, external scripts, analytics or persistent storage. Opening the hosted page contacts GitHub Pages. Use **Save app** or the ZIP for disconnected work.

## <a name="chinese-guide"></a>中文说明

[**下载 v1.2.0 单文件版**](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/bilingual-subtitle-weaver.html) · [版本说明](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/tag/v1.2.0) · [SHA-256 校验文件](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/SHA256SUMS.txt)

下载后用现代浏览器直接打开，即可使用时间校准、分组预览与 Anki 制卡。若选择源码 ZIP，请先解压再打开 `index.html`。

把两份中英文或其他语言的字幕按时间合并。即使两边分句不同，字幕也按实际出现的时段组合。工具不负责翻译或语音识别。

1. [试用在线示例](https://damienharry.github.io/bilingual-subtitle-weaver/)或[下载 ZIP](https://github.com/DamienHarry/bilingual-subtitle-weaver/archive/refs/heads/main.zip)，解压后打开 `index.html`。
2. 将基准字幕放入 A，待校准字幕放入 B。选择「偏移与校速 → 估算偏移」。示例会建议 `-450` 毫秒，确认后才生效。只比较开始和结束时间，在正负 120 秒内搜索。遇到重复节奏、证据不足时请改为手动校准。
3. 如果偏差逐渐变大，可先「检测漂移」，也可使用「双点校准」。从前后各找一句对应台词，按每个文件中从 1 开始的实际顺序填写序号。示例可用 1、1 和 6、4。
4. 选择「仅单轨」或「短于 300 ms」检查异常。必要时开启吸附，核对后导出。筛选会改变预览和复核片段 CSV，字幕导出包含所有时段。
5. 输出为纯文本。样式和定位信息会丢失，请保留原件。时间轴报告不含台词和文件名。

### 整段都有双语，回答却分错了

[试用借车示例](https://damienharry.github.io/bilingual-subtitle-weaver/#cards-zh)或查看[中文界面](docs/cards-zh.png)。两条字幕的双语覆盖率为 100%，但 “Sure.” 可以分到不同卡片里。中文分界前后移动 1 毫秒，得分领先的方案就会反转。

点「正中」，选择 A2 并锁定 **A2+A3/B2**，试背后可导出 Anki 表格。保存配对 JSON 可以跨设备继续，重新载入时要提供同样的两份字幕和时间校准。详见[学习卡片与进度恢复](docs/cards.md#cn-cards)。

### 已经学过的卡片如何修订

[体验两个“谢谢”](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#zh) · [下载修订工具](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.2.0/updates.html) · [中文步骤与截图](docs/updates.md#chinese-updates)

改了卡片正面再直接导入，可能多出一条笔记。先备份，依次选择最初带课程标签的表格、修订版和带 HTML 与 GUID 的 Anki 纯文本笔记。第 13 秒的 “Thanks!” 可以修正，第 17 秒有个人批注的卡片保持原样。重新导出笔记核对后，再立即导入原集合。过期文件可能覆盖修改或重建已删除的笔记。需要继续修订时，还可以核实导入结果，保存下次比对用的原版。

[统计没变，为什么还要暂停？](https://damienharry.github.io/bilingual-subtitle-weaver/updates.html#identity-zh) 第 13 秒的笔记删掉重建后，两次统计都是 1 / 1 / 1，但标识不同。临时集合中导入旧文件会多出第 4 条笔记。试试 `node updates.cjs --demo`，查看[两次导出的核对方法](docs/updates.md#chinese-updates)。

### 字幕越到后面偏得越多

[试用漂移示例](https://damienharry.github.io/bilingual-subtitle-weaver/#drift)或查看[中文界面](docs/drift-zh.png)。示例中只调偏移能对齐 3 个边界。先将 B 的时间乘以 `24/25`，再加 750 毫秒，就能对齐全部 48 个边界。双语时长占比从 10.3% 变为 100%。选择「应用两项」后，用「开头」「中段」「结尾」复核。下方短条按筛选顺序排布，省略空白时段。

两轨都需至少 18 个不同的开始时间和结束时间，各自跨度至少 8 分钟。工具会比较原速与六种常见时间比例。建议只反映时间匹配程度，不能确定实际帧率或翻译正确性。过短的片段、规律重复的时间和中途剪辑可能没有可靠结果。命令行在明确指定 `--auto drift` 或 `--auto offset` 时才自动应用估算。

回到湖边示例，保留 `-450 ms`，关闭吸附。点「短于 300 ms」，两端各留 250 毫秒，下载「复核片段」。两次短暂闪现合计需要复核 1.080 秒。CSV 只含筛选后的保留区间，重叠或相接的区间会合并。字幕与时间报告仍导出所有区间。[命令行示例](#command-line)演示如何将完整合并字幕交给 Cutline Conform，生成适配这两个片段的字幕。

## Development

Edit [lib/timing.cjs](lib/timing.cjs) for playback and [lib/phrase-matching.cjs](lib/phrase-matching.cjs) for study grouping. The timing interface lives in `index.html` outside the generated blocks. Edit the study pane and scripts in [lib](lib). Run the following from the project root.

```sh
node build.cjs
node build.cjs --check
node build-updates.cjs
node build-updates.cjs --check
node --test test.cjs cli.test.cjs cards.test.cjs updates.test.cjs
node dev/card_oracle.cjs
```

The tests cover generated timelines, clock changes, randomized clip lists, exact grouping and resume checks. For optional browser tests, install Python Playwright and run `python browser_test.py` and `python card_browser.py` with `TEST_ENGINE` set to `chromium`, `firefox` or `webkit`. The pages run from memory. See the [card checks](docs/cards.md#reproduce-the-checks) for an optional Anki import test.

The correction page embeds the comparison engine from [updates.cjs](updates.cjs), the [layout](lib/updates-view.html) and the [browser interface](lib/updates-app.js). Run `python dev/update_browser.py` for file selection, import checks and downloads in a browser. The optional [Anki check](docs/updates.md#terminal-and-reproducible-test) creates new temporary collections.

For a bug report, include the browser, alignment settings and two short **synthetic** subtitle samples. Do not post private transcripts or copyrighted subtitle files. Include a test for changes to parsing or timing.

[MIT license](LICENSE) · For shifting a single track, see [Subtitle Offset Studio](https://github.com/DamienHarry/subtitle-offset-studio).

[Automated tests](https://github.com/DamienHarry/bilingual-subtitle-weaver/actions/workflows/verify.yml) · [Browse more tools by task](https://damienharry.github.io/DamienHarry/tools.html)
