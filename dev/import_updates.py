"""Try a subtitle correction in fresh, temporary collections only.

Run with Python's optional anki package and Node.js. No profile is opened.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from importlib.metadata import version
import json
import subprocess

from anki.collection import Collection
from anki.import_export_pb2 import ImportCsvRequest

ROOT = Path(__file__).resolve().parents[1]


def node(script, *files):
    return subprocess.run(["node", "-e", script, *files], cwd=ROOT,
                          capture_output=True, check=True).stdout


def import_text(col, path):
    meta = col.get_csv_metadata(str(path), None)
    assert meta.is_html and meta.force_delimiter
    return col.import_csv(ImportCsvRequest(path=str(path), metadata=meta)).log


def export_notes(col, folder, name):
    path = folder / name
    col.export_note_csv(out_path=str(path), limit=None, with_html=True, with_guid=True,
                        with_tags=False, with_deck=False, with_notetype=False)
    return path


def record(col, note_id):
    note = col.get_note(note_id)
    card, = note.cards()
    return (note.guid, note.tags, card.id, card.did, card.type, card.queue,
            card.due, card.reps, card.ivl, card.lapses, card.factor)


def run(folder):
    before, corrected, _ = json.loads(node(
        "console.log(JSON.stringify(require('./build-updates.cjs').example()))"))
    # The 13-second front changes. At 17 seconds the student edited the back.
    original = folder / "original.txt"
    revised = folder / "revised.txt"
    original.write_text(before, encoding="utf-8")
    revised.write_text(corrected, encoding="utf-8")

    control = Collection(str(folder / "control.anki2"))
    try:
        assert len(import_text(control, original).new) == 3
        result = import_text(control, revised)
        assert len(result.new) == 1 and control.note_count() == 4
        print("Read the corrected TSV as new input: 1 extra note")
    finally:
        control.close()

    # Simulate a note being deleted and recreated with the same two fields.
    # Work only on these invented notes in a new temporary collection.
    identity = Collection(str(folder / "identity.anki2"))
    try:
        sample = import_text(identity, original)
        by_cue = {identity.get_note(e.id.nid).fields[0].split(" · ")[1]: e.id.nid for e in sample.new}
        other = identity.get_note(by_cue["A4"])
        other.fields[1] += " (my note)"
        identity.update_note(other)
        first = export_notes(identity, folder, "identity-first.txt")
        previous = identity.get_note(by_cue["A2"])
        old_guid = previous.guid
        replacement = identity.new_note(previous.note_type())
        replacement.fields[:] = previous.fields
        deck = previous.cards()[0].did
        identity.remove_notes([previous.id])
        identity.add_note(replacement, deck)
        assert old_guid != replacement.guid and replacement.fields == previous.fields
        final = export_notes(identity, folder, "identity-fresh.txt")
        check = subprocess.run(["node", ROOT / "updates.cjs", "--recheck", original, revised, first, final],
                               capture_output=True)
        assert check.returncode == 1, check.stderr
        report = json.loads(check.stdout)
        assert report["initial"] == report["latest"] == {"review": 1, "held": 1, "settled": 1}
        assert report["reasons"]["differentId"] == report["changed"] == 1
        assert old_guid.encode() not in check.stdout and replacement.guid.encode() not in check.stdout
        assert identity.note_count() == identity.card_count() == 3
        # Reproduce the risk on the throwaway fixture only.
        stale = folder / "fixture-only.txt"
        stale.write_bytes(node("""
          const {compare} = require('./updates.cjs');
          const [a,b,c,d] = process.argv.slice(1).map(p => require('node:fs').readFileSync(p, 'utf8'));
          const plan = compare(a,b,c);
          require('node:assert/strict').throws(() => plan.prepare(['A2/B3'],d), /stale/);
          process.stdout.write(plan.patch(['A2/B3'],c));
        """, original, revised, first, final))
        control_result = import_text(identity, stale)
        assert len(control_result.new) == 1 and identity.note_count() == 4
        print("Same 1 / 1 / 1 totals, one replacement. Old file added a fourth note. Fresh check blocked it.")
    finally:
        identity.close()

    col = Collection(str(folder / "guided.anki2"))
    try:
        first = import_text(col, original)
        assert len(first.new) == 3
        ids = {col.get_note(entry.id.nid).fields[0].split(" · ")[1]: entry.id.nid
               for entry in first.new}
        for i, (cue, nid) in enumerate(ids.items()):
            note = col.get_note(nid)
            note.tags = ["Study", "Class::Week1"]
            if cue == "A4":
                # Check that Anki's quoting of a student's multi-line field
                # cannot turn a private edit into an extra row.
                note.fields[1] += ' "personal note"\t\nDo not replace.'
            col.update_note(note)
            card, = note.cards()
            card.type = 2
            card.queue = 2
            card.due = 7 + i
            card.reps = 32 + i
            card.ivl = 18 + i
            card.lapses = i
            card.factor = 2220
            col.update_card(card)
        history = {nid: record(col, nid) for nid in ids.values()}
        fields = {k: list(col.get_note(nid).fields) for k, nid in ids.items()}
        current = export_notes(col, folder, "notes.txt")
        fresh = export_notes(col, folder, "again.txt")
        patch = folder / "corrections.txt"
        patch.write_bytes(node("""
          const {compare} = require('./updates.cjs');
          const [a,b,c,d] = process.argv.slice(1).map(p => require('node:fs').readFileSync(p, 'utf8'));
          const plan = compare(a,b,c);
          require('node:assert/strict').deepEqual(plan.totals, {review:1, held:1, settled:1});
          process.stdout.write(plan.patch(['A2/B3'],d));
        """, original, revised, current, fresh))
        assert b"personal note" not in patch.read_bytes()
        applied = import_text(col, patch)
        assert len(applied.updated) == 1 and not applied.new
        assert col.note_count() == col.card_count() == 3
        assert col.get_note(ids["A2"]).fields == [s.replace("Thanks!", "Thank you!") for s in fields["A2"]]
        assert all(col.get_note(ids[k]).fields == fields[k] for k in ("A1", "A4"))
        assert {nid: record(col, nid) for nid in ids.values()} == history
        post = export_notes(col, folder, "after.txt")
        baseline = node("""
          const {compare} = require('./updates.cjs');
          const [a,b,c,d,e] = process.argv.slice(1).map(p => require('node:fs').readFileSync(p, 'utf8'));
          const action = compare(a,b,c).prepare(['A2/B3'],d);
          process.stdout.write(action.verify(e));
        """, original, revised, current, fresh, post)
        assert baseline == before.replace("Thanks!", "Thank you!", 1).encode()
        print("Post-import export verified, no personal edits copied to the next baseline")
        repeat = import_text(col, patch)
        assert len(repeat.duplicate) == 1 and not repeat.new and not repeat.updated
        assert col.note_count() == col.card_count() == 3
        assert {nid: record(col, nid) for nid in ids.values()} == history
        print("Guided correction: 1 update, 0 extra notes, learner edits and card scheduling retained")
        print("Repeat import: 1 duplicate skipped, no changes")
    finally:
        col.close()


if __name__ == "__main__":
    print("Anki", version("anki"))
    with TemporaryDirectory() as tmp:
        run(Path(tmp))
