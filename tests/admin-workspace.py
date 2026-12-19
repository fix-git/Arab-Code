"""Verifies the integrated admin workspace against a local signed fixture only."""
import os, re
from urllib.parse import parse_qs, urlencode, urlsplit
from playwright.sync_api import expect, sync_playwright

base=os.getenv("ARAB_TEST_BASE","http://localhost:3312")
assert urlsplit(base).hostname=="localhost"
headers={"Origin":base,"Content-Type":"application/json"}
def oauth(ctx,provider):
    res=ctx.request.post(base+"/api/auth/start/"+provider,headers=headers,data={"lang":"ar"})
    assert res.ok,res.text()
    q={k:v[0] for k,v in parse_qs(urlsplit(res.json()["url"]).query).items()}
    f=ctx.request.get(base+"/api/auth/callback/"+provider+"?"+urlencode({
        "code":q["code_challenge"]+"."+q.get("nonce",""),"state":q["state"]}),max_redirects=0)
    assert f.status==303
    assert ctx.request.get(base+"/api/moderation/notices").status==200

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/tmp/chromium"), args=["--no-sandbox","--disable-dev-shm-usage"])
    guest=browser.new_context()
    assert guest.request.get(base+"/api/admin/database").status==403
    owner=browser.new_context(viewport={"width":360,"height":830},is_mobile=True,has_touch=True)
    oauth(owner,"google")
    good=owner.request.get(base+"/api/admin/database")
    assert good.ok,good.text()
    db=good.json()
    assert db["available"] and db["responseMs"]>=0 and db["checkedAt"]>0
    assert {"name":"users","state":"ready"} in db["tables"]
    assert all(set(row)=={"name","state"} for row in db["tables"])
    assert "private" in good.headers["cache-control"] and "no-store" in good.headers["cache-control"]
    mod=browser.new_context(viewport={"width":320,"height":750},is_mobile=True,has_touch=True)
    oauth(mod,"github")
    assert mod.request.post(base+"/api/hub",headers=headers,data={"type":"profile","handle":"suitestaff","displayName":"Suite Staff","bio":""}).ok
    assert owner.request.patch(base+"/api/admin/users",headers=headers,data={"handle":"suitestaff","role":"moderator"}).ok
    assert mod.request.get(base+"/api/admin/database").status==403
    assert mod.request.get(base+"/api/admin/mail").status==403

    page=owner.new_page()
    page.on("pageerror",lambda e: (_ for _ in ()).throw(AssertionError(str(e))))
    page.route(re.compile(r"/api/admin/(database|mail|appeals|moderation\?view=reports).*"),
               lambda route:(page.wait_for_timeout(750),route.continue_()))
    assert page.goto(base+"/ar/admin").ok
    active=page.locator(".ac-admin-body:not([hidden])")
    expect(active.get_by_role("heading",name="مركز إدارة عرب كود")).to_be_visible()
    for name in ("الحسابات","المحتوى","الأدوات","البريد","قاعدة البيانات"):
        page.get_by_role("tab",name=name,exact=True).click()
        expect(active.locator(".ac-admin-geometry")).to_be_visible()
        assert page.locator("html").evaluate("(el)=>el.scrollWidth===el.clientWidth"),name
        if name=="الحسابات":
            expect(active.get_by_role("heading",name="دليل الحسابات")).to_be_visible()
            active.get_by_role("button",name="استئنافات الحسابات").click()
            expect(active.locator('[data-skeleton="appeals"]')).to_be_visible()
        if name=="المحتوى":
            active.get_by_role("button",name="البلاغات",exact=True).click()
            expect(active.locator('[data-skeleton="reports"]')).to_be_visible()
            expect(active.get_by_role("heading",name="بلاغات تحتاج مراجعة بشرية")).to_be_visible()
        if name=="الأدوات":
            expect(active.get_by_role("heading",name="سجل قرارات الإدارة")).to_be_visible()
        if name=="البريد":
            expect(active.locator(".ac-admin-mail-steps > li")).to_have_count(3)
            expect(active.locator('[data-skeleton="mail"]')).to_be_visible()
        if name=="قاعدة البيانات":
            expect(active.locator('[data-skeleton="database"]')).to_be_visible()
            expect(active.get_by_role("heading",name="جاهزية البنية")).to_be_visible()
            expect(active.get_by_text("استجاب للفحص")).to_be_visible()
            page.screenshot(path="/tmp/arab-admin-suite-db.png")
            active.get_by_role("button",name="إعادة الفحص").click()
            expect(active.locator('[data-skeleton="database"]')).to_be_visible()
            expect(active.get_by_text("استجاب للفحص")).to_be_visible()

    m=mod.new_page()
    assert m.goto(base+"/ar/admin").ok
    expect(m.get_by_role("heading",name="مركز الإشراف")).to_be_visible()
    m.get_by_role("tab",name="قاعدة البيانات").click()
    expect(m.get_by_text("استجاب للفحص")).to_be_visible()
    m.get_by_role("tab",name="البريد").click()
    expect(m.locator(".ac-admin-mail-steps > li")).to_have_count(3)
    browser.close()
print("PASS all admin sections, mobile geometry and delayed skeletons, DB connection/schema and staff access parity")
