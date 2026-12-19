"""Local, signed fixture only; tests real charts and delayed API states."""
import os, re
from urllib.parse import urlencode, urlsplit, parse_qs
from playwright.sync_api import expect, sync_playwright

BASE=os.getenv("ARAB_TEST_BASE","http://localhost:3312")
assert urlsplit(BASE).hostname=="localhost"
H={"Origin":BASE,"Content-Type":"application/json"}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/tmp/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
    owner=browser.new_context(viewport={"width":1280,"height":860},color_scheme="dark")
    start=owner.request.post(BASE+"/api/auth/start/google",headers=H,data={"lang":"en"})
    assert start.ok,start.text()
    q={k:v[0] for k,v in parse_qs(urlsplit(start.json()["url"]).query).items()}
    finish=owner.request.get(BASE+"/api/auth/callback/google?"+urlencode({"code":q["code_challenge"]+"."+q.get("nonce",""),"state":q["state"]}),max_redirects=0)
    assert finish.status==303
    moderator=browser.new_context(viewport={"width":320,"height":760},is_mobile=True,has_touch=True,color_scheme="light")
    start=moderator.request.post(BASE+"/api/auth/start/github",headers=H,data={"lang":"ar"})
    assert start.ok,start.text()
    q={k:v[0] for k,v in parse_qs(urlsplit(start.json()["url"]).query).items()}
    finish=moderator.request.get(BASE+"/api/auth/callback/github?"+urlencode({"code":q["code_challenge"]+"."+q.get("nonce",""),"state":q["state"]}),max_redirects=0)
    assert finish.status==303
    creator=moderator.request.post(BASE+"/api/hub",headers=H,data={
        "type":"profile","handle":"dashmod","displayName":"Moderation fixture","bio":""})
    assert creator.ok,creator.text()
    promote=owner.request.patch(BASE+"/api/admin/users",headers=H,data={"handle":"dashmod","role":"moderator"})
    assert promote.ok,promote.text()
    data=moderator.request.get(BASE+"/api/admin/moderation?view=overview").json()
    assert data["role"]=="moderator" and data["overview"]["users"]>=2
    assert moderator.request.get(BASE+"/api/admin/health").status==403
    assert moderator.request.get(BASE+"/api/admin/mail").status==403
    assert moderator.request.get(BASE+"/api/admin/database").status==403
    assert moderator.request.get(BASE+"/api/admin/support").status==403
    assert moderator.request.get(BASE+"/api/admin/support?team=1").status==403
    guest=browser.new_context().request.get(BASE+"/ar/admin",max_redirects=0)
    assert guest.status==307 and guest.headers["location"].endswith("/ar/login")

    page=moderator.new_page()
    issues=[]
    page.on("pageerror",lambda err: issues.append(str(err)))
    page.route(re.compile(r"/api/admin/moderation\?view=overview$"),lambda route: (page.wait_for_timeout(850),route.continue_()))
    response=page.goto(BASE+"/ar/admin",wait_until="domcontentloaded")
    assert response.ok
    expect(page.get_by_role("heading",name="مركز الإشراف")).to_be_visible()
    expect(page.locator(".ac-admin-body:not([hidden]) .ac-admin-loading")).to_be_visible()
    expect(page.locator(".ac-admin-body:not([hidden]) figure")).to_have_count(3)
    expect(page.locator(".ac-admin-body:not([hidden]) .ac-admin-loading")).to_have_count(0)
    tabs=["نظرة عامة","الحسابات","البريد","المحتوى","الأدوات","قاعدة البيانات","فريق الدعم"]
    expect(page.get_by_role("tab")).to_have_text(tabs)
    protected_requests=[]
    page.on("request", lambda req: protected_requests.append(req.url)
            if re.search(r"/api/admin/(mail|database|health)(?:\?|$)",req.url) else None)
    for name in ["البريد","قاعدة البيانات"]:
        page.get_by_role("tab",name=name).click()
        expect(page.get_by_role("tabpanel",name=name).get_by_text("متاح للمالك فقط")).to_be_visible()
    page.get_by_role("tab",name="الأدوات").click()
    page.get_by_role("button",name="صحة المنصة",exact=True).click()
    expect(page.get_by_role("tabpanel",name="الأدوات").get_by_text("متاح للمالك فقط")).to_be_visible()
    assert not protected_requests,protected_requests
    support=page.get_by_role("tab",name="فريق الدعم")
    support.click()
    expect(page.get_by_role("tabpanel",name="فريق الدعم").get_by_role("alert")).to_contain_text("اطلب من المالك")
    grant=owner.request.patch(BASE+"/api/admin/support",headers=H,data={"staffHandle":"dashmod","enabled":True})
    assert grant.ok,grant.text()
    page.get_by_role("tab",name="نظرة عامة").click()
    with page.expect_response(lambda r:r.url==BASE+"/api/admin/support" and r.status==200):
        support.click()
    expect(page.get_by_role("heading",name="صندوق الدعم")).to_be_visible()
    expect(page.get_by_role("tabpanel",name="فريق الدعم").get_by_role("alert")).to_have_count(0)
    page.get_by_role("tab",name="نظرة عامة").click()
    expect(page.locator(".ac-overview-totals")).to_be_visible()
    assert page.locator("html").evaluate("(el)=>el.scrollWidth===el.clientWidth")
    assert page.locator(".ac-admin-geometry").bounding_box()["width"]>140
    actual=page.locator(".ac-overview-totals").locator("strong").first.inner_text()
    assert int(actual.replace("٬",""))==data["overview"]["users"]
    page.screenshot(path="/tmp/arab-dashboard-mobile.png")
    page.route(re.compile(r"/api/admin/users\?q="), lambda route: (page.wait_for_timeout(700),route.continue_()))
    page.get_by_role("tab",name="الحسابات").click()
    page.locator(".ac-admin-search").get_by_role("searchbox").fill("dashmod")
    page.locator(".ac-admin-search").get_by_role("button",name="بحث",exact=True).click()
    expect(page.locator(".ac-admin-body:not([hidden]) .ac-admin-loading")).to_be_visible()
    expect(page.get_by_role("button",name="إدارة الحساب")).to_be_visible()
    assert not issues,issues

    wide=owner.new_page()
    assert wide.goto(BASE+"/en/admin").ok
    expect(wide.get_by_role("heading",name="Arab Code administration")).to_be_visible()
    expect(wide.get_by_role("tab")).to_have_text(["Overview","Accounts","Mail","Content","Tools","Database","Support team"])
    expect(wide.locator(".ac-overview-grid figure")).to_have_count(2)
    bounds=wide.locator(".ac-overview-grid figure").evaluate_all("(cards)=>cards.map(x=>x.getBoundingClientRect().top)")
    assert bounds[0]==bounds[1],bounds
    assert wide.locator("html").evaluate("(el)=>el.scrollWidth===el.clientWidth")
    wide.screenshot(path="/tmp/arab-dashboard-desktop.png")
    browser.close()
print("PASS admin charts, RTL mobile moderator dashboard, owner desktop, and delayed overview/account skeletons")
