"""Import checked-in synthetic subtitles into a new, temporary Anki collection only."""
import csv
from html.parser import HTMLParser
import importlib.metadata
from pathlib import Path
import subprocess
import tempfile

from anki.collection import Collection
from anki.import_export_pb2 import ImportCsvRequest


ROOT = Path(__file__).resolve().parents[1]


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_starttag(self, name, attrs):
        assert name in {"span", "br", "small"} and not attrs
        if name == "br":
            self.parts.append("\n")

    def handle_data(self, data):
        self.parts.append(data)


def plain(html):
    text = Text()
    text.feed(html)
    text.close()
    return "".join(text.parts)


def render(*inputs):
    return subprocess.run(["node", str(ROOT / "weave.cjs"), *inputs, "--format", "anki"],
                          cwd=ROOT, capture_output=True, check=True).stdout


def demo(name, *flags):
    return render(f"examples/{name}-en.srt", f"examples/{name}-zh.vtt", *flags)


def run(folder):
    collection = Collection(str(folder / "test.anki2"))
    total = 0
    try:
        def verify(body, expected):
            nonlocal total
            path = folder / "practice.txt"
            path.write_bytes(body)
            data = body.decode().splitlines()
            assert data[:3] == ["#separator:Tab", "#html:true", "#columns:Front\tBack"]
            rows = list(csv.reader(data[3:], delimiter="\t"))
            assert len(rows) == expected and all(len(r) == 2 for r in rows)
            meta = collection.get_csv_metadata(str(path), None)
            assert meta.is_html and meta.force_delimiter
            assert list(meta.column_labels) == ["Front", "Back"]
            request = ImportCsvRequest(path=str(path), metadata=meta)
            first = collection.import_csv(request)
            assert len(first.log.new) == expected
            total += expected
            assert collection.note_count() == collection.card_count() == total
            again = collection.import_csv(request)
            assert not again.log.new and len(again.log.duplicate) == expected
            assert collection.note_count() == collection.card_count() == total
            fields = [collection.get_note(n.id.nid).fields for n in first.log.new]
            assert sorted(fields) == sorted(rows)
            for n in first.log.new:
                card = collection.get_note(n.id.nid).cards()[0]
                assert not card.question_av_tags() and not card.answer_av_tags()
                assert "<img" not in card.question() and "<script" not in card.answer()
            return [[plain(field) for field in row] for row in fields]

        rows = verify(demo("bike", "--keep", "A2+A3/B2"), 2)
        assert any(x.startswith("Sure.\nBring it back by six.\nA2 + A3") and y.startswith("行。") for x,y in rows)
        rows = verify(demo("thanks"), 3)
        answers = {b.splitlines()[0] for a,b in rows if a.startswith("Thanks!\n")}
        assert answers == {"谢谢！","多谢！"}
        assert all("The bell rings" not in a for a,_ in rows)
        verify(demo("thanks", "--label", "Class 2"), 3)
        verify(demo("thanks", "--flip"), 3)
        verify(demo("lake", "--shift", "-450", "--snap", "80"), 4)
        verify(demo("watch", "--auto", "drift"), 24)

        # Test literal markup, tabs, media syntax and two-line text. The
        # only HTML interpreted by Anki should be our fixed field structure.
        a = folder / "quoted.srt"
        b = folder / "quote.vtt"
        source = '=call(12)\t中文 & "quotes" <img src=x>\n[sound:missing.mp3] {{c1::text}}'
        target = "🔔 <script>hi</script> & <needle>"
        a.write_text("1\n00:00:02,000 --> 00:00:03,000\n"+source+"\n",encoding="utf-8")
        b.write_text("WEBVTT\n\n00:02.000 --> 00:03.000\n"+target+"\n",encoding="utf-8")
        [[left,right]] = verify(render(a,b,"--label","Cafe & team"), 1)
        assert left.startswith(source+"\n") and right.startswith(target+"\n")
        print(f"Anki {importlib.metadata.version('anki')} · 7 imports, {total} notes, "
              f"{total} duplicates on reimport, no audio tags")
    finally:
        collection.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="weaver-anki-") as temp:
        run(Path(temp))
