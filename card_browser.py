"""Optional offline interaction tests. Set TEST_ENGINE or use Chromium."""
import json
import os
import subprocess
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent
BASE = "https://weaver.test/"
PRIVATE = "MY_PRIVATE_SUBTITLE_"
LABEL = "MY_PRIVATE_LESSON_"
NAME = "MY_PRIVATE_FILE_"


def cue(n, start, end, text):
    def clock(ms):
        return f"00:{ms//60000:02d}:{ms//1000%60:02d},{ms%1000:03d}"
    return f"{n}\n{clock(start)} --> {clock(end)}\n{text}\n"


def run():
    with sync_playwright() as pw:
        engine = os.getenv("TEST_ENGINE", "chromium")
        if engine not in ("chromium", "firefox", "webkit"):
            raise ValueError("Unknown engine")
        browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper()+"_PATH") or None)
        context = browser.new_context(locale="zh-CN", viewport={"width":1300, "height":950},
                                      offline=engine == "chromium", accept_downloads=True)
        pages = {BASE:(ROOT/"index.html").read_bytes()}
        issues = []

        def route(req):
            url = req.request.url.split("#")[0]
            if url not in pages:
                issues.append("unexpected network request")
                return req.abort()
            return req.fulfill(content_type="text/html; charset=utf-8", body=pages[url])

        context.route("**/*", route)
        p = context.new_page()
        p.set_default_timeout(7000)
        p.on("pageerror", lambda e: issues.append(str(e)))
        p.on("console", lambda m: issues.append(m.text[:120]) if m.type=="error" else None)
        get, click = p.locator, p.click

        def download(selector, expected=None):
            with p.expect_download() as event:
                click(selector)
            d = event.value
            if expected:
                assert d.suggested_filename == expected
            data = d.path().read_bytes()
            d.delete()
            return data

        def pairs():
            raw = download("#getGroups","subtitle-pairs.json")
            for value in (PRIVATE,LABEL,NAME):
                assert value.encode() not in raw
            return json.loads(raw)

        def cli(*args):
            return subprocess.check_output(["node","weave.cjs","examples/bike-en.srt",
                                            "examples/bike-zh.vtt",*args], cwd=ROOT)

        def upload(*files, bad=False):
            p.set_input_files("#cardFiles", [
                dict(name=NAME+str(i)+".srt",mimeType="text/plain",
                     buffer=x.encode() if isinstance(x,str) else x) for i,x in enumerate(files)])
            expect(get("#studyError" if bad else "#studyContent")).to_be_visible()
            expect(get("#cardFiles")).to_have_value("")

        def clean():
            html = p.content()
            for s in (PRIVATE,LABEL,NAME):
                assert s not in html
            assert not any(key in text for key in (PRIVATE,LABEL,NAME)
                           for text in p.locator("input,textarea").evaluate_all("els=>els.map(e=>e.value)"))
            assert p.evaluate("[localStorage.length,sessionStorage.length]")==[0,0]

        p.goto(BASE+"#cards")
        expect(get("html")).to_have_attribute("lang","en")
        expect(get("#studyContent")).to_be_visible()
        expect(get("#cardStats")).to_contain_text("100%")
        expect(get("#focusTitle")).to_contain_text("A2")
        expect(get("#getAnki")).to_be_disabled()
        expect(get("#getStable")).to_be_hidden()
        expect(get("#backText")).to_be_empty()
        assert download("#getGroups")==cli("--format","cards")
        assert download("#saveA")== (ROOT/"examples/bike-en.srt").read_bytes()
        assert download("#caseSave")== (ROOT/"examples/bike-zh.vtt").read_bytes()
        click("#showAnswer")
        expect(get("#backText")).to_contain_text("六点")
        click("#earlierOne")
        r=pairs()
        assert (r["score"],r["margin"],r["ways"])==(4501,2,"1")
        expect(get("#topChoices article:first-child h3")).to_have_text("A2+A3/B2")
        expect(get("#answerBox")).to_be_hidden()
        assert b"00:00:03.499" in download("#caseSave")
        click("#laterOne")
        assert pairs()["margin"]==2
        expect(get("#topChoices article:first-child h3")).to_have_text("A1+A2/B1")
        expect(get("#topChoices .lost")).to_have_text("Lose 2 ms")
        click("#equalSplit")
        click('[data-group="A2+A3/B2"]')
        expect(get("#getAnki")).to_be_enabled()
        assert download("#getAnki","study-cards.tsv")==cli("--format","anki","--keep","A2+A3/B2")
        click("#lang")
        expect(get("#focusTitle")).to_contain_text("核对")
        click("#toWeave")
        assert download("#srt").count(b" --> ")==4
        click("#cardJump")
        assert pairs()["keep"]==["A2+A3/B2"]
        # Exported JSON restores locks only after review. The local
        # chapter supplies every word. A one millisecond change refuses.
        saved_review=download("#getGroups")
        def restore(raw):
            if not get("#pickReview").is_visible():
                click("#restoreHelp summary")
            with p.expect_file_chooser() as chooser:
                click("#pickReview")
            chooser.value.set_files(dict(name="choices.json",mimeType="application/json",buffer=raw))
            expect(get("#restoreNote")).to_be_visible()
        click("#cardUndo")
        click("#restoreHelp summary")
        restore(saved_review)
        expect(get("#applyReview")).to_be_visible()
        expect(get("#getAnki")).to_be_disabled()
        click("#cancelReview")
        expect(get("#applyReview")).to_be_hidden()
        click("#laterOne")
        restore(saved_review)
        expect(get("#restoreNote")).to_contain_text("不一致")
        expect(get("#applyReview")).to_be_hidden()
        click("#equalSplit")
        restore(b"invalid")
        expect(get("#restoreNote")).to_contain_text("有效")
        expect(get("#applyReview")).to_be_hidden()
        restore(cli("--format","cards","--keep","A2+A3/B2","--join-gap","610"))
        expect(get("#applyReview")).to_be_visible()
        click("#applyReview")
        expect(get("#groupGap")).to_have_value("610")
        expect(get("#getAnki")).to_be_enabled()
        assert pairs()["keep"]==["A2+A3/B2"]
        click("#cardFlip")
        expect(get("#frontText")).to_contain_text("六点")
        click("#showAnswer")
        expect(get("#backText")).to_contain_text("Sure.")
        click("#cardPrev")
        expect(get("#answerBox")).to_be_hidden()
        click("#cardNext")
        click("#ankiHelp summary")
        get("#lessonKey").fill(LABEL)
        assert download("#getAnki")==cli("--format","anki","--keep","A2+A3/B2","--flip","--label",LABEL)
        click("#cardUndo")
        expect(get("#getAnki")).to_be_disabled()
        click("#allOptions summary")
        click('[data-group="A2"]')
        assert pairs()["alwaysUnpaired"]==["A2"]
        click("#cardLocks button")
        expect(get("#getAnki")).to_be_disabled()
        click('[data-group="A1+A2/B1"]')
        click("#seeTiming")
        get("#shift").fill("15")
        get("#shift").press("Tab")
        click("#toCards")
        assert not pairs()["keep"]
        expect(get("#divider")).to_be_hidden()
        click("#caseRepeat")
        get("#cueQuery").fill("Thanks!")
        expect(get("#cueRows button")).to_have_count(2)
        click('[data-key="A4"]')
        click("#showAnswer")
        expect(get("#backText")).to_have_text("多谢！")
        assert download("#getAnki").count(b"Thanks!")==2
        get("#cueQuery").fill("")
        get("#cueFilter").select_option("single")
        expect(get("#cueRows button")).to_have_count(1)
        expect(get("#cueRows button")).to_contain_text("bell")
        click("#caseLake")
        data=pairs()
        assert [e["group"] for e in data["example"]]==["A1/B1","A2/B2","A3+A4/B3","A6/B4"]
        assert data["alwaysUnpaired"]==["A5"]
        get("#groupSize").select_option("1")
        assert pairs()["options"]=={"max":1,"gap":750}
        click("#caseBike")
        # A tied example plus one completely independent, invariant pair.
        left=(ROOT/"examples/bike-en.srt").read_text()+"\n"+cue(4,9000,10000,PRIVATE+"[sound:test.mp3] <data>")
        right=(ROOT/"examples/bike-zh.vtt").read_text()+"\n00:00:09.000 --> 00:00:10.000\n字幕乙\n"
        upload(left,right)
        assert pairs()["stable"]==1
        expect(get("#getAnki")).to_be_disabled()
        expect(get("#getStable")).to_be_enabled()
        stable=download("#getStable","study-stable.tsv")
        assert PRIVATE.encode() in stable and b"[sound:" not in stable
        assert b"<data>" not in stable and b"Sure." not in stable
        assert stable.count(b"\n")==4
        click('[data-cue="A4"]')
        expect(get("#focusText")).to_contain_text(PRIVATE)
        click("#ankiHelp summary")
        get("#lessonKey").fill(LABEL)
        get("#cueQuery").fill(PRIVATE)
        saved=download("#offline")
        assert all(m.encode() not in saved for m in (NAME,LABEL,PRIVATE))
        upload("one",bad=True)
        expect(get("#studyContent")).to_be_hidden()
        expect(get("#getAnki")).to_be_disabled()
        clean()
        upload(left,b"\xff\xfe",bad=True)
        expect(get("#studyError")).to_contain_text("B")
        clean()
        upload(left,"x"*4194305,bad=True)
        clean()
        # More than one page of rows. Navigate, then exclude a single cue.
        large="\n".join(cue(n,n*1300,n*1300+1200,PRIVATE+str(n)) for n in range(1,29))
        upload(large,large)
        expect(get("#studyError")).to_be_hidden()
        click("#cueNext")
        click('[data-key="B12"]')
        expect(get("#focusTitle")).to_contain_text("B12")
        click('[data-group="B12"]')
        assert pairs()["alwaysUnpaired"]==["A12","B12"]
        get("#groupGap").select_option("250")
        assert pairs()["keep"]==[]
        click("#cardClear")
        clean()
        # A valid pair of files with no shared time has a useful JSON.
        upload(cue(1,900,1000,PRIVATE),cue(1,1000,2000,"End"))
        assert pairs()["stable"]==0 and not pairs()["example"]
        expect(get("#getAnki")).to_be_disabled()
        expect(get("#showAnswer")).to_be_hidden()
        # Drag-and-drop should apply both files atomically.
        p.evaluate("""([a,b])=>{
           const dt=new DataTransfer();
           dt.items.add(new File([a],"A.srt"));
           dt.items.add(new File([b],"B.vtt"));
           document.dispatchEvent(new DragEvent("drop",{dataTransfer:dt,cancelable:true,bubbles:true}));
        }""",[left,right])
        expect(get("#getStable")).to_be_visible()
        assert pairs()["ways"]=="2"
        click("#cardClear")
        clean()
        for name,frag,ways in (("saved","#cards-zh",2),("early","#earlier",1),("late","#later-zh",1),
                              ("repeat","#thanks",1),("joined","#joined-zh",1)):
            pages[BASE+name]=saved
            p.goto(BASE+name+frag)
            expect(get("html")).to_have_attribute("lang","zh" if "-zh" in frag else "en")
            expect(get("#studyContent")).to_be_visible()
            assert pairs()["ways"]==str(ways)
        assert not issues,issues
        browser.close()
    print(engine,"OK · ties, ±1 ms, replay, locks, practice, partial decks, CLI parity, files, privacy and offline routes")


if __name__=="__main__":
    run()
