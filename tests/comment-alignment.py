"""Comment placement and bidi regression with a local signed fixture."""
import os
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

base = os.getenv("ARAB_TEST_BASE", "http://localhost:3351")
assert urlsplit(base).hostname == "localhost"
headers = {"Origin": base, "Content-Type": "application/json"}
english = "Wow, thanks!"
arabic = "شرح ممتاز!"
mixed = "جميل، رابط GitHub واضح."
def layout(locator, side, direction, english_text=False):
    expect(locator).to_be_visible()
    metrics = locator.evaluate("""node => {
      const text=[...node.childNodes].find(n=>n.nodeType===3 && n.textContent.trim());
      const box=node.getBoundingClientRect();
      const range=new Range(); range.selectNodeContents(node);
      const glyph=range.getBoundingClientRect();
      const bounds=(offset)=>{range.setStart(text,offset);range.setEnd(text,offset+1);return range.getBoundingClientRect().left;};
      return {align:getComputedStyle(node).textAlign,dir:getComputedStyle(node).direction,
        left:glyph.left-box.left,right:box.right-glyph.right,first:bounds(0),last:bounds(text.length-1)};
    }""")
    assert metrics["align"] == side and metrics["dir"] == direction, metrics
    assert abs(metrics[side]) <= 2, metrics
    if english_text:
        assert metrics["first"] < metrics["last"], metrics

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH", "/tmp/chromium"),
                                args=["--no-sandbox", "--disable-dev-shm-usage"])
    ctx = browser.new_context(viewport={"width":320,"height":750}, is_mobile=True, has_touch=True)
    def post(body):
        r = ctx.request.post(base+"/api/hub",headers=headers,data=body)
        assert r.ok, r.text()
        return r.json()
    assert ctx.request.post(base+"/api/auth/register",headers=headers,data={
        "username":"commentalign","password":"Fixture-Comment-Password!","email":"commentalign@example.invalid"}).ok
    post({"type":"profile","handle":"commentalign","displayName":"Fixture commenter","bio":""})
    work = post({"type":"write","kind":"snippet","title":"Comment layout fixture","tech":"JS","summary":"Fixture",
                 "files":[{"name":"demo.js","code":"const n = 1;"}],"revision":0,"live":True})
    for message in (english, arabic, mixed):
        comment = post({"type":"mark","item":work["id"],"kind":"comment","on":True,"message":message})
        if message == english:
            english_id = comment["id"]
    page=ctx.new_page()
    for lang, side, expand, reply in [("ar","right","عرض كل التعليقات","رد"),("en","left","Show all comments","Reply")]:
        assert page.goto(base+"/"+lang+"/work/"+work["id"]+"#comment-"+english_id).ok
        layout(page.locator(".ac-comment-focus-body article[data-selected] p"),side,"ltr",True)
        page.get_by_role("button", name=expand, exact=True).click()
        thread=page.locator(".cm-list")
        for label, direction in [(english,"ltr"),(arabic,"rtl"),(mixed,"rtl")]:
            layout(thread.locator(".ac-reply-text").filter(has_text=label),side,direction,label==english)
        thread.locator(".cm-line").filter(has_text=english).get_by_role("button",name=reply,exact=True).click()
        layout(page.locator(".cm-target > div > div"),side,"ltr",True)
        assert page.locator("html").evaluate("el=>el.scrollWidth===el.clientWidth")
    browser.close()
print("PASS Arabic/English comment alignment, glyph order and mobile thread/quote/focus layout")
