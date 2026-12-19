"""Run against the Next test fixture server, with Playwright/Chromium installed."""
import json
import os
import re
from urllib.parse import parse_qs, urlencode, urlparse
from playwright.sync_api import expect, sync_playwright

base = os.environ.get("ARAB_TEST_BASE", "http://localhost:3344")
assert urlparse(base).hostname in ("localhost", "127.0.0.1")
headers = {"Origin": base, "Content-Type": "application/json"}
response = [
    {"phase": "answer", "text": "Only a local test answer."},
    {"phase": "done"},
]

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get("ARAB_TEST_CHROMIUM"),
        args=["--no-sandbox"],
    )
    for lang in ("ar", "en"):
        context = browser.new_context(
            viewport={"width": 320 if lang=="ar" else 1180, "height": 780},
            is_mobile=lang=="ar", has_touch=lang=="ar",
            color_scheme="dark" if lang=="ar" else "light",
        )
        login = context.request.post(base + "/api/auth/start/github", headers=headers, data={"lang": lang})
        assert login.ok, login.text()
        q = parse_qs(urlparse(login.json()["url"]).query)
        callback = context.request.get(
            base + "/api/auth/callback/github?" + urlencode({"code": q["code_challenge"][0] + ".", "state": q["state"][0]}),
            max_redirects=0,
        )
        assert callback.status == 303, callback.text()
        page = context.new_page()
        sent = []

        def mock_model(route):
            sent.append(route.request.post_data_json)
            route.fulfill(status=200, content_type="application/x-ndjson", body="\n".join(map(json.dumps, response)) + "\n")

        page.route("**/api/chat", mock_model)
        ordinary = base + "/" + lang + "/ai"
        article = ordinary + "?article=activate-account&agent=minimax&fixture=keep"
        page.goto(ordinary)
        field = page.locator("textarea")
        send_button=page.get_by_role("button",name=("إرسال" if lang=="ar" else "Send"),exact=True)
        field.fill("Older unrelated chat " + lang)
        expect(send_button).to_be_enabled()
        send_button.click()
        expect(page.get_by_text("Only a local test answer.", exact=True)).to_be_visible()
        assert len(sent) == 1
        normal_model = sent[0]["model"]
        assert normal_model != "minimax"
        guide = base + "/" + lang + "/help/articles/activate-account"
        assert page.goto(guide).ok
        page.locator(".hc-share-menu summary").click()
        menu = page.locator(".hc-share-pop")
        expect(menu.locator(".hc-model-icon")).to_have_count(6)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        article_url = "https://arabcode.bmg-inc.web.id/" + lang + "/help/articles/activate-account"
        prompts = []
        for name, host, path in [("ChatGPT","chatgpt.com","/"),("Claude","claude.ai","/new")]:
            link = menu.get_by_role("link", name=name, exact=True)
            expect(link.locator("svg")).to_be_visible()
            href = urlparse(link.get_attribute("href"))
            assert (href.scheme, href.netloc, href.path) == ("https", host, path)
            prompts.append(parse_qs(href.query)["q"][0])
        assert prompts[0] == prompts[1] and prompts[0].endswith(article_url)
        assert len(prompts[0]) < 250 and "##" not in prompts[0]
        full = context.request.get(guide.replace("/articles/", "/markdown/")).text()
        assert full.startswith("# ") and "\n\n## " in full and len(full) > len(prompts[0])
        expect(menu.get_by_role("button", name="Copy link" if lang=="en" else "نسخ الرابط")).to_be_visible()
        menu.get_by_role("link", name="MiniMax M3.1 Flash").click()
        expect(field).to_have_value(re.compile(r"activate-account"))
        assert field.input_value().endswith(article_url) and len(field.input_value()) < len(prompts[0])
        assert "##" not in field.input_value()
        expect(page.locator(".talk-picker").filter(has_text="MiniMax M3.1 Flash").first).to_be_visible()
        assert len(sent) == 1
        page.goto(ordinary)
        expect(page.locator("article").get_by_text("Older unrelated chat " + lang, exact=True)).to_be_visible()
        assert normal_model == "qwen"
        expect(page.locator(".talk-picker").filter(has_text="Qwen4 35B A3B").first).to_be_visible()
        expect(field).to_have_value("")
        assert len(sent) == 1
        page.goto(article)
        expect(field).to_have_value(re.compile(r"activate-account"))
        field.fill(field.input_value() + "\n\nExplicit test question " + lang)
        expect(send_button).to_be_enabled()
        send_button.click()
        expect(page.get_by_text("Only a local test answer.", exact=True)).to_be_visible()
        page.wait_for_url(ordinary + "?fixture=keep")
        assert len(sent) == 2 and sent[1]["model"] == "minimax"
        assert len(sent[1]["messages"]) == 1
        assert "Older unrelated chat" not in sent[1]["messages"][0]["content"]
        page.reload()
        expect(page.get_by_text("Only a local test answer.", exact=True)).to_be_visible()
        expect(page.locator("article")).to_have_count(1)
        expect(field).to_have_value("")
        assert "Explicit test question " + lang in page.locator("article").inner_text()
        assert len(sent) == 2
        context.close()
    print("PASS Arabic and English: model icons, short external and internal drafts, full Markdown, no auto-send, previous chat preserved, and explicit Send persisted.")
