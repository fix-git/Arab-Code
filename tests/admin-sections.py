"""Integration check against a local test fixture instance and Chromium."""
import json, os, time
from urllib.parse import urlencode, parse_qs, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect

base=os.getenv("ARAB_TEST_BASE","http://localhost:3312")
assert urlsplit(base).hostname == "localhost"
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
opener=build_opener(NoRedirect)
def call(path, body=None, cookie="", method=None, status=200):
    r=Request(base+path, data=json.dumps(body).encode() if body is not None else None,
              headers={"Origin":base,"Cookie":cookie,"Content-Type":"application/json"},method=method)
    try: response=opener.open(r,timeout=10)
    except HTTPError as error: response=error
    with response:
        data=response.read()
        assert response.status==status,(path,response.status,data[:200])
        return (json.loads(data) if data.startswith(b"{") else {}),response.headers.get_all("Set-Cookie",[])
def cookie(headers,name="session"):
    return next(x.split(";")[0] for x in headers if x.startswith("__Host-arab-"+name+"="))

start,c=call("/api/auth/start/google",{"lang":"en"})
p={k:v[0] for k,v in parse_qs(urlsplit(start["url"]).query).items()}
_,c=call("/api/auth/callback/google?"+urlencode({"code":p["code_challenge"]+"."+p["nonce"],"state":p["state"]}),
          cookie=cookie(c,"oauth"),status=303)
owner=cookie(c)
_,c=call("/api/auth/register",{"email":"admin-visual@example.invalid","username":"visualmember","password":"Synthetic-Freeze-Password!"})
member=cookie(c)
call("/api/hub",{"type":"profile","handle":"visualmember","displayName":"اختبار الحساب","bio":""},member)
call("/api/admin/moderation",{"type":"warn","handle":"visualmember","message":"Private fixture notice"},owner,"PATCH")
call("/api/admin/health",cookie=member,status=403)
if os.getenv("ARAB_TEST_SAFETY_REPORTS"):
    msg="synthetic-flag-marker in selected reply"
    work,_=call("/api/hub",{"type":"write","kind":"snippet","title":"Report fixture","tech":"JS","summary":"Sample fixture","files":[{"name":"index.js","code":"const x = 1;"}],"revision":0,"live":True},member)
    root,_=call("/api/hub",{"type":"mark","item":work["id"],"kind":"comment","on":True,"message":"Fixture root"},member)
    reply,_=call("/api/hub",{"type":"mark","item":work["id"],"kind":"comment","on":True,"parent":root["id"],"message":msg},member)
    for _ in range(50):
        payload,_=call("/api/admin/moderation?view=reports",cookie=owner)
        if any(r.get("comment")==reply["id"] for r in payload["reports"]): break
        time.sleep(.1)
    else: raise AssertionError("Missing fixture report")

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/tmp/chromium"),
                               args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    ctx=browser.new_context(viewport={"width":360,"height":800},locale="ar-EG", is_mobile=True,has_touch=True)
    auth=ctx.request.post(base+"/api/auth/start/google",headers={"Origin":base},data={"lang":"ar"})
    assert auth.ok,auth.text()
    q={k:v[0] for k,v in parse_qs(urlsplit(auth.json()["url"]).query).items()}
    finish=ctx.request.get(base+"/api/auth/callback/google?"+urlencode({"code":q["code_challenge"]+"."+q["nonce"],"state":q["state"]}),max_redirects=0)
    assert finish.status==303
    assert ctx.request.get(base+"/api/admin/health").ok
    page=ctx.new_page()
    assert page.goto(base+"/ar/admin").status==200
    expect(page.get_by_role("tablist")).to_be_visible()
    page.get_by_role("tab",name="الحسابات").click()
    page.get_by_role("searchbox").fill("visualmember")
    page.get_by_role("search").get_by_role("button",name="بحث",exact=True).click()
    page.get_by_role("button",name="إدارة الحساب").click()
    expect(page.get_by_role("heading",name="آخر التحذيرات الخاصة")).to_be_visible()
    expect(page.get_by_text("Private fixture notice")).to_be_visible()
    expect(page.locator(".ac-admin-panel").get_by_text("اختبار الحساب")).to_be_visible()
    assert page.locator("html").evaluate("(html)=>html.scrollWidth===html.clientWidth")
    page.get_by_role("button",name="استئنافات الحسابات").click()
    expect(page.get_by_role("button",name="استئنافات الحسابات")).to_have_attribute("aria-pressed","true")
    page.get_by_role("tab",name="المحتوى").click()
    page.get_by_role("button",name="الأعمال المميّزة",exact=True).click()
    expect(page.get_by_role("button",name="الأعمال المميّزة",exact=True)).to_have_attribute("aria-pressed","true")
    page.get_by_role("button",name="استئنافات المحتوى",exact=True).click()
    expect(page.get_by_role("button",name="استئنافات المحتوى",exact=True)).to_have_attribute("aria-pressed","true")
    page.get_by_role("tab",name="الأدوات").click()
    expect(page.get_by_role("tabpanel",name="الأدوات").get_by_text("تحذير خاص",exact=True)).to_be_visible()
    page.get_by_role("button",name="صحة المنصة",exact=True).click()
    expect(page.get_by_role("heading",name="حالة تشغيل المنصة")).to_be_visible()
    expect(page.get_by_role("heading",name="صور الملفات الشخصية")).to_be_visible()
    if os.getenv("ARAB_TEST_SAFETY_REPORTS"):
        page.get_by_role("tab",name="المحتوى").click()
        page.get_by_role("button",name="البلاغات",exact=True).click()
        report=page.locator(".ac-admin-list > li").filter(has_text=msg)
        expect(report).to_be_visible()
        report.get_by_role("link",name="افتح التعليق").click()
        expect(page.get_by_role("dialog",name="التعليق المحدد")).to_be_visible()
        expect(page.locator(".ac-comment-focus article[data-selected]")).to_contain_text(msg)
        expect(page.locator(".ac-comment-focus")).to_contain_text("Fixture root")
        page.get_by_role("button",name="عرض كل التعليقات").click()
        expect(page.get_by_role("dialog",name="التعليق المحدد")).to_have_count(0)
    browser.close()
print("PASS: mobile Arabic admin navigation, account dossier, audit, appeals, featured and health")
