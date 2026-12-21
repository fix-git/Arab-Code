"""Browser check on a local Next fixture with Playwright/Chromium installed.

Run: node --import ./tests/fixtures.mts node_modules/next/dist/bin/next start --hostname 127.0.0.1 -p 3344
Then: ARAB_TEST_CHROMIUM=... python tests/profile-markdown.py
"""
import os
from urllib.parse import parse_qs, urlencode, urlparse

from playwright.sync_api import expect, sync_playwright

base = os.environ.get("ARAB_TEST_BASE", "http://localhost:3344")
assert urlparse(base).hostname == "localhost"
headers = {"Origin": base, "Content-Type": "application/json"}
svg = '<svg xmlns="http://www.w3.org/2000/svg" width="110" height="20"><rect width="110" height="20" fill="purple"/></svg>'
hosts = (
    "img.shields.io", "api.star-history.com", "streak-stats.demolab.com",
    "github-readme-activity-graph.vercel.app",
)
bio = """
[Arabic TOC](#نبذة) · [English TOC](#about) · [Encoded TOC](#%D9%86%D8%A8%D8%B0%D8%A9-1)

> [!IMPORTANT]
> Keep **this** note.
>
> - Nested item

> Regular quote, not an alert.

<div align="center" data-unknown="blocked" onclick="ignored">
  <h1 id="forged-heading">About</h1>
  <p><b>Author HTML</b><br><a href="https://github.com" rel="none">Repository</a></p>
</div>

![Local assets](./assets/arab-code-mark.svg)

""" + " ".join(f"![{host}](https://{host}/example.svg)" for host in hosts) + """

<table><tr><td align="right" width="130">Raw table</td><td>Next cell</td></tr></table>

| Column 1 | Column 2 | Column 3 | Column 4 |
| --- | --- | --- | --- |
| GFM table | More entries | Arabic عربي | Inline `code` |

~~Struck~~ https://github.com
- [x] Complete

<script>RENDERED_BAD_SCRIPT</script>
<form action="https://example.invalid">RENDERED_BAD_FORM</form>
<svg><title>RENDERED_BAD_SVG</title></svg>
<aside data-gfm-important="true">No forged callout</aside>
<a href="javascript:void(0)" onclick="ignored">Link without destination</a>
<input type="checkbox" checked>
<img src="../assets/arab-code-mark.svg" alt="Traversal alt">
<img src="//img.shields.io/example.svg" alt="Unsafe alt">
<img src="https://img.shields.io.example.invalid/example.svg" alt="Unlisted host alt">

```md
> [!IMPORTANT]
```

## نبذة

محتوى عربي.

### نبذة

Second heading.
"""

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get("ARAB_TEST_CHROMIUM"), args=["--no-sandbox"],
    )
    for lang, width, scheme in (("ar", 360, "dark"), ("en", 1100, "light")):
        context = browser.new_context(
            viewport={"width": width, "height": 800}, color_scheme=scheme,
            is_mobile=width==360, has_touch=width==360,
        )
        for host in hosts:
            context.route(f"https://{host}/**", lambda route: route.fulfill(
                body=svg, content_type="image/svg+xml",
            ))
        login = context.request.post(base+"/api/auth/start/github", headers=headers, data={"lang":lang})
        assert login.ok, login.text()
        q = parse_qs(urlparse(login.json()["url"]).query)
        callback = context.request.get(base+"/api/auth/callback/github?"+urlencode({
            "code":q["code_challenge"][0]+".", "state":q["state"][0],
        }), max_redirects=0)
        assert callback.status == 303, callback.text()
        saved = context.request.post(base+"/api/hub", headers=headers, data={
            "type":"profile", "handle":"gfmfixture", "displayName":"Test README", "bio":bio,
        })
        assert saved.ok, saved.text()
        page = context.new_page()
        url = f"{base}/{lang}/u/gfmfixture"
        r = page.goto(url)
        csp = r.headers["content-security-policy"].split("img-src ")[1].split(";")[0]
        assert all(f"https://{host}" in csp.split() for host in hosts)
        body = page.locator(".ac-bio")
        expect(body).to_have_attribute("dir","auto")
        expect(page.locator("html")).to_have_class("dark" if scheme == "dark" else "")
        callout = body.locator("aside.ac-bio-important")
        expect(callout).to_have_count(1)
        expect(callout.get_by_text("مهم" if lang=="ar" else "Important", exact=True)).to_be_visible()
        expect(callout.locator("svg")).to_be_visible()
        expect(callout.locator("strong")).to_have_text("this")
        expect(callout.locator("li")).to_have_text("Nested item")
        expect(body.locator("blockquote")).to_have_count(1)
        expect(body.locator("pre")).to_contain_text("[!IMPORTANT]")
        expect(body.get_by_text("Author HTML",exact=True)).to_be_visible()
        expect(body.locator("[onclick],[data-unknown],#forged-heading,script,form")).to_have_count(0)
        expect(body.locator("a[href^='javascript:'],img[src*='example.invalid']")).to_have_count(0)
        expect(body).not_to_contain_text("RENDERED_BAD_")
        expect(body.locator("input")).to_have_count(1)
        expect(body.locator("input")).to_be_disabled()
        expect(body.locator("table")).to_have_count(2)
        expect(body.locator("del")).to_have_text("Struck")
        expect(body.locator("a[href='#bio-نبذة']")).to_have_text("Arabic TOC")
        expect(body.locator("a[href='#bio-نبذة-1']")).to_have_text("Encoded TOC")
        body.get_by_text("Arabic TOC", exact=True).click()
        expect(page.locator("#bio-نبذة")).to_be_in_viewport()
        body.get_by_text("English TOC", exact=True).click()
        expect(page.locator("#bio-about")).to_be_in_viewport()
        page.goto(url+"#%D9%86%D8%A8%D8%B0%D8%A9-1",wait_until="networkidle")
        expect(page.locator("#bio-نبذة-1")).to_be_in_viewport()
        expect(body.locator("img[src='/assets/arab-code-mark.svg']")).to_be_visible()
        expect(body).to_contain_text("Traversal alt")
        asset = context.request.get(base+"/assets/arab-code-mark.svg")
        assert asset.ok and asset.headers["content-type"].startswith("image/svg+xml")
        for host in hosts:
            img = body.get_by_alt_text(host,exact=True)
            img.scroll_into_view_if_needed()
            assert img.evaluate("el => el.getBoundingClientRect().width <= el.parentElement.clientWidth")
            assert img.evaluate("el => el.decode().then(() => el.naturalWidth > 0)")
        if width == 360:
            table = body.locator(".ac-bio-table").filter(has_text="GFM table")
            assert table.evaluate("el => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === 'auto'")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            assert body.locator("img").evaluate_all("els => new Set(els.slice(1).map(x=>Math.round(x.getBoundingClientRect().top))).size > 1")
        page.goto(f"{base}/{lang}/edit-profile")
        page.get_by_role("button",name="معاينة" if lang=="ar" else "Preview",exact=True).click()
        expect(page.locator(".ac-bio-preview .ac-bio-important")).to_be_visible()
        context.close()
    browser.close()
print("PASS: localized public profile/edit preview, strict HTML, GFM, direct and TOC fragments, assets and CSP, mobile overflow and dark mode")
