# Bilingual Subtitle Weaver

**Merge SRT and WebVTT by time, even when two languages split the dialogue differently.** Adjust a late translation, correct linear drift, and see every interval where only one track is visible. Runs entirely in a browser tab.

[**Try the bilingual demo**](https://damienharry.github.io/bilingual-subtitle-weaver/) · [v1.0.0 HTML](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.0.0/bilingual-subtitle-weaver.html) · [Current source ZIP](https://github.com/DamienHarry/bilingual-subtitle-weaver/archive/refs/heads/main.zip) · [中文说明](#中文说明) · [Issues](https://github.com/DamienHarry/bilingual-subtitle-weaver/issues)

[![After a 450 ms correction and 80 ms snap, cues A3 and A4 share translation B3. A5 remains a sound caption.](example.svg)](https://damienharry.github.io/bilingual-subtitle-weaver/)

**Current offline version** — Choose **Save app** in the demo or open `index.html` from the current ZIP. The original v1.0.0 HTML predates shift estimation. The [v1.0.0 release](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/tag/v1.0.0) includes the license and [SHA-256 checksum](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.0.0/SHA256SUMS.txt).

## A one-minute example

Open the demo, or extract the ZIP and open `index.html` in a modern browser. The sample combines six English cues with four Chinese cues.

1. Choose **Reset timing**. The translation starts 450 ms late. The review shows 15 intervals with some single-language fragments.
2. Select **Estimate shift from timing**. All eight distinct edges in the smaller track align within 110 ms. Confirm **Use -450 ms** or enter that value manually. This leaves two flashes shorter than 300 ms.
3. Set **Snap B edges to A** to `80 ms`. You now have six intervals, including five bilingual intervals and one sound caption. The same Chinese sentence stays visible across two English cues.
4. Choose **SRT** or **WebVTT**. The download contains all intervals, regardless of the current review filter. **Timing report** exports a separate JSON file without filenames or dialogue.

| Interval | Track A above the aligned track B |
| --- | --- |
| 00:08.500 – 00:10.900 | Then a heron lifted off<br>忽然，一只苍鹭振翅飞过山脊。 |
| 00:10.900 – 00:13.400 | and crossed the ridge.<br>忽然，一只苍鹭振翅飞过山脊。 |
| 00:14.000 – 00:15.600 | [Wind in the reeds] |

## Estimate a constant shift

Choose **Offset → Estimate shift from timing**. No change is applied until you confirm it. The estimate uses only cue times, with separate votes for start and end edges within ±120 seconds. It samples candidate offsets, checks them against the complete timelines and refines them with the median matched offset.

At least three starts and three ends must match. Ambiguous or weak candidates produce no suggestion. The percentage of matching edges is relative to the smaller count of distinct edges of each type. The estimate cannot judge whether the words match. Check both ends of the video, especially with repetitive dialogue, title cards, different cuts or drift. Use two anchors if the offset changes over time.

## Work with your own files

Drop a UTF-8 subtitle file onto each track, drop both in order, or paste text. Loading your first file removes the sample pair. Loading another file resets all timing adjustments. Original files stay untouched.

| Problem | Setting |
| --- | --- |
| B is consistently late | Use a negative offset in milliseconds. A is the reference. |
| B starts in sync but ends late | Use **Two anchors**. Pick corresponding early and late cue starts by their one-based positions in each input file. |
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

## 中文说明

要使用偏移估算，请打开在线示例后选择「离线版」，或从当前 ZIP 打开 `index.html`。也可[下载旧版 v1.0.0](https://github.com/DamienHarry/bilingual-subtitle-weaver/releases/download/v1.0.0/bilingual-subtitle-weaver.html)后，用浏览器直接打开。旧版未包含偏移估算。

把两份中英文或其他语言的字幕按时间合并。即使两边分句不同，字幕也按实际出现的时段组合。工具不负责翻译或语音识别。

1. [试用在线示例](https://damienharry.github.io/bilingual-subtitle-weaver/)或[下载 ZIP](https://github.com/DamienHarry/bilingual-subtitle-weaver/archive/refs/heads/main.zip)，解压后打开 `index.html`。
2. 将基准字幕放入 A，待校准字幕放入 B。选择「固定偏移 → 按时间估算偏移」。示例会建议 `-450` 毫秒，确认后才生效。只比较开始和结束时间，在正负 120 秒内搜索。遇到重复节奏、证据不足时请改为手动校准。
3. 如果偏差逐渐变大，请用「双点校准」。从前后各找一句对应台词，按每个文件中从 1 开始的实际顺序填写序号。示例可用 1、1 和 6、4。
4. 选择「仅单轨」或「短于 300 ms」检查异常。必要时开启吸附，核对后导出。筛选只改变预览，导出包含所有时段。
5. 输出为纯文本。样式和定位信息会丢失，请保留原件。时间轴报告不含台词和文件名。

## Development

Run `node --test test.cjs` on Node.js 18 or later. The tests read the engine directly from the shipped HTML and compare 300 generated timelines against an independent interval oracle. No npm install is needed.

For a bug report, include the browser, alignment settings and two short **synthetic** subtitle samples. Do not post private transcripts or copyrighted subtitle files. Include a test for changes to parsing or timing.

[MIT license](LICENSE) · For shifting a single track, see [Subtitle Offset Studio](https://github.com/DamienHarry/subtitle-offset-studio).

[Automated tests](https://github.com/DamienHarry/bilingual-subtitle-weaver/actions/workflows/verify.yml) · [Browse more tools by task](https://damienharry.github.io/DamienHarry/tools.html)
