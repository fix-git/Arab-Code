"""Use isolated fixture server with ARAB_ADMIN_OWNER_EMAIL=qa@example.invalid and ARAB_TEST_SUPABASE=1."""
import base64, os, time
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit
from playwright.sync_api import expect, sync_playwright

base=os.getenv("ARAB_TEST_BASE","http://localhost:3325")
assert urlsplit(base).hostname=="localhost"
headers={"Origin":base,"Content-Type":"application/json"}
endpoint=base+"/api/admin/account-deletion"
def login(ctx,provider):
    flow=ctx.request.post(base+"/api/auth/start/"+provider,headers=headers,data={"lang":"ar"})
    assert flow.ok,flow.text()
    q={k:v[0] for k,v in parse_qs(urlsplit(flow.json()["url"]).query).items()}
    result=ctx.request.get(base+"/api/auth/callback/"+provider+"?"+urlencode({"code":q["code_challenge"]+"."+q.get("nonce",""),"state":q["state"]}),max_redirects=0)
    assert result.status==303 and any(c["name"]=="__Host-arab-session" for c in ctx.cookies()),result.text()
def profile(ctx,handle):
    r=ctx.request.post(base+"/api/hub",headers=headers,data={"type":"profile","handle":handle,"displayName":handle,"bio":""})
    assert r.ok,r.text()
def preparation(ctx,handle):
    return ctx.request.post(endpoint,headers=headers,data={"handle":handle})
def remove(ctx,handle,proof,confirmation):
    return ctx.request.delete(endpoint,headers=headers,data={"handle":handle,"proof":proof,"confirmation":confirmation})

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/tmp/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
    owner,mod,m= [browser.new_context(viewport={"width":360,"height":780},is_mobile=True,has_touch=True) for _ in range(3)]
    login(owner,"google")
    login(mod,"github")
    profile(owner,"ownertest")
    profile(mod,"moddeletes")
    promote=owner.request.patch(base+"/api/admin/users",headers=headers,data={"handle":"moddeletes","role":"moderator"})
    assert promote.ok,promote.text()
    member=m.request.post(base+"/api/auth/register",headers=headers,data={
        "email":"delete-me@example.invalid","username":"deleteme","password":"Only-In-A-Local-Fixture-34903!"})
    assert member.ok,member.text()
    profile(m,"deleteme")
    work=m.request.post(base+"/api/hub",headers=headers,data={
        "type":"write","kind":"snippet","title":"Disposable test","summary":"Disposable account check","tech":"JS","live":True,
        "files":[{"name":"index.js","code":"const n = 10;"}],"revision":0})
    assert work.ok,work.text()
    work_id=work.json()["id"]
    photo=m.request.post(base+"/api/profile/image?slot=avatar",headers={"Origin":base,"Content-Type":"image/png"},
        data=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAF0lEQVR4nGNkSDnBQAgwEVQxqmgAFAEAG9oBRJzm0BAAAAAASUVORK5CYII="))
    assert photo.ok,photo.text()
    photo_url=base+photo.json()["url"]
    assert m.request.get(photo_url).ok
    assert preparation(m,"deleteme").status==403
    assert preparation(mod,"ownertest").status==403
    assert preparation(owner,"ownertest").status==403
    assert preparation(mod,"moddeletes").status==403
    assert preparation(mod,"arabcode").status==403
    cross=mod.request.post(endpoint,headers={**headers,"Origin":"https://invalid.example"},data={"handle":"deleteme"})
    assert cross.status==403
    receipt=preparation(mod,"deleteme")
    assert receipt.ok,receipt.text()
    plan=receipt.json()
    assert plan["count"]==1 and set(plan)=={"count","proof"}
    assert remove(mod,"deleteme",plan["proof"],"not_the_handle").status==400
    assert remove(owner,"deleteme",plan["proof"],"@deleteme").status==409

    page=mod.new_page()
    assert page.goto(base+"/ar/admin").ok
    page.get_by_role("tab",name="الحسابات").click()
    page.get_by_role("searchbox").fill("deleteme")
    page.locator(".ac-admin-search").get_by_role("button",name="بحث",exact=True).click()
    page.get_by_role("button",name="إدارة الحساب").click()
    page.get_by_role("button",name="حذف الحساب",exact=True).click()
    dlg=page.get_by_role("dialog")
    accept=dlg.get_by_role("button",name="احذف الحساب نهائيًا")
    expect(accept).to_be_disabled()
    dlg.get_by_role("button",name="إلغاء",exact=True).click()
    assert m.request.get(base+"/ar/work/"+work_id).ok
    page.get_by_role("button",name="حذف الحساب",exact=True).click()
    dlg.get_by_role("textbox").fill("@deleteme")
    accept.click()
    expect(page.get_by_text("تم حذف الحساب.",exact=True)).to_be_visible()
    assert m.request.get(base+"/ar/work/"+work_id).status==404
    assert m.request.get(base+"/ar/u/deleteme").status==404
    assert m.request.get(photo_url).status==404
    if os.getenv("ARAB_TEST_ACCOUNT_MEDIA_OUT"):
        file=Path(os.environ["ARAB_TEST_ACCOUNT_MEDIA_OUT"])
        for _ in range(50):
            if file.exists() and file.read_text()==photo_url.rsplit("/",1)[1]: break
            time.sleep(.1)
        else: raise AssertionError("The actual Storage delete did not run")
    assert m.request.get(base+"/ar/settings",max_redirects=0).status==307
    assert remove(mod,"deleteme",plan["proof"],"@deleteme").status==403
    audit=owner.request.get(base+"/api/admin/moderation?view=audit&q=deleteme")
    assert audit.ok,audit.text()
    assert any(x["action"]=="account:delete" and x["actor"]=="moddeletes" for x in audit.json()["audit"])
    second=preparation(owner,"moddeletes")
    assert second.ok,second.text()
    assert remove(owner,"moddeletes",second.json()["proof"],"@moddeletes").ok
    assert mod.request.get(base+"/api/admin/users?q=ownertest").status==403
    assert owner.request.get(base+"/api/admin/users?q=ownertest").ok
    browser.close()
print("PASS account deletion confirmation, owner protection, moderator and owner operations, cascade, media unlisting and audit")
