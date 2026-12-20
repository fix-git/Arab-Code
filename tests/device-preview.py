"""ARAB_TEST_DEVICE_PREVIEW=1 node --import ./tests/fixtures.mts node_modules/next/dist/bin/next start --hostname 127.0.0.1 -p 3344"""
import os
from urllib.parse import parse_qs, urlencode, urlparse

from playwright.sync_api import expect, sync_playwright

base = os.environ.get("ARAB_TEST_BASE", "http://localhost:3344")
assert urlparse(base).hostname == "localhost", "Use a local isolated fixture with the cross-origin runner"
headers = {"Origin": base, "Content-Type": "application/json"}

def dimensions(iframe):
    return iframe.evaluate("el => [el.clientWidth, el.clientHeight]")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("ARAB_TEST_CHROMIUM"), args=["--no-sandbox"])
    for lang, screen, starter in [
        ("ar", 360, "هاتف"), ("en", 820, "Tablet"),
        ("en", 1300, "Laptop"), ("ar", 1700, "كمبيوتر"),
    ]:
        ar = lang == "ar"
        context = browser.new_context(viewport={"width": screen, "height": 900}, is_mobile=screen == 360, has_touch=screen <= 820)
        login = context.request.post(base + "/api/auth/start/github", headers=headers, data={"lang": lang})
        assert login.ok, login.text()
        fields = parse_qs(urlparse(login.json()["url"]).query)
        callback = context.request.get(base + "/api/auth/callback/github?" + urlencode({
            "code": fields["code_challenge"][0] + ".", "state": fields["state"][0],
        }), max_redirects=0)
        assert callback.status == 303, callback.text()
        page = context.new_page()
        page.goto(f"{base}/{lang}/explore")
        card = page.get_by_role("link", name="Preview dimensions fixture", exact=True).filter(has=page.locator(".ac-card-preview"))
        thumbnail = card.locator("iframe")
        expect(thumbnail).to_be_visible()
        assert dimensions(thumbnail) == [1920, 1080]
        expect(thumbnail.content_frame.get_by_text("Desktop navigation")).to_be_visible()
        assert thumbnail.get_attribute("sandbox") == ""
        assert thumbnail.bounding_box()["width"] <= card.bounding_box()["width"] + 1
        fallback = page.get_by_role("link", name="Code cover fixture", exact=True).filter(has=page.locator(".ac-card-preview"))
        expect(fallback).to_be_visible()
        expect(fallback.locator("iframe")).to_have_count(0)
        card.click()
        modes = page.get_by_role("group", name="مقاس شاشة المعاينة" if ar else "Preview screen size")
        expect(modes.get_by_role("button", name=starter)).to_have_attribute("aria-pressed", "true")
        iframe = page.locator(".ac-device-viewport > iframe")
        for names, size in [
            (("هاتف", "Phone"), (390, 844)), (("تابلت", "Tablet"), (820, 1180)),
            (("لابتوب", "Laptop"), (1366, 768)), (("كمبيوتر", "PC"), (1920, 1080)),
        ]:
            mode = modes.get_by_role("button", name=names[not ar], exact=True)
            mode.click()
            expect(mode).to_have_attribute("aria-pressed", "true")
            assert dimensions(iframe) == list(size)
            assert iframe.bounding_box()["width"] <= page.locator(".ac-device-stage").bounding_box()["width"] + 1
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
            nav = iframe.content_frame.get_by_text("Desktop navigation")
            (expect(nav).to_be_visible if size[0] == 1920 else expect(nav).to_be_hidden)()
        if screen == 360:
            page.get_by_role("button", name="تشغيل", exact=True).click()
            expect(page.get_by_text("قيد التشغيل", exact=True)).to_be_visible()
            assert iframe.get_attribute("sandbox") == "allow-scripts"
            project = iframe.content_frame.locator("iframe[title=Project]")
            assert dimensions(project) == [1920, 1080]
            counter = project.content_frame.locator("#counter")
            counter.click()
            expect(counter).to_have_text("1")
            modes.get_by_role("button", name="هاتف", exact=True).click()
            assert dimensions(iframe) == [390, 844]
            assert dimensions(project) == [390, 844]
            expect(counter).to_have_text("1")
            page.get_by_role("button", name="إيقاف", exact=True).click()
            assert iframe.get_attribute("sandbox") == ""
        auto = page.get_by_role("button", name="تلقائي" if ar else "Auto", exact=True)
        auto.click()
        expect(modes.get_by_role("button", name=starter)).to_have_attribute("aria-pressed", "true")
        page.set_viewport_size({"width": 700 if screen == 360 else 500, "height": 900})
        expect(modes.get_by_role("button", name=("تابلت" if screen == 360 else ("هاتف" if ar else "Phone")))).to_have_attribute("aria-pressed", "true")
        context.close()
    browser.close()
print("PASS: Arabic and English cards, full PC viewport, fallback, four presets, automatic sizing, and running session retained")
