"""
Rate, self-test, build profile, invite, tester submits, score: desktop and 390px.
Needs the fake app on :8000, the built frontend on :4173 and a throwaway Neo4j.
"""
import json
import uuid

import httpx
from neo4j import GraphDatabase
from playwright.sync_api import expect, sync_playwright

API, WEB = "http://localhost:8000", "http://localhost:4173"
driver = GraphDatabase.driver("bolt://localhost:7687", auth=("neo4j", "testpassword"))


def user():
    email = f"{uuid.uuid4().hex}@example.com"
    body = httpx.post(f"{API}/auth/register", json={"email": email, "password": "synthetic-pass-1",
                                                    "display_name": "Synthetic"}).json()
    with driver.session() as s:
        s.run("""MATCH (u:User {email: $email}) SET u.plan = 'personal', u.subscription_status = 'active'
                 CREATE (:IdentityStatement {id: randomUUID(), user_id: u.id, type: 'decision',
                   text: 'You talk things through.', status: 'confirmed', corrected: true, created_at: datetime()})
                 WITH u UNWIND range(1, 20) AS i
                 CREATE (u)<-[:BELONGS_TO]-(:Entry {id: randomUUID(), user_id: u.id, authorship: 'self',
                   input_mode: 'typed', created_at: datetime(), word_count: 12,
                   content: 'I will be honest with you, this was day ' + toString(i) + ' of the garden.'})""",
              email=email)
    return body


def flow(browser, size):
    body = user()
    page = browser.new_page(viewport=size)
    page.set_default_timeout(20000)
    page.add_init_script(f"""
        sessionStorage.setItem('tb_access', {json.dumps(body['access_token'])});
        localStorage.setItem('tb_refresh', {json.dumps(body['refresh_token'])});
        localStorage.setItem('tb_user', {json.dumps(json.dumps(body['user']))});
        localStorage.setItem('tb_onboarded', '1');""")
    click = lambda name: page.get_by_role("button", name=name, exact=True).click()
    tab = lambda name: page.get_by_role("tab", name=name).click()

    def step(name):
        print(f"{size['width']}px: {name}", flush=True)

    step("rate")
    page.goto(WEB)
    page.get_by_role("textbox", name="Your question").fill("A friend asks for advice. What do you say?")
    click("Draft my answer")
    click("Close")
    click("Save rating")
    expect(page.get_by_text("Rating saved.")).to_be_visible()

    step("self-test")
    page.goto(f"{WEB}/voicetest")
    page.get_by_role("textbox", name="Question", exact=True).fill("Someone asks about your week. What do you say?")
    page.get_by_role("textbox", name="Your real answer").fill("Busy, but the garden kept me sane.")
    click("Save answer and show draft")
    click("Substance 4 of 5")
    click("Voice 4 of 5")
    click("Save scores")
    expect(page.get_by_role("button", name="Save scores")).to_have_count(0)

    step("style")
    tab("Style")
    click("Build profile")
    click("That’s right")
    expect(page.get_by_role("button", name="That’s right")).to_have_count(0)

    step("invite")
    tab("Testers")
    page.get_by_label("A tester may read both answers").click()
    click("Create link for 1 question")
    link = page.get_by_role("textbox", name="Invite link").input_value()

    step("tester")
    guest = browser.new_context(viewport=size).new_page()
    guest.set_default_timeout(20000)
    guest.goto(link)
    guest.get_by_role("button", name="I understand, start").click()
    assert "#" not in guest.url
    guest.get_by_role("radio").first.check()
    guest.get_by_role("button", name="Send my choices").click()
    expect(guest.get_by_text("Sent. Thank you.")).to_be_visible()
    assert guest.evaluate("document.documentElement.scrollWidth <= window.innerWidth")

    step("score")
    tab("Score")
    expect(page.get_by_text("Not enough data")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    if size["width"] < 768:
        short = page.get_by_role("tabpanel").get_by_role("button").evaluate_all(
            "els => els.filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.textContent)")
        assert not short, f"touch targets under 44px: {short}"
    step("passed")


with sync_playwright() as p:
    chromium = p.chromium.launch()
    for viewport in ({"width": 1280, "height": 800}, {"width": 390, "height": 844}):
        flow(chromium, viewport)
    chromium.close()
