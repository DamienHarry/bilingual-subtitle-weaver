"""Optional network-free UI checks. Run with Playwright and TEST_ENGINE."""
from pathlib import Path
import json
import os
import subprocess

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://updates.test/"
PRIVATE = "PRIVATE_EXAMPLE_LESSON"
IDENTITY = "#M3x2L"
EDIT = "PRIVATE_MY_EDITS"
FILENAME = "PRIVATE_FILE.txt"


def example():
    data = subprocess.check_output(
        ["node", "-e", "process.stdout.write(JSON.stringify(require('./build-updates.cjs').example()))"], cwd=ROOT)
    a, b, c = (s.replace("Bike shop", PRIVATE) for s in json.loads(data))
    return a, b, c.replace("(my note)", EDIT).replace("sample1", '"' + IDENTITY + '"')


def run():
    a, b, c = example()
    engine = os.getenv("TEST_ENGINE", "chromium")
    assert engine in ("chromium", "firefox", "webkit")
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper() + "_PATH") or None)
        ctx = browser.new_context(locale="zh-CN", offline=engine == "chromium", accept_downloads=True)
        problems = []
        source = (ROOT / "updates.html").read_bytes()

        def handle(route):
            if route.request.url.split("#")[0] != ORIGIN:
                problems.append("unexpected network request")
                return route.abort()
            route.fulfill(content_type="text/html; charset=utf-8", body=source)

        ctx.route("**/*", handle)
        p = ctx.new_page()
        p.on("pageerror", lambda e: problems.append(str(e)))
        p.on("console", lambda m: problems.append(m.text) if m.type == "error" else None)
        p.set_default_timeout(6000)
        loc = p.locator
        click = p.click

        def fit():
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")

        def upload(button, value):
            with p.expect_file_chooser() as choice:
                click(button)
            raw = value if isinstance(value, bytes) else value.encode()
            choice.value.set_files({"name": FILENAME, "mimeType": "text/plain", "buffer": raw})

        def compare(first=a, second=b, notes=c):
            for button, data in zip(["#old", "#next", "#now"], [first, second, notes]):
                upload(button, data)
            click("#compare")
            expect(loc("#lesson")).to_have_text(PRIVATE)

        def clean():
            body = p.content()
            for token in [PRIVATE, FILENAME, IDENTITY, EDIT]:
                assert token not in body
            assert p.evaluate("[...document.querySelectorAll('input[type=file]')].every(i=>!i.files.length)")
            assert p.evaluate("localStorage.length === 0 && sessionStorage.length === 0")

        p.goto(ORIGIN + "#identity")
        expect(loc("#trialCounts tr")).to_have_count(2)
        expect(loc("#verdict")).to_contain_text("different ID")
        def table():
            return [[int(x) for x in row.locator("td").all_inner_texts()] for row in loc("#trialCounts tr").all()]
        assert table() == [[1,1,1],[1,1,1]]
        if os.getenv("CAPTURE_DOCS") == "1":
            p.set_viewport_size({"width": 1170, "height": 822})
            p.screenshot(path=ROOT/"docs/identity-en.png")
        for option, totals, clue in [
            ("same",[1,1,1],"same ID"), ("edit",[0,2,1],"text changed"),
            ("done",[0,1,2],"already contains"), ("different",[1,1,1],"different ID")
        ]:
            click("[data-case="+option+"]")
            expect(loc("#verdict")).to_contain_text(clue)
            assert table() == [[1,1,1],totals]
            assert loc("#verdict").get_attribute("data-stable") == ("true" if option=="same" else "false")
            assert all(t not in loc("#trial").inner_text() for t in ("sample1", "new13", "(class)"))
            expect(loc("#recheck")).to_be_hidden()
        click("#lang")
        assert p.url.endswith("#identity-zh")
        expect(loc("#verdict")).to_contain_text("标识却变了")
        if os.getenv("CAPTURE_DOCS") == "1":
            p.screenshot(path=ROOT/"docs/identity-zh.png")
        for width in (320, 375, 680, 741, 920, 929, 1250):
            p.set_viewport_size({"width":width, "height":830})
            fit()
        click("#lang")
        click("#trial summary")
        expect(loc("html")).to_have_attribute("lang", "en")
        expect(loc("#list article")).to_have_count(3)
        expect(loc("#recheck")).to_be_hidden()
        expect(loc("#list input")).not_to_be_checked()
        loc("#list input").check()
        click("#lang")
        expect(loc("html")).to_have_attribute("lang", "zh")
        expect(loc("#count")).to_have_text("1")
        click("#show")
        expect(loc("#list article")).to_have_count(1)
        click("[data-filter=held]")
        expect(loc("#list input")).to_have_count(0)
        expect(loc("#list .badge")).to_have_text("Anki 内容有改动")
        assert "(my note)" not in loc("body").inner_text()
        click("#lang")
        click("[data-filter=all]")
        for width in (320, 375, 416, 768, 980, 1290):
            p.set_viewport_size({"width": width, "height": 890})
            fit()
        click("#mine")
        expect(loc("#trial")).to_be_hidden()
        expect(loc("#compare")).to_be_disabled()
        compare()
        expect(loc("#count")).to_have_text("0")
        expect(loc("#recheck")).to_be_disabled()
        loc("#list input").check()
        upload("#recheck", c.replace(IDENTITY, "aDifferent"))
        expect(loc("#error")).to_contain_text("No file was created")
        expect(loc("#error")).to_contain_text("Different ID 1")
        assert all(t not in loc("#error").inner_text() for t in (PRIVATE, IDENTITY, "aDifferent"))
        expect(loc("#compare")).to_be_disabled()
        expect(loc("#area")).to_be_hidden()
        upload("#now", c)
        click("#compare")
        loc("#list input").check()
        assert all(s not in p.content() for s in [FILENAME, IDENTITY, EDIT])
        with p.expect_download() as downloaded:
            upload("#recheck", c)
        download = downloaded.value
        assert download.suggested_filename == "anki-corrections.txt"
        expected = '#separator:tab\n#html:true\n#guid column:1\n"' + IDENTITY + '"\t' + b.splitlines()[4] + "\n"
        assert download.path().read_bytes() == expected.encode()
        download.delete()
        expect(loc("#finish")).to_be_visible()
        clean()
        upload("#after", c)
        expect(loc("#error")).to_contain_text("No baseline saved")
        with p.expect_download() as downloaded:
            upload("#after", c.replace("Thanks!", "Thank you!", 1))
        baseline = downloaded.value
        assert baseline.suggested_filename == "study-baseline.tsv"
        assert baseline.path().read_bytes() == a.replace("Thanks!", "Thank you!", 1).encode()
        baseline.delete()
        expect(loc("#confirmed")).to_be_visible()
        expect(loc("#after")).to_be_hidden()
        clean()
        for bad, message in [(b"\xff", "UTF-8"), ("bad data", "Basic notes")]:
            upload("#old", a)
            upload("#next", b)
            upload("#now", bad)
            click("#compare")
            expect(loc("#error")).to_contain_text(message)
            click("#clear")
            clean()
        # More than one page and literal markup that should never be parsed.
        p.set_viewport_size({"width": 360, "height": 800})
        base = "\n".join(a.splitlines()[:3]) + "\n"
        notes = "\n".join(c.splitlines()[:3]) + "\n"
        line = a.splitlines()[4]
        pairs = [line.replace("A2 ·", f"A{i} ·").replace("B3 ·", f"B{i} ·") for i in range(1, 15)]
        original = base + "\n".join(pairs) + "\n"
        corrected = original.replace("Thanks!", "Thanks &#60;img&#62;! 🌱")
        exported = notes + "".join(f"note{i}\t{s}\n" for i, s in enumerate(pairs))
        compare(original, corrected, exported)
        expect(loc("#list article")).to_have_count(6)
        expect(loc("#list img")).to_have_count(0)
        expect(loc("#list .changed").first).to_have_text("Thanks <img>! 🌱")
        loc("#list input").first.check()
        click("#more")
        click("#more")
        loc("#list input").last.check()
        fit()
        click("#jump")
        click("#show")
        expect(loc("#list article")).to_have_count(2)
        expect(loc("#count")).to_have_text("2")
        p.fill("#search", "A14/B14")
        expect(loc("#list article")).to_have_count(1)
        click("#lang")
        fit()
        expect(loc("#count")).to_have_text("2")
        click("#demo")
        clean()
        assert not problems, problems[:2]
        print(engine, "passed example, privacy, stale input, download bytes, 14 notes, 7 widths, EN + 中文")
        browser.close()


if __name__ == "__main__":
    run()
