"""Optional browser tests. Run with Python Playwright and a local engine."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent
BASE = "https://weaver.test/"
MARKER = "PRIVATE_TIMING_"


def main():
    with sync_playwright() as p:
        engine = os.getenv("TEST_ENGINE", "chromium")
        if engine not in ("chromium", "firefox", "webkit"):
            raise ValueError("Unknown engine")
        browser = getattr(p, engine).launch(executable_path=os.getenv(engine.upper()+"_PATH") or None)
        context = browser.new_context(locale="en-US", viewport={"width":1300, "height":920},
                                      offline=engine == "chromium", accept_downloads=True)
        pages = {BASE:(ROOT/"index.html").read_bytes()}
        problems = []

        def route(request):
            if request.request.url not in pages:
                problems.append("unexpected network request")
                return request.abort()
            return request.fulfill(content_type="text/html; charset=utf-8",body=pages[request.request.url])

        context.route("**/*",route)
        page = context.new_page()
        page.set_default_timeout(9000)
        page.on("pageerror",lambda exc:problems.append(str(exc)))
        page.on("console",lambda m:problems.append(m.text[:120]) if m.type=="error" else None)
        page.goto(BASE)
        get, click = page.locator, page.click

        def download(selector):
            with page.expect_download() as event:
                click(selector)
            d = event.value
            assert MARKER not in d.suggested_filename
            data = d.path().read_bytes()
            d.delete()
            return data

        def report():
            raw = download("#report")
            assert MARKER.encode() not in raw and "三脚架".encode() not in raw
            return json.loads(raw)

        def fit():
            for width in [320,375,480,620,768,851,1024,1300]:
                page.set_viewport_size({"width":width,"height":920})
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width

        click("#reset")
        click("#estimate")
        expect(get("#applyShift")).to_contain_text("-450")
        expect(get("#suggestion")).to_contain_text("8 / 8")
        click("#applyShift")
        click(".metric[data-k=short]")
        get("#padding").select_option("250")
        expect(get("#clipInfo")).to_contain_text("1.080 s")
        assert download("#clips").decode()=="in_ms,out_ms\n4350,4880\n7800,8350\n"
        assert download("#srt").count(b" --> ")==len(report()["segments"])==8
        get("#snap").select_option("80")
        expect(get("#clips")).to_be_disabled()
        click(".metric[data-k=single]")
        assert download("#clips").decode()=="in_ms,out_ms\n13750,15850\n"
        assert len(report()["segments"])==6
        click("#drift")
        expect(get("#suggestion")).to_contain_text("8 minutes")
        expect(get("#applyShift")).to_be_hidden()
        for lang in ("en","zh"):
            click("#watch")
            expect(get("#applyShift")).to_contain_text("24/25")
            expect(get("#suggestion")).to_contain_text("48 / 48")
            expect(get(".band strong")).to_have_text(["16 / 16"]*3)
            expect(get(".share")).to_contain_text("10.3% → 100.0%")
            assert get("#strip i").count()==55
            assert get("#shift").input_value()=="0" and get("#ratio").input_value()=="1"
            fit()
            if os.getenv("CAPTURE_DOCS")=="1":
                page.screenshot(path=ROOT/"docs"/("drift-"+lang+".png"),full_page=True)
            before=report()
            assert before["adjustmentB"]=={"scale":1,"offset":0,"tolerance":0}
            assert before["stats"]["pairedMs"]==16679
            click("#applyShift")
            expect(get("#shift")).to_be_focused()
            expect(get("#estimateBox")).to_be_hidden()
            assert get("#ratio").input_value()=="24/25"
            updated=report()
            assert updated["adjustmentB"]=={"scale":.96,"offset":750,"tolerance":0}
            assert len(updated["segments"])==24
            assert all(len(s["trackA"])==len(s["trackB"])==1 for s in updated["segments"])
            assert updated["stats"]["showMs"]==updated["stats"]["pairedMs"]==87264
            assert get("#strip i").count()==24
            click("#jumpLast")
            expect(get("#segmentNum")).to_have_text("#24 / 24")
            expect(get("#captions")).to_contain_text("别忘了三脚架")
            click("#jumpMid")
            expect(get("#segmentNum")).to_have_text("#13 / 24")
            get("#seek").focus()
            page.keyboard.press("Home")
            expect(get("#segmentNum")).to_have_text("#1 / 24")
            page.keyboard.press("ArrowRight")
            expect(get("#segmentNum")).to_have_text("#2 / 24")
            click(".metric[data-k=single]")
            expect(get("#jump")).to_be_hidden()
            click(".metric[data-k=all]")
            expect(get("#jump")).to_be_visible()
            click("#estimate")
            expect(get("#applyShift")).to_contain_text("+750")
            click("#fit")
            assert report()["stats"]["both"]==24
            click("#constant")
            assert report()==updated
            for fmt in ("srt","vtt"):
                content=download("#"+fmt).decode()
                assert "三脚架" in content and "tripod" in content
                assert content.count(" --> ")==24
            click("#reset")
            expect(get("#ratio")).to_have_value("1")
            click("#lang")

        # No stale asynchronous suggestion may survive changing tracks.
        page.evaluate("() => {document.querySelector('#drift').click();document.querySelector('#clear').click()}")
        expect(get("#drift")).to_be_disabled()
        expect(get("#estimateBox")).to_be_hidden()
        for i,name in enumerate(("watch-en.srt","watch-zh.vtt")):
            data=(ROOT/"examples"/name).read_text(encoding="utf-8").replace("tripod",MARKER)
            get("#file"+str(i)).set_input_files({"name":MARKER+name,"buffer":data.encode(),"mimeType":"text/plain"})
            expect(get("#name"+str(i))).to_have_text(MARKER+name)
        expect(get("#estimateBox")).to_be_hidden()
        click("#drift")
        expect(get("#applyShift")).to_contain_text("24/25")
        click("#applyShift")
        assert report()==updated
        assert MARKER.encode() not in download("#clips")
        assert download("#clips").count(b"\n")==25
        assert MARKER.encode() in download("#srt")
        pages[BASE+"saved"]=download("#offline")
        assert MARKER.encode() not in pages[BASE+"saved"]
        page.goto(BASE+"saved")
        assert get("#ratio option").count()==7
        assert len(report()["segments"])==6
        assert page.evaluate("[localStorage.length,sessionStorage.length]")==[0,0]
        page.goto(BASE+"#drift")
        expect(get("#suggestion")).to_contain_text("48 / 48")
        expect(get("#applyShift")).to_contain_text("24/25")
        expect(get("#ratio")).to_have_value("1")
        assert not problems,problems
        browser.close()
    print(engine,"OK · drift, fixed shift, two anchors, privacy, saved copy, both languages and exports")


if __name__=="__main__":
    main()
