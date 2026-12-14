"""Run from any directory with Python Playwright and a Chromium installation."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def desktop(browser, url, errors):
    page = browser.new_page(viewport={"width": 1120, "height": 780})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install()
    page.goto(url + "?replay")
    page.keyboard.down("Space")
    page.clock.run_for(500)
    page.keyboard.up("Space")
    page.clock.run_for(1100)
    score = int(page.locator("#score").inner_text())
    assert score >= 10000
    page.keyboard.down("ArrowLeft")
    page.clock.run_for(40)
    page.keyboard.press("Escape")
    assert page.get_by_role("dialog").is_visible()
    before = page.evaluate("exportPinballReplay().ticks")
    page.clock.fast_forward(30_000)
    assert page.evaluate("exportPinballReplay().ticks") == before
    page.keyboard.up("ArrowLeft")
    page.get_by_role("button", name="再開", exact=True).click()
    for number in range(2, 4):
        for _ in range(30):
            page.clock.run_for(1000)
            if page.locator(".launch").is_enabled():
                break
        assert page.locator("#ball").inner_text() == f"BALL 0{number} / 03"
        page.keyboard.down("Space")
        page.clock.run_for(160 if number == 2 else 830)
        page.keyboard.up("Space")
    for _ in range(30):
        page.clock.run_for(1000)
        if page.locator("#modal-title").inner_text() == "ゲーム終了":
            break
    assert page.locator("#modal-title").inner_text() == "ゲーム終了"
    total = int(page.locator(".result").inner_text().replace(",", ""))
    page.get_by_role("button", name="同じ台でもう一度").click()
    assert page.locator("#score").inner_text() == "0000000"
    page.reload()
    assert page.locator("#best").inner_text() == f"{total:,}"
    page.get_by_role("button", name="設定", exact=True).click()
    page.locator("#reduce").check()
    page.get_by_role("button", name="戻る").click()
    page.reload()
    page.get_by_role("button", name="設定", exact=True).click()
    assert page.locator("#reduce").is_checked()
    page.close()


def mobile(browser, url, errors):
    page = browser.new_page(viewport={"width": 360, "height": 640},
                            is_mobile=True, has_touch=True, device_scale_factor=2)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url + "?replay")
    deck = page.locator(".deck").bounding_box()
    assert deck["y"] + deck["height"] <= 640
    assert page.evaluate("document.documentElement.scrollWidth") == 360
    cdp = page.context.new_cdp_session(page)

    def finger(selector, finger_id):
        box = page.locator(selector).bounding_box()
        return {"x": box["x"] + box["width"]/2, "y": box["y"] + box["height"]/2,
                "id": finger_id}

    def touch(kind, points):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})

    left = finger('[data-key="left"]', 1)
    right = finger('[data-key="right"]', 2)
    touch("touchStart", [left])
    touch("touchStart", [left, right])
    assert page.locator(".flip.on").count() == 2
    touch("touchEnd", [left])
    assert page.locator('[data-key="right"].on').count() == 1
    assert page.locator('[data-key="left"].on').count() == 0
    touch("touchCancel", [])
    assert page.locator(".flip.on").count() == 0
    touch("touchStart", [left])
    touch("touchMove", [{**left, "y": left["y"]-70}])
    assert page.locator(".flip.on").count() == 0
    touch("touchEnd", [])
    page.locator(".launch").tap()
    page.wait_for_function("document.querySelector('.launch').disabled")
    assert [item[2] for item in page.evaluate("exportPinballReplay().inputs")
            if item[1] == "launch"] == [True, False]
    page.close()


def practice(browser, url, errors):
    for w, h in [(320, 568), (375, 760), (568, 320), (667, 375), (844, 390), (1280, 720)]:
        page = browser.new_page(viewport={"width": w, "height": h}, has_touch=True,
                                is_mobile=w < 1000, reduced_motion="reduce")
        page.set_default_timeout(5000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.clock.install()
        page.goto(url + "?replay&practice=combo&delay=90")

        def fits(selector):
            bounds = page.locator(selector).bounding_box()
            assert bounds["y"] >= 0 and bounds["y"] + bounds["height"] <= h, (w, selector, bounds)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

        assert page.inner_text("[data-hit]") == "右の電極"
        fits("[data-strike]")
        page.tap('[data-tick="100"]')
        assert "45,000" in page.inner_text("[data-score]")
        page.tap('[data-step="-1"]')
        page.tap('[data-step="-1"]')
        assert "40,000" in page.inner_text("[data-score]")
        assert "ボーナスなし" in page.inner_text("[data-coach]")
        page.select_option('[name="boost"]', "miss")
        page.tap('[data-tick="100"]')
        assert "9,000" in page.inner_text("[data-score]")
        page.select_option('[name="charge"]', "200000")
        page.select_option('[name="boost"]', "hit")
        assert "329,000" in page.inner_text("[data-score]")
        page.select_option('[name="route"]', "bank")
        assert "202,000" in page.inner_text("[data-score]")
        assert not page.locator(".ts-boost").is_visible()
        page.reload()
        assert page.input_value('[name="route"]') == "bank"
        page.tap("[data-replay]")
        assert page.locator('[name="delay"]').is_disabled()
        page.tap("[data-replay]")
        assert page.locator('[name="delay"]').is_enabled()
        page.tap("[data-strike]")
        page.clock.run_for(2460)
        page.tap("[data-strike]")
        assert "完走" in page.inner_text("[data-hit]"), page.inner_text(".ts-out")
        page.tap("#practice")
        assert "practice=" not in page.url and "replay" in page.url
        for selector in ("#table", ".launch", '[data-key="left"]', '[data-key="right"]'):
            fits(selector)
        assert page.inner_text("#best") == "—"
        page.keyboard.down("Space")
        page.clock.run_for(490)
        assert page.inner_text("#launch-label") == "中央レーン"
        assert "今" in page.inner_text("#launch-tip")
        page.keyboard.up("Space")
        page.clock.run_for(1150)
        assert "救済" in page.inner_text("#launch-label")
        page.locator('[data-key="left"]').evaluate("button => button.click()")
        page.clock.run_for(110)
        log = page.evaluate("exportPinballReplay().inputs")
        assert log[-1][0] - log[-2][0] == 6
        page.tap("#practice")
        frozen = page.evaluate("exportPinballReplay().ticks")
        score = page.inner_text("#score")
        page.clock.run_for(1500)
        page.keyboard.press("Escape")
        assert page.get_by_role("dialog").is_visible()
        assert page.evaluate("exportPinballReplay().ticks") == frozen
        assert page.inner_text("#score") == score
        page.get_by_role("button", name="再開", exact=True).click()
        page.clock.run_for(150)
        assert page.evaluate("exportPinballReplay().ticks") > frozen
        page.close()
        print("Practice, controls and resume passed", w, h)


def main():
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=ROOT)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        errors = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv("PINBALL_CHROMIUM"))
            desktop(browser, url, errors)
            mobile(browser, url, errors)
            practice(browser, url, errors)
            browser.close()
        server.shutdown()
        assert not errors, errors
        print("Desktop game, records, settings, pause and two-touch controls passed.")


if __name__ == "__main__":
    main()
