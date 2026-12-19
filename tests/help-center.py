"""Verify every guide route and the Help Center header, search, and article links."""
import os
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

base=os.getenv("ARAB_TEST_BASE","http://localhost:3320")
assert urlsplit(base).hostname=="localhost"
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/tmp/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
    count=17
    for lang, query, category in [
        ("ar","تحذير","الأمان وقرارات الإشراف"),
        ("en","private warning","Safety and moderation"),
    ]:
        page=browser.new_page(viewport={"width":320,"height":740},is_mobile=True,has_touch=True,color_scheme="dark")
        assert page.goto(f"{base}/{lang}/help").ok
        expect(page.locator(".hc-top .ac-brand span")).to_have_text("Arab code")
        expect(page.locator(".hc-top .ac-brand span")).to_be_visible()
        links=page.locator(".hc-categories li a").evaluate_all("(nodes)=>nodes.map(n=>n.href)")
        assert len(links)==len(set(links))==count
        for link in links:
            response=page.request.get(link)
            assert response.ok and '<h1>' in response.text(),link
            markdown=page.request.get(link.replace("/articles/","/markdown/"))
            assert markdown.ok and markdown.text().startswith("# "),link
        expect(page.locator(".hc-category")).to_have_count(6)
        page.locator(".hc-search-top").click()
        dialog=page.locator("dialog[open]")
        dialog.get_by_role("button",name=category,exact=True).click()
        dialog.get_by_role("searchbox").fill(query)
        dialog.locator('a[href$="/private-warnings"]').click()
        expect(page.locator("h1")).to_contain_text("تحذير" if lang=="ar" else "private warning")
        expect(page.locator(f'article a[href="/{lang}/notifications"]')).to_be_visible()
        expect(page.locator(f'article a[href="/{lang}/appeals"]')).to_be_visible()
        markdown=page.request.get(f"{base}/{lang}/help/markdown/private-warnings").text()
        assert f"arabcode.bmg-inc.web.id/{lang}/appeals)" in markdown
        for width in [320,360,375,393,430,820,1280]:
            page.set_viewport_size({"width":width,"height":740})
            expect(page.locator(".hc-top .ac-brand span")).to_be_visible()
            header=page.locator(".hc-top").evaluate("""header => {
              const bounds=header.getBoundingClientRect();
              return [...header.children].filter(el=>el.getBoundingClientRect().width && el.tagName!=='DIALOG')
                .every(el=>{const b=el.getBoundingClientRect(); return b.left>=bounds.left && b.right<=bounds.right});
            }""")
            assert header,(lang,width)
            assert page.locator("html").evaluate("(el)=>el.scrollWidth===el.clientWidth"),(lang,width)
        if lang=="ar":
            page.set_viewport_size({"width":393,"height":740})
            page.screenshot(path="/tmp/arab-help-mobile.png")
        page.close()
    browser.close()
print("PASS 17 guides in both languages, Markdown, moderation search, and header at seven widths")
