"""Renderer regression. Run only with the isolated tests/fixtures.mts server."""
import os
from urllib.parse import parse_qs, urlencode, urlsplit
from playwright.sync_api import expect, sync_playwright

base = os.getenv("ARAB_TEST_BASE", "http://localhost:3371")
assert urlsplit(base).hostname == "localhost"
reports = [
    {"id":"guardian-chat", "item":"", "source":"guardian", "kind":"chat", "handle":"test-member", "reason":"harassment", "state":"open", "created":1789502431000,
     "comment":"should-not-render", "commentText":"fake transcript marker"},
    {"id":"legacy-report", "item":"public-fixture", "comment":"reply-fixture", "commentText":"Exact public fixture reply", "reason":"insult", "state":"open", "created":1789502431000},
]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH", "/tmp/chromium"),
                                args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    ctx = browser.new_context(viewport={"width":360,"height":800}, locale="ar-EG", is_mobile=True, has_touch=True)
    start = ctx.request.post(base+"/api/auth/start/google",headers={"Origin":base},data={"lang":"en"})
    assert start.ok, start.text()
    p={k:v[0] for k,v in parse_qs(urlsplit(start.json()["url"]).query).items()}
    done = ctx.request.get(base+"/api/auth/callback/google?"+urlencode({"code":p["code_challenge"]+"."+p["nonce"],"state":p["state"]}),max_redirects=0)
    assert done.status == 303
    page = ctx.new_page()
    def fixture(route):
        request=route.request
        if request.method == "GET" and "view=reports" in request.url:
            route.fulfill(json={"role":"owner","reports":reports})
        elif request.method == "PATCH":
            payload=request.post_data_json
            assert payload["type"]=="report" and payload["id"]=="guardian-chat"
            reports[0]["state"]="closed" if payload["action"]=="close" else "open"
            route.fulfill(json={"ok":True})
        else:
            route.continue_()
    page.route("**/api/admin/moderation*",fixture)
    assert page.goto(base+"/en/admin").status == 200
    page.get_by_role("tab",name="Content").click()
    page.get_by_role("button",name="Reports",exact=True).click()
    chat=page.get_by_role("listitem").filter(has_text="Guardian · Assistant message")
    expect(chat).to_be_visible()
    expect(chat.get_by_text("@test-member")).to_be_visible()
    expect(chat.get_by_role("link")).to_have_count(0)
    expect(chat.get_by_text("fake transcript marker")).to_have_count(0)
    expect(page.get_by_role("link",name="Open comment")).to_have_attribute("href","/en/work/public-fixture#comment-reply-fixture")
    chat.get_by_role("button",name="Close report").click()
    expect(chat).to_have_count(0)
    page.get_by_label("Report status").select_option("closed")
    chat.get_by_role("button",name="Reopen report").click()
    expect(chat).to_have_count(0)
    for lang, notice in [("ar","Groq تفحص نص الرسالة الحالية"),("en","Groq may screen only this message")]:
        assert page.goto(base+"/"+lang+"/ai").status==200
        expect(page.locator(".talk-hint")).to_contain_text(notice)
        expect(page.locator(".talk-hint a")).to_have_attribute("href","/"+lang+"/privacy")
        assert page.locator("html").evaluate("(root)=>root.scrollWidth===root.clientWidth")
        page.locator(".talk-hint a").click()
        expect(page.get_by_role("heading",name="فحص السلامة ومراجعة البلاغات" if lang=="ar" else "Safety screening and report review")).to_be_visible()
    browser.close()
print("PASS Guardian metadata-only reports, legacy comment jumps, close/reopen, and Arabic/English composer disclosures")
