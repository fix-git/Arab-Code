"""Run against a local built app preloaded with tests/fixtures.mts and
ARAB_ADMIN_OWNER_EMAIL=qa@example.invalid. Requires Python Playwright/Chromium.
"""
import json
import os
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit, parse_qs
from urllib.request import build_opener, HTTPRedirectHandler, Request

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("ARAB_TEST_BASE", "http://localhost:3314")
PASSWORD = "Fixture-Comment-Badges-Password!"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def call(path, body=None, cookie="", method=None, status=200):
    request = Request(BASE + path, json.dumps(body).encode() if body is not None else None,
                      {"Origin": BASE, "Content-Type": "application/json", "Cookie": cookie}, method=method)
    try:
        result = build_opener(NoRedirect).open(request, timeout=12)
    except HTTPError as error:
        result = error
    with result:
        data = result.read()
        assert result.status == status, (path, result.status, data[:400])
        cookies = result.headers.get_all("Set-Cookie", [])
        return (json.loads(data) if data.startswith((b"{", b"[")) else data), cookies


def session(cookies, name="session"):
    return next(c.split(";")[0] for c in cookies if c.startswith("__Host-arab-" + name + "="))


start, cookies = call("/api/auth/start/google", {"lang": "en"})
params = {k: v[0] for k, v in parse_qs(urlsplit(start["url"]).query).items()}
query = urlencode({"code": params["code_challenge"] + "." + params["nonce"], "state": params["state"]})
_, cookies = call("/api/auth/callback/google?" + query, cookie=session(cookies, "oauth"), status=303)
owner = session(cookies)


def member(handle, name, badge):
    _, cookies = call("/api/auth/register", {"email": handle + "@example.invalid", "username": handle, "password": PASSWORD})
    cookie = session(cookies)
    call("/api/hub", {"type": "profile", "handle": handle, "bio": "", "displayName": name}, cookie)
    call("/api/admin/users", {"handle": handle, "verification": badge}, owner, "PATCH")
    return cookie


def comment(cookie, text, parent=""):
    data, _ = call("/api/hub", {"type": "mark", "kind": "comment", "item": "dunes", "on": True,
                                "parent": parent, "message": text}, cookie)
    return data["id"]


standard = member("badge_std", "مطوّر التحقق", "standard")
pro = member("badge_pro", "Verified Developer", "pro")
fallback = member("badge_handle", "", "pro")
paged = comment(pro, "Old paginated root")
for _ in range(20):
    comment(pro, "Other root test entry")
root = comment(standard, "Verified root fixture")
reply = comment(pro, "Verified child fixture", root)
empty = comment(fallback, "No-display-name fixture", reply)

first, _ = call("/api/hub?item=dunes&tree=1")
assert first["more"] and len(first["rows"]) == 20
current = next(r for r in first["rows"] if r["id"] == root)
assert current["displayName"] == "مطوّر التحقق" and current["verification"] == "standard"
page, _ = call("/api/hub?item=dunes&tree=1&after=" + first["rows"][-1]["id"])
assert next(r for r in page["rows"] if r["id"] == paged)["verification"] == "pro"
nested, _ = call("/api/hub?item=dunes&tree=1&parent=" + root)
assert [r["id"] for r in nested["rows"]] == [reply, empty]
assert nested["rows"][0]["verification"] == "pro"
assert not nested["rows"][1]["displayName"]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"), args=["--no-sandbox"])
    for language in ("ar", "en"):
        for theme in ("light", "dark"):
            ctx = browser.new_context(viewport={"width": 360, "height": 800}, color_scheme=theme, is_mobile=True, has_touch=True)
            browser_page = ctx.new_page()
            assert browser_page.goto(BASE + f"/{language}/work/dunes#comments").ok
            article = browser_page.locator(f'[id="{root}"]')
            mark = article.locator(".ac-verification-mark")
            expect(mark).to_be_visible()
            asset = f'Authentication_mark_{"dark" if theme == "light" else "light"}.svg'
            assert asset in mark.evaluate("e => getComputedStyle(e).backgroundImage")
            assert mark.evaluate("e => getComputedStyle(e).paddingInlineStart === '0px'")
            assert mark.evaluate("e => e.getBoundingClientRect().right <= e.nextElementSibling.getBoundingClientRect().left")
            article.get_by_role("button", name="عرض الردود" if language == "ar" else "View replies", exact=False).click()
            child = browser_page.locator(f'[id="{reply}"] .ac-verification-mark')
            expect(child).to_be_visible()
            assert "Authentication_mark_pro.svg" in child.evaluate("e => getComputedStyle(e).backgroundImage")
            assert child.evaluate("e => e.getBoundingClientRect().right <= e.nextElementSibling.getBoundingClientRect().left")
            author = browser_page.locator(f'[id="{empty}"] .cm-author')
            expect(author.get_by_text("@badge_handle", exact=True)).to_be_visible()
            expect(author.locator(".ac-verification-mark")).to_have_count(0)
            assert browser_page.request.get(BASE + "/" + asset).ok
            ctx.close()
    browser.close()
print("PASS real comment API root/nested/pagination plus browser display, badge artwork and physical left position in AR/EN light/dark")
