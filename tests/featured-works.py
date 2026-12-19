"""Fixture-only Featured Works end-to-end test; requires Python Playwright."""
import json
import os
import time
from urllib.parse import urlencode, urlsplit, parse_qs
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError
from playwright.sync_api import expect,sync_playwright

BASE=os.environ.get("ARAB_TEST_BASE","http://localhost:3315")
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def call(path,body=None,cookie="",method=None,status=200):
    r=Request(BASE+path,json.dumps(body).encode() if body is not None else None,
      {"Origin":BASE,"Content-Type":"application/json","Cookie":cookie},method=method)
    try: out=build_opener(NoRedirect).open(r,timeout=10)
    except HTTPError as e: out=e
    with out:
        data=out.read()
        assert out.status==status,(path,out.status,data[:250])
        return json.loads(data) if data[:1] in (b"{",b"[") else {},out.headers.get_all("Set-Cookie",[]),out.headers

def cookie(cookies,name="session"):
    return next(c.split(";")[0] for c in cookies if c.startswith("__Host-arab-"+name+"="))

res,tmp,_=call("/api/auth/start/google",{"lang":"en"})
q={k:v[0] for k,v in parse_qs(urlsplit(res["url"]).query).items()}
_,auth,_=call("/api/auth/callback/google?"+urlencode({"code":q["code_challenge"]+"."+q["nonce"],"state":q["state"]}),cookie=cookie(tmp,"oauth"),status=303)
owner=cookie(auth)
_,tmp,_=call("/api/auth/register",{"email":"featured-test@example.invalid","username":"featuretest","password":"Synthetic-Featured-Password!"})
member=cookie(tmp)
call("/api/admin/featured",cookie=member,status=403)
call("/api/admin/featured",cookie="",status=403)
assert call("/api/featured")[0]["works"]==[]
def featured(item,rank,expires=None,status=200):
    return call("/api/admin/featured",{"id":item,"rank":rank,"expiresAt":expires or int(time.time()*1000)+60000},owner,"PATCH",status)
assert call("/api/admin/featured?q=dunes",cookie=owner)[0]["works"][0]["id"]=="dunes"
featured("dunes",1)
featured("orbit",1,status=409)
featured("orbit",2)
assert [w["id"] for w in call("/api/featured")[0]["works"]]==["dunes","orbit"]
assert "no-store" in call("/api/featured")[2]["Cache-Control"]
from pathlib import Path
if Path(os.environ.get("CHROMIUM_PATH","/tmp/chromium")).is_file():
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/tmp/chromium"),args=["--no-sandbox"])
        ctx=browser.new_context(extra_http_headers={"Cookie":member},viewport={"width":390,"height":840})
        page=ctx.new_page()
        assert page.goto(BASE+"/en/explore").ok
        section=page.locator(".ac-featured")
        expect(section.get_by_role("heading",name="Featured works")).to_be_visible()
        urls=section.locator("a").evaluate_all("a=>a.map(l=>l.getAttribute('href'))")
        assert urls==["/en/work/dunes","/en/work/orbit"],urls
        browser.close()
else:
    assert call("/en/explore",cookie=member)[0]=={}
    print("Explore server route passed; set CHROMIUM_PATH for rendering assertions")
call("/api/admin/moderation",{"type":"work","id":"dunes","action":"hide"},owner,"PATCH")
assert [w["id"] for w in call("/api/featured")[0]["works"]]==["orbit"]
assert any(not w["eligible"] and w["id"]=="dunes" and not w["title"] for w in call("/api/admin/featured",cookie=owner)[0]["works"])
call("/api/admin/moderation",{"type":"work","id":"dunes","action":"restore"},owner,"PATCH")
assert [w["id"] for w in call("/api/featured")[0]["works"]]==["dunes","orbit"]
call("/api/admin/featured",{"id":"orbit","remove":True},owner,"PATCH")
featured("dunes",4,int(time.time()*1000)+600)
time.sleep(.8)
assert call("/api/featured")[0]["works"]==[]
featured("orbit",4)
assert [w["id"] for w in call("/api/featured")[0]["works"]]==["orbit"]
print("PASS Featured Works API, staff authorization, rank conflicts, Explore links, moderation visibility, expiry and rank reuse")
