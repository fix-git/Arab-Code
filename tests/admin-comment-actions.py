"""Arabic mobile workflow using only the signed local fixture."""
import os
from urllib.parse import parse_qs, urlencode, urlsplit
from playwright.sync_api import expect, sync_playwright

base=os.getenv("ARAB_TEST_BASE","http://localhost:3349")
assert urlsplit(base).hostname=="localhost"
headers={"Origin":base,"Content-Type":"application/json"}
def oauth(ctx, provider):
    r=ctx.request.post(base+"/api/auth/start/"+provider,headers=headers,data={"lang":"ar"})
    assert r.ok
    q={k:v[0] for k,v in parse_qs(urlsplit(r.json()["url"]).query).items()}
    r=ctx.request.get(base+"/api/auth/callback/"+provider+"?"+urlencode({
        "code":q["code_challenge"]+"."+q.get("nonce",""),"state":q["state"]}),max_redirects=0)
    assert r.status==303

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/tmp/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
    owner=browser.new_context()
    oauth(owner,"google")
    assert owner.request.patch(base+"/api/admin/moderation",headers=headers,data={"type":"premoderation","enabled":False}).ok
    moderator=browser.new_context(viewport={"width":320,"height":750},is_mobile=True,has_touch=True)
    oauth(moderator,"github")
    assert moderator.request.post(base+"/api/hub",headers=headers,data={
        "type":"profile","handle":"mobilecommentmod","displayName":"Mobile mod","bio":""}).ok
    assert owner.request.patch(base+"/api/admin/users",headers=headers,data={"handle":"mobilecommentmod","role":"moderator"}).ok
    member=browser.new_context()
    assert member.request.post(base+"/api/auth/register",headers=headers,data={
        "email":"mobilecommenter@example.invalid","username":"mobilecommenter","password":"Fixture-Password-Long-123!"}).ok
    assert member.request.post(base+"/api/hub",headers=headers,data={
        "type":"profile","handle":"mobilecommenter","displayName":"Mobile commenter","bio":""}).ok
    work=member.request.post(base+"/api/hub",headers=headers,data={"type":"write","kind":"snippet","title":"Fixture mobile work",
        "summary":"Fixture","tech":"JS","files":[{"name":"test.js","code":"const n=1"}],"revision":0,"live":True}).json()
    comment="synthetic-flag-marker mobile report"
    posted=member.request.post(base+"/api/hub",headers=headers,data={
        "type":"mark","item":work["id"],"kind":"comment","message":comment,"on":True})
    assert posted.ok
    focus=base+"/api/hub?item="+work["id"]+"&focus="+posted.json()["id"]
    page=moderator.new_page()
    errors=[]
    page.on("pageerror",lambda err:errors.append(str(err)))
    assert page.goto(base+"/ar/admin").ok
    page.get_by_role("tab",name="المحتوى",exact=True).click()
    page.get_by_role("button",name="البلاغات",exact=True).click()
    card=page.get_by_role("listitem").filter(has_text=comment)
    expect(card.get_by_role("button",name="إرسال تحذير",exact=True)).to_be_visible()
    card.get_by_role("button",name="إرسال تحذير",exact=True).click()
    warning="راجع قواعد التعليقات. رسالة اختبار خاصة."
    card.get_by_role("textbox").fill(warning)
    card.get_by_role("button",name="راجع التحذير",exact=True).click()
    dialog=page.get_by_role("dialog")
    expect(dialog.get_by_text(warning,exact=False)).to_be_visible()
    dialog.get_by_role("button",name="أرسل التحذير",exact=True).click()
    expect(page.get_by_text("تم الحفظ.",exact=True)).to_be_visible()
    assert member.request.get(focus).ok
    assert any(n["message"]==warning for n in member.request.get(base+"/api/moderation/notices").json()["notices"])
    assert moderator.request.get(base+"/api/moderation/notices").json()["notices"]==[]
    expect(page.get_by_role("button",name="التعليقات",exact=True)).to_have_count(0)
    card=page.get_by_role("listitem").filter(has_text=comment)
    card.get_by_role("button",name="حذف التعليق",exact=True).click()
    dialog.get_by_role("button",name="احذف التعليق",exact=True).click()
    expect(page.get_by_text("تم الحفظ.",exact=True)).to_be_visible()
    assert member.request.get(focus).status==404
    assert page.locator("html").evaluate("el=>el.scrollWidth===el.clientWidth")
    assert not errors, errors
    browser.close()
print("PASS Arabic mobile staff report warning and reported-comment removal")
