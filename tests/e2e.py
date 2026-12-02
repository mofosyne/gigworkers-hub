"""End-to-end checks at phone size (390x844) in headless Chromium.

Run:  python3 tests/e2e.py
Needs: pip install playwright && playwright install chromium
       (or set CHROME_PATH to an installed Chrome/Chromium).

Serves the repo on a local port, runs each scenario in a fresh browser
context, and fails on any assertion, console error or page error.
Calls are never dialled: tel: links are intercepted and recorded.
"""

import asyncio
import functools
import http.server
import json
import os
import socketserver
import sys
import threading

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get("E2E_PORT", "8799"))
BASE = f"http://localhost:{PORT}/"

# Record tel: taps that would really dial (not ones the app stopped).
TEL_SPY = """
window.addEventListener('click', e => {
  const a = e.target.closest('a[href^="tel:"]');
  if (!a) return;
  const real = !e.defaultPrevented;
  e.preventDefault();
  if (real) window.__tel = (window.__tel || []).concat(a.getAttribute('href'));
});
window.open = (u) => { window.__opened = u; return null; };
"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


class Ctx:
    def __init__(self, page):
        self.pg = page
        self.errors = []
        page.on("console", lambda m: self.errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: self.errors.append(f"PAGEERROR {e}"))

    async def go(self, hash_=""):
        await self.pg.goto(BASE + hash_)

    async def logs(self):
        return json.loads(await self.pg.evaluate("localStorage.getItem('logs') || '[]'"))

    async def dialled(self):
        return await self.pg.evaluate("window.__tel || []")

    async def answer(self, text):
        await self.pg.click(f"button.answer:text-is('{text}')")


# ---------------- scenarios ----------------

async def home_loads(c):
    await c.go()
    await c.pg.wait_for_selector(".tile")
    for sel in [".urgent", "a[href='#/after']", "a[href='#/details']"]:
        assert await c.pg.locator(f"main {sel}").count() == 1, f"home missing {sel}"
    assert await c.pg.locator("main .logcard").count() == 0, "logbook should be in the menu, not home"
    assert await c.pg.locator("main .aftercard.hot").count() == 0, "After an incident highlighted with no incident"
    # After an incident sits under "What do you need help with?"
    assert await c.pg.evaluate("""() => { const lead = [...document.querySelectorAll('main .lead')].find(p => p.textContent.includes('What do you need help'));
      return !!lead && !!(lead.compareDocumentPosition(document.querySelector("main a[href='#/after']")) & Node.DOCUMENT_POSITION_FOLLOWING); }"""), "After an incident not under the help heading"
    assert await c.logs() == [], "home created a log"


async def crash_urgent_then_after(c):
    await c.go("#/urgent/hurt")
    await c.pg.wait_for_selector("h1.q")
    await c.answer("Yes")
    await c.pg.click(".call-big")
    await c.pg.click(".sheet >> text=Cancel")
    assert await c.dialled() == [], "Cancel dialled"
    await c.pg.click(".call-big")
    await c.pg.click(".sheet >> text=Yes, call 000")
    await c.pg.wait_for_selector("p.called")
    assert await c.dialled() == ["tel:000"], "000 not dialled after Yes"
    await c.pg.click("text=Next ›")
    await c.answer("Yes")
    await c.pg.click(".chip >> text=Vehicle rego")
    await c.pg.fill(".capture textarea", "Vehicle rego: 1ABC234")
    await c.pg.click(".capture >> text=Save")
    await c.pg.click("text=Next ›")
    await c.answer("No")
    await c.pg.click("text=Next ›")
    await c.pg.click("a.btn:text-is('What to do next')")
    await c.pg.wait_for_selector(".tree")
    await c.pg.locator(".tick").first.click()
    await c.pg.wait_for_timeout(100)
    assert (await c.pg.inner_text(".progress")).startswith("1 of"), "tick didn't count"
    texts = [e["text"] for e in (await c.logs())[0]["entries"]]
    for want in ["Called 000", "Vehicle rego: 1ABC234", "Did police come to the scene? No"]:
        assert any(want in t for t in texts), f"log missing {want!r}"
    # resume banner elsewhere, then close leaves the flow without a new log
    await c.go("#/tax")
    await c.pg.wait_for_selector(".resume")
    await c.pg.click(".resume")
    await c.pg.wait_for_selector(".runbar")
    await c.pg.click(".runbar >> text=Close")
    await c.pg.click(".runbar >> text=Tap to close log")
    await c.pg.wait_for_selector(".tile")
    logs = await c.logs()
    assert len(logs) == 1 and logs[0]["closed"], "close made a new log or didn't close"


async def dry_run_never_dials(c):
    await c.go()
    await c.go("#/dryrun")
    await c.pg.wait_for_selector(".urgent.glow")
    assert await c.logs() == [], "dry run created a log before starting"
    await c.pg.click(".urgent")
    await c.pg.click("text=I'm hurt or in a crash")
    await c.answer("Yes")
    await c.pg.click(".call-big")
    await c.pg.click(".sheet >> text=Yes, call 000")
    await c.pg.wait_for_selector(".toast")
    assert "Dry run" in await c.pg.inner_text(".toast")
    assert await c.dialled() == [], "dry run dialled"
    await c.pg.click(".runbar >> text=End dry run")
    await c.pg.wait_for_selector(".tile")
    assert c.pg.url.endswith("/#/") or c.pg.url.endswith(f":{PORT}/"), f"end dry run didn't go home: {c.pg.url}"
    assert await c.logs() == [], "ending dry run left a log"
    # ending from inside the log also goes home
    await c.go("#/dryrun")
    await c.pg.click(".urgent")
    await c.pg.click("text=I'm hurt or in a crash")
    await c.pg.click(".runbar >> text=Open log")
    await c.pg.click("text=End dry run and delete")
    await c.pg.wait_for_selector(".tile")
    assert await c.logs() == [], "ending from the log left a log"
    # cancelling a dry run that hasn't started (from the urgent menu) goes home
    await c.go("#/dryrun")
    await c.pg.click(".urgent")
    await c.pg.click(".drynote >> text=Cancel")
    await c.pg.wait_for_selector(".tile")
    assert await c.pg.locator(".urgent.glow").count() == 0, "glow still on after cancel"


async def false_alarm_cancels_urgent(c):
    await c.go("#/urgent/hurt")
    await c.answer("No")
    assert len(await c.logs()) == 1
    await c.pg.click(".runbar >> text=False alarm")
    await c.pg.click(".runbar >> text=Tap to delete this log")
    await c.pg.wait_for_selector(".tile")
    assert await c.logs() == [], "false alarm kept the log"
    assert await c.pg.locator(".resume").count() == 0, "banner still showing"


async def guide_and_browsing_create_no_log(c):
    paths = {("hurt", ("No", "Yes")): "Uber Eats accident insurance",
             ("deactivated", ("Yes", "Yes")): "Apply to the Fair Work Commission (21 days)",
             ("order", ("Yes",)): "Dispute it within 14 days",
             ("theft", ("Not sure",)): "Tell your insurer"}
    for (flow, answers), want in paths.items():
        await c.go(f"#/after/{flow}")
        await c.pg.click(".guide")
        for a in answers:
            await c.pg.wait_for_selector("h1.q")
            await c.answer(a)
        await c.pg.wait_for_selector("text=Mark as done")
        got = await c.pg.inner_text("h1")
        assert got == want, f"{flow} {answers}: got {got!r}"
    assert await c.logs() == [], "browsing/guide created a log"


async def theft_report(c):
    await c.go("#/details")
    await c.pg.fill(".field:has-text('Make') input", "Fiido")
    await c.pg.fill(".field:has-text('Serial number') input", "FD11-1")
    # home nudges for a copy off the phone until one is made
    await c.go()
    await c.pg.wait_for_selector("main a[href='#/details']")
    assert "Print or send yourself a copy" in await c.pg.inner_text("main a[href='#/details']")
    await c.go("#/details")
    await c.pg.wait_for_selector(".offphone")
    await c.pg.evaluate("window.print = () => { window.__printed = true; }")
    await c.pg.click(".offphone >> text=Print or save as PDF")
    assert await c.pg.evaluate("window.__printed === true"), "print not triggered"
    card = await c.pg.inner_text(".printcard")
    assert "FD11-1" in card and "131 444" in card, "print card missing details"
    # printing alone isn't proof of a copy: still nudging until the rider confirms
    await c.go()
    await c.pg.wait_for_selector("main a[href='#/details']")
    assert "Print or send yourself a copy" in await c.pg.inner_text("main a[href='#/details']"), "marked copied before confirming"
    await c.go("#/details")
    await c.pg.click(".gotcopy >> button:text-is('Yes, printed')")
    await c.pg.wait_for_selector(".offphone >> text=Logged.")
    prep = await c.pg.evaluate("JSON.parse(localStorage.getItem('logs')).filter(l => l.flow === 'prep')")
    assert len(prep) == 1 and any("off this phone (printed)" in e["text"] and "FD11-1" in e["text"] for e in prep[0]["entries"]), prep
    assert await c.pg.evaluate("sessionStorage.getItem('activeLog')") != prep[0]["id"], "prep log became active"
    await c.go(f"#/log/{prep[0]['id']}")
    await c.pg.wait_for_selector("main >> text=Getting ready")
    await c.go("#/log")
    await c.pg.wait_for_selector("main >> text=Getting ready")
    await c.go()
    await c.pg.wait_for_selector("main a[href='#/details']")
    assert "Print or send" not in await c.pg.inner_text("main a[href='#/details']"), "still nudging after printing"
    await c.go("#/urgent/theft")
    await c.answer("No")
    await c.pg.wait_for_selector(".bikebox pre")
    box = await c.pg.inner_text(".bikebox pre")
    assert "Fiido" in box and "FD11-1" in box, "bike details not on report"
    await c.pg.click(".call-big")
    assert await c.dialled() == ["tel:131444"]


async def order_deadline_waits_for_date(c):
    await c.go("#/urgent/order")
    await c.answer("No")
    lid = (await c.logs())[0]["id"]
    await c.go(f"#/log/{lid}")
    await c.pg.wait_for_selector("input[type=date]")
    assert await c.pg.locator(".deadline").count() == 0, "14-day countdown started without a date"
    await c.pg.fill("input[type=date]", "2026-11-30")
    await c.pg.dispatch_event("input[type=date]", "change")
    await c.pg.wait_for_selector(".deadline")


async def send_prepared_then_sent(c):
    await c.go("#/after/deactivated")
    await c.pg.click(".guide")
    await c.answer("Yes")
    await c.answer("Not sure")
    await c.pg.click("text=Ask the Hub or union for help with this")
    await c.pg.wait_for_selector(".preview")
    pv = await c.pg.inner_text(".preview")
    assert "My situation:" in pv and "To: TWU" in pv, "message missing situation or org"
    assert await c.logs() == [], "opening Send created a log"
    await c.pg.click("button.btn")
    await c.pg.wait_for_selector(".sentcard:not([hidden])")
    texts = [e["text"] for e in (await c.logs())[0]["entries"]]
    assert any(t.startswith("Prepared a message for TWU") for t in texts), "Prepared not logged"
    assert not any(t.startswith("Sent the message") for t in texts), "Sent logged before confirming"
    await c.pg.click(".sentcard >> text=Yes, I sent it")
    texts = [e["text"] for e in (await c.logs())[0]["entries"]]
    assert "Sent the message to TWU Victoria/Tasmania" in texts and "Contacted the union" in texts


async def topic_send_suggests_and_logs_general(c):
    await c.go("#/send/item/hurt/hurt-tac")
    await c.pg.wait_for_selector(".who")
    first = (await c.pg.locator(".radio strong").all_inner_texts())[0]
    assert first.startswith("Transport Accident Commission"), f"TAC not suggested first: {first}"
    await c.go("#/send/topic/tax")
    await c.pg.wait_for_selector(".preview")
    await c.pg.click("button.btn")
    await c.pg.wait_for_selector(".sentcard:not([hidden])")
    logs = await c.logs()
    assert logs and logs[0]["flow"] == "general", "topic send didn't log to Messages sent"


async def works_offline_after_first_visit(c):
    await c.go()
    await c.pg.wait_for_selector(".tile")
    await c.pg.evaluate("navigator.serviceWorker.ready.then(() => true)")
    await c.pg.reload()
    await c.pg.wait_for_selector(".tile")
    await c.pg.context.set_offline(True)
    await c.pg.goto(BASE + "#/urgent/hurt")
    await c.pg.reload()
    await c.pg.wait_for_selector("h1.q")
    await c.pg.context.set_offline(False)


async def have_ready_and_tac_deadline(c):
    await c.go("#/after/hurt/hurt-tac")
    await c.pg.wait_for_selector(".ready li")
    items = await c.pg.locator(".ready li").all_inner_texts()
    assert any("Police report number" in x for x in items), "TAC have-ready missing police report"
    # a crash log shows the TAC countdown in the log, but not on home until the last 60 days
    await c.go("#/urgent/hurt")
    lid = (await c.logs())[0]["id"]
    await c.go(f"#/log/{lid}")
    await c.pg.wait_for_selector(".deadline")
    assert "TAC" in await c.pg.inner_text(".deadline")
    await c.pg.click(".runbar >> text=False alarm") if await c.pg.locator(".runbar").count() else None
    await c.go()
    await c.pg.wait_for_selector(".tile")
    assert await c.pg.locator("a.deadline").count() == 0, "365-day TAC countdown shown on home too early"


async def review_page_lists_every_node(c):
    await c.go()
    await c.pg.click("#menu-btn")
    await c.pg.click(".menu-list >> text=For reviewers: flows and data")
    assert await c.pg.evaluate("document.getElementById('menu-list').hidden"), "menu stayed open"
    await c.pg.wait_for_selector(".rflow .smap-box")
    text = await c.pg.inner_text("main")
    for nid in ["q-danger", "hurt-000", "scene-police", "nq-deact", "deact-fwc", "order-dispute", "theft-report"]:
        assert nid in text, f"review page missing node {nid}"
    assert await c.pg.locator(".rnode.missing").count() == 0, "review page found a broken link"
    assert await c.pg.locator("a.loc:has-text('urgent.rec:')").count() > 0, "no line numbers shown"
    # story map: a box per node, arrows drawn, tapping shows details
    assert await c.pg.locator(".smap-box").count() >= 20, "story map boxes missing"
    assert await c.pg.locator(".smap-box.k-missing").count() == 0, "story map has a missing node"
    assert await c.pg.locator(".smap-edge").count() >= 15, "story map arrows missing"
    await c.pg.locator(".smap-box[data-id='hurt-000']").first.click()
    panel = await c.pg.locator(".smap-panel").first.inner_text()
    assert "hurt-000" in panel and "000" in panel and "urgent.rec:" in panel, panel
    # every section is a map now: tick lists and the home "Not sure?" guide too
    assert await c.pg.locator(".smap-box.k-item").count() >= 10, "tick list map missing"
    assert await c.pg.locator(".smap-box[data-id='go-hub']").count() == 1, "triage map missing"
    assert await c.pg.locator(".rnode").count() == 0, "old list view still there"
    assert await c.logs() == [], "review page created a log"


async def menu_opens_everywhere(c):
    # ⋯ menu taps open and closed on every main screen, also on a narrow phone
    for w in (390, 320):
        await c.pg.set_viewport_size({"width": w, "height": 740})
        for h in ("", "#/details", "#/urgent/theft", "#/log", "#/send", "#/review"):
            await c.go(h)
            await c.pg.wait_for_selector("#menu-btn")
            box = await c.pg.locator("#menu-btn").bounding_box()
            assert box["x"] + box["width"] <= w + 1, f"menu button off screen at {w}px on {h or '#/'}"
            await c.pg.tap("#menu-btn")
            assert await c.pg.is_visible(".menu-list >> text=Logbook"), f"menu didn't open on {h or '#/'} at {w}px"
            await c.pg.tap("#menu-btn")
            assert not await c.pg.is_visible(".menu-list"), f"menu didn't close on {h or '#/'}"
    await c.pg.tap("#menu-btn")
    await c.pg.tap(".menu-list >> text=My details")
    await c.pg.wait_for_selector(".offphone")
    assert not await c.pg.is_visible(".menu-list"), "menu stayed open after link"
    await c.pg.set_viewport_size({"width": 390, "height": 844})


async def not_sure_guide(c):
    # home "Not sure?" walks yes/no/not sure to a screen; danger goes to Urgent; nothing logged
    await c.go()
    await c.pg.click("a.unsure")
    await c.pg.wait_for_selector("h1:text-is('Is someone hurt, or in danger right now?')")
    await c.pg.click("a.answer:text-is('Not sure')")
    await c.pg.wait_for_selector("a.btn:text-is('Go to Urgent help')")
    await c.go("#/unsure")
    for a in ("No", "Not sure", "No", "Yes"):  # hurt? just happened? earlier? pay?
        await c.pg.click(f"a.answer:text-is('{a}')")
    await c.pg.click("a.btn:text-is('Go to Pay & rights')")
    await c.pg.wait_for_selector("h1:text-is('Pay & rights')")
    await c.go("#/unsure")
    for _ in range(9):
        await c.pg.click("a.answer:text-is('No')")
    await c.pg.click("a.btn:text-is('Ask the Hub')")
    await c.pg.wait_for_url("**#/send")
    assert await c.logs() == [], "Not sure guide created a log"


async def faq_on_topic_and_list(c):
    # tax page shows common questions with a source; the menu lists them all
    await c.go("#/tax")
    await c.pg.click(".faq summary:text-is('Do I need an ABN?')")
    txt = await c.pg.inner_text("#faq-abn")
    assert "contractor" in txt and "ATO" in txt and "Checked" in txt, txt
    await c.pg.tap("#menu-btn")
    await c.pg.tap(".menu-list >> text=Common questions")
    await c.pg.wait_for_selector("h1:text-is('Common questions')")
    assert await c.pg.locator(".faq details").count() >= 6
    await c.pg.click("#faq-gst summary")
    assert "$75,000" in await c.pg.inner_text("#faq-gst")


async def after_card_highlight_window(c):
    # highlighted for 30 days after a real incident (or while a time limit runs), not for dry runs
    async def seed(days_ago, flow="theft", practice=False, frm=None):
        await c.go()
        await c.pg.evaluate("""([d, flow, practice, frm]) => { const t = new Date(Date.now() - d * 864e5).toISOString();
          localStorage.setItem('logs', JSON.stringify([{ id: '1', flow, started: t, from: frm, practice, entries: [{ t, text: 'Log started' }] }])); }""",
          [days_ago, flow, practice, frm])
        await c.go()
        await c.pg.wait_for_selector("main a.aftercard")
    await seed(4)
    card = c.pg.locator("main a.aftercard.hot")
    assert await card.count() == 1 and "day 5" in await card.inner_text(), await c.pg.inner_text("main a.aftercard")
    assert await card.get_attribute("href") == "#/after/theft"
    await seed(4, practice=True)
    assert await c.pg.locator("main a.aftercard.hot").count() == 0, "dry run highlighted"
    await seed(40)
    assert await c.pg.locator("main a.aftercard.hot").count() == 0, "still highlighted after 30 days"
    import datetime
    frm = (datetime.date.today() - datetime.timedelta(days=40)).isoformat()
    await seed(40, flow="hurt", frm=frm)  # TAC: 365 days, still running
    assert await c.pg.locator("main a.aftercard.hot").count() == 1, "not highlighted while time limit runs"
    await c.pg.evaluate("localStorage.removeItem('logs')")


async def urgent_menu_000_and_no_start_screen(c):
    # big Call 000 on the Urgent menu, gated; never dials in a dry run; flows open on the first question
    await c.go("#/urgent")
    btn = c.pg.locator("main .call-big:text-is('Call 000')")
    assert (await btn.bounding_box())["height"] >= 44
    await btn.click()
    await c.pg.click(".sheet >> text=Cancel")
    assert await c.dialled() == [] and await c.logs() == [], "Cancel dialled or logged"
    await btn.click()
    await c.pg.click(".sheet >> text=Yes, call 000")
    assert await c.dialled() == ["tel:000"], await c.dialled()
    await c.go("#/dryrun")
    await c.pg.click(".urgent")
    await c.pg.click("main .call-big:text-is('Call 000')")
    await c.pg.wait_for_selector(".toast")
    assert await c.dialled() == ["tel:000"], "dry run dialled"
    await c.pg.click("text=I'm hurt or in a crash")
    await c.pg.wait_for_selector("h1.q")
    logs = await c.logs()
    assert len(logs) == 1 and logs[0]["practice"], "picking a flow didn't start the dry run"
    await c.pg.go_back()
    await c.pg.wait_for_selector("h1:text-is('Urgent help')")


async def tap_targets_44px(c):
    # every link and button in the page body is at least 44px tall on the main screens
    for h in ("", "#/urgent", "#/after", "#/after/hurt", "#/details", "#/rights", "#/tax", "#/send", "#/log", "#/about"):
        await c.go(h)
        await c.pg.wait_for_selector("main > *")
        small = await c.pg.evaluate("""() => [...document.querySelectorAll('main a, main button, header a, header button')]
          .filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5 && !e.closest('details:not([open])'))
          .map(e => `${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().height)}`)""")
        assert not small, f"{h or '#/'} small targets: {small}"


async def ux_review_layout(c):
    # My details below the tiles (unless bike is only on this phone), theme in the menu,
    # Logbook has no "New:" buttons, Send collapses other recipients, outside links marked
    await c.go()
    await c.pg.wait_for_selector(".tile")
    assert await c.pg.evaluate("""() => !!(document.querySelector('main .tiles').compareDocumentPosition(
      document.querySelector("main a[href='#/details']")) & Node.DOCUMENT_POSITION_FOLLOWING)"""), "My details should be below the tiles"
    assert await c.pg.locator("header > .bar-in > #theme").count() == 0
    await c.pg.tap("#menu-btn")
    await c.pg.tap(".menu-list #theme")
    assert await c.pg.evaluate("document.documentElement.dataset.theme") in ("dark", "light")
    await c.go("#/log")
    await c.pg.wait_for_selector(".empty")
    assert await c.pg.locator("main button:has-text('New:')").count() == 0
    await c.go("#/send")
    await c.pg.wait_for_selector(".who")
    assert await c.pg.locator(".who .radio:visible").count() == 1, "other recipients should start collapsed"
    await c.pg.click(".who-toggle")
    assert await c.pg.locator(".who .radio:visible").count() >= 5
    await c.go("#/rights")
    assert await c.pg.locator("main a.item.out").count() >= 3, "outside links not marked"


async def review_downloads_every_recfile(c):
    # review page offers every data/*.rec for download, and the files are served
    import glob
    await c.go("#/review")
    await c.pg.wait_for_selector(".rfiles a[download]")
    offered = sorted(await c.pg.eval_on_selector_all(".rfiles a[download]", "as => as.map(a => a.getAttribute('download'))"))
    on_disk = sorted(os.path.basename(p) for p in glob.glob(os.path.join(ROOT, "data", "*.rec")))
    assert offered == on_disk, f"review downloads {offered} != data files {on_disk}"
    async with c.pg.expect_download() as dl:
        await c.pg.click(".rfiles a[download='faq.rec']")
    path = await (await dl.value).path()
    assert "%rec: Faq" in open(path, encoding="utf-8").read()


async def review_zip_and_import_preview(c):
    # Download all gives a zip of every data file; importing an edited file (or a
    # deflated zip) previews it across the app with warnings; Stop preview undoes it
    import glob, io, tempfile, zipfile
    await c.go("#/review")
    await c.pg.wait_for_selector(".rimport")
    async with c.pg.expect_download() as dl:
        await c.pg.click(".rimport button:text-is('Download all (.zip)')")
    zpath = await (await dl.value).path()
    with zipfile.ZipFile(zpath) as z:
        names = sorted(z.namelist())
        assert names == sorted("data/" + os.path.basename(p) for p in glob.glob(os.path.join(ROOT, "data", "*.rec"))), names
        assert z.read("data/faq.rec").decode() == open(os.path.join(ROOT, "data", "faq.rec"), encoding="utf-8").read()
        urgent = z.read("data/urgent.rec").decode()
    faq = open(os.path.join(ROOT, "data", "faq.rec"), encoding="utf-8").read().replace("Do I need an ABN?", "Do I need an ABN (edited)?")
    broken = urgent.replace("Yes: hurt-000", "Yes: no-such-node", 1)
    tmp = tempfile.mkdtemp()
    buf = os.path.join(tmp, "edits.zip")
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("data/faq.rec", faq)
        z.writestr("data/urgent.rec", broken)
        z.writestr("notes.txt", "hello")
    await c.pg.set_input_files(".importpick", buf)
    await c.pg.wait_for_selector(".importbar")
    await c.pg.wait_for_selector(".rreport")
    report = await c.pg.inner_text(".rreport")
    assert "no-such-node" in report and "notes.txt" in report, report
    assert await c.pg.locator(".smap-box.k-missing").count() >= 1, "map should show the broken link"
    await c.go("#/tax")
    await c.pg.wait_for_selector(".importbar")
    assert "Do I need an ABN (edited)?" in await c.pg.inner_text("main")
    await c.pg.click(".importbar button:text-is('Stop preview')")
    await c.pg.wait_for_selector(".faq summary")
    assert await c.pg.locator(".importbar").count() == 0
    assert "(edited)" not in await c.pg.inner_text("main")


async def review_wide_on_desktop(c):
    # desktop: review page uses the width, details panel sits beside the map; other pages stay narrow
    await c.pg.set_viewport_size({"width": 1440, "height": 900})
    await c.go("#/review")
    await c.pg.wait_for_selector(".smap-box")
    assert (await c.pg.locator("main").bounding_box())["width"] > 1200, "review not wide on desktop"
    m = await c.pg.locator(".smap-scroll").first.bounding_box()
    p = await c.pg.locator(".smap-panel").first.bounding_box()
    assert p["x"] > m["x"] + m["width"] - 1, "panel should be beside the map"
    clipped = await c.pg.evaluate("[...document.querySelectorAll('.smap-box > span')].filter(s => s.scrollHeight > s.clientHeight + 1).map(s => s.parentElement.dataset.id)")
    assert not clipped, f"box titles cut off on desktop: {clipped}"
    await c.go()
    await c.pg.wait_for_selector(".tile")
    assert (await c.pg.locator("main").bounding_box())["width"] < 600, "home should stay a narrow column"
    await c.pg.set_viewport_size({"width": 390, "height": 844})


async def editor_drag_link_edit_undo(c):
    # desktop editor: drag a box (position kept), drag a Yes handle onto another box
    # (writes the link into urgent.rec), edit a title (shows in the app), undo,
    # add and delete a box; nothing is published, all in this tab
    await c.pg.set_viewport_size({"width": 1440, "height": 900})
    await c.go("#/review")
    await c.pg.click("a.ed-open")
    await c.pg.wait_for_selector(".ed-box[data-id='q-danger']")
    imported = lambda: c.pg.evaluate("sessionStorage.getItem('import:urgent.rec')")
    await c.pg.select_option(".ed-pick", "deactivated-after")
    await c.pg.wait_for_selector(".ed-box[data-id='nq-deact']")
    boxes = await c.pg.eval_on_selector_all(".ed-box", "bs => bs.map(b => b.getBoundingClientRect()).map(r => [r.left, r.top, r.right, r.bottom])")
    assert not any(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3] for i, a in enumerate(boxes) for b in boxes[i + 1:]), "boxes overlap"
    # happy path on top; a box many others reach gets jump chips and a badge
    assert await c.pg.locator(".ed-box.main[data-id='nq-deact']").count() == 1
    assert await c.pg.locator(".ed-jump:text-is('→ deact-jobwatch')").count() >= 2
    assert "↩ 3" in await c.pg.inner_text(".ed-box[data-id='deact-jobwatch'] .ed-in")
    # hovering a chip lights up its target; hovering the badge lights up the sources
    await c.pg.locator(".ed-jump:text-is('→ deact-jobwatch')").first.hover()
    assert await c.pg.locator(".ed-box.hl[data-id='deact-jobwatch']").count() == 1, "hover didn't highlight target"
    await c.pg.locator(".ed-box[data-id='deact-jobwatch'] .ed-in").hover()
    assert await c.pg.locator(".ed-box.hl").count() >= 2 and await c.pg.locator(".ed-jump.hl").count() >= 1, "badge hover didn't highlight sources"
    await c.pg.mouse.move(5, 5)
    await c.pg.locator(".ed-jump:text-is('→ deact-jobwatch')").first.click()
    await c.pg.wait_for_selector(".ed-panel h2:text-is('Free work-rights help in Victoria (JobWatch)')")
    assert await c.pg.locator(".ed-box.glow[data-id='deact-jobwatch']").count() == 1, "clicked jump target should glow"
    assert "Comes from" in await c.pg.inner_text(".ed-panel")
    await c.pg.select_option(".ed-pick", "hurt-now")
    await c.pg.wait_for_selector(".ed-box[data-id='q-danger']")
    # move
    box = c.pg.locator(".ed-box[data-id='q-danger']")
    b = await box.bounding_box()
    await c.pg.mouse.move(b["x"] + 60, b["y"] + 40); await c.pg.mouse.down()
    await c.pg.mouse.move(b["x"] + 60, b["y"] + 240, steps=8); await c.pg.mouse.up()
    b2 = await box.bounding_box()
    assert abs(b2["y"] - b["y"] - 200) < 3, (b, b2)
    assert await imported() is None, "moving a box shouldn't change the data"
    # link: drag q-danger's Yes handle onto q-vehicle (on screen)
    port = await c.pg.locator(".ed-box[data-id='q-danger'] .ed-port.p-Yes").bounding_box()
    target = await c.pg.locator(".ed-box[data-id='q-vehicle']").bounding_box()
    await c.pg.mouse.move(port["x"] + 10, port["y"] + 10); await c.pg.mouse.down()
    await c.pg.mouse.move(target["x"] + 20, target["y"] + 40, steps=8); await c.pg.mouse.up()
    text = await imported()
    rec = text[text.index("Id: q-danger"):].split("\n\n")[0]
    assert "Yes: q-vehicle" in rec, rec
    await c.pg.wait_for_selector(".importbar")
    # undo puts it back
    await c.pg.click(".ed-bar button:text-is('Undo')")
    text = await imported()
    assert "Yes: hurt-000" in text[text.index("Id: q-danger"):].split("\n\n")[0]
    # edit a title in the panel, see it in the app
    await c.pg.locator(".ed-box[data-id='q-vehicle']").click()
    title = c.pg.locator(".ed-panel label.field:has(> span:text-is('Title *')) input")
    await title.fill("Was another vehicle involved (edited)?")
    await title.press("Tab")
    await c.pg.wait_for_selector(".ed-box[data-id='q-vehicle'] >> text=(edited)")
    # add a box, then delete it
    await c.pg.select_option(".ed-add", "action")
    await c.pg.wait_for_selector(".ed-box[data-id='hurt-new-1']")
    assert "Source or Checked" in await c.pg.inner_text(".ed-panel"), await c.pg.inner_text(".ed-panel")
    await c.pg.click(".ed-panel button:text-is('Delete this box')")
    await c.pg.click(".ed-panel button:text-is('Tap again to delete')")
    await c.pg.wait_for_selector(".ed-box[data-id='hurt-new-1']", state="detached")
    assert "hurt-new-1" not in await imported()
    # the app shows the edited title
    await c.go("#/urgent/hurt/q-vehicle")
    await c.pg.wait_for_selector("h1.q")
    assert "(edited)" in await c.pg.inner_text("h1.q")
    for l in await c.logs():
        pass
    await c.pg.evaluate("Object.keys(sessionStorage).filter(k => k.startsWith('import:') || k === 'importReport').forEach(k => sessionStorage.removeItem(k)); localStorage.removeItem('logs')")
    await c.pg.set_viewport_size({"width": 390, "height": 844})


async def urgent_triage_bands_and_deactivated(c):
    # Urgent help is a red / yellow / green triage with words; deactivated is in
    # yellow, starts a log with the 21-day countdown, and hands over to the after list
    await c.go("#/urgent")
    await c.pg.wait_for_selector(".triage.t-red")
    red = await c.pg.inner_text(".t-red"); yellow = await c.pg.inner_text(".t-yellow"); green = await c.pg.inner_text(".t-green")
    assert "Danger now" in red and "Call 000" in red and "hurt or in a crash" in red, red
    assert "Act soon" in yellow and "deactivated" in yellow and "bike was stolen" in yellow and "order" in yellow, yellow
    assert "Not urgent" in green and "After an incident" in green, green
    await c.pg.click(".t-yellow >> text=My account was deactivated")
    await c.pg.wait_for_selector("h1:text-is('Save everything now, before you lose access')")
    logs = await c.logs()
    assert len(logs) == 1 and logs[0]["flow"] == "deactivated" and logs[0]["from"], logs
    await c.pg.click("button:text-is('Next ›')")
    await c.pg.wait_for_selector("h1:text-is('Your 21 days have started')")
    await c.pg.click("button:text-is('Next ›')")
    await c.pg.click("a.btn:text-is('What to do next')")
    await c.pg.wait_for_selector("h1:text-is(\"I've been deactivated or underpaid\")")
    await c.pg.click(".runbar >> text=False alarm") if await c.pg.locator(".runbar >> text=False alarm").count() else None
    await c.pg.evaluate("localStorage.removeItem('logs')")


async def editor_arrows_never_under_boxes(c):
    # with the tidy layout, no arrow on any editor map runs underneath a box
    await c.pg.set_viewport_size({"width": 1700, "height": 1000})
    await c.go("#/edit")
    await c.pg.wait_for_selector(".ed-pick")
    keys = await c.pg.eval_on_selector_all(".ed-pick option", "os => os.map(o => o.value)")
    for key in keys:
        await c.pg.evaluate("localStorage.clear()")
        await c.pg.select_option(".ed-pick", key)
        await c.pg.wait_for_timeout(100)
        bad = await c.pg.evaluate("""() => { const boxes=[...document.querySelectorAll('.ed-box')].map(b=>b.getBoundingClientRect());
          const svg=document.querySelector('.ed-edges'); const sr=svg.getBoundingClientRect(); const out=[];
          for (const p of svg.querySelectorAll('.smap-edge')) { const L=p.getTotalLength();
            for (let d=20; d<L-20; d+=8) { const pt=p.getPointAtLength(d), x=pt.x+sr.left, y=pt.y+sr.top;
              if (boxes.some(r=>x>r.left+4&&x<r.right-4&&y>r.top+4&&y<r.bottom-4)) { out.push(p.getAttribute('class')); break; } } }
          return out; }""")
        assert not bad, f"{key}: arrows under boxes {bad}"
        crossed = await c.pg.evaluate("""() => { const chips=[...document.querySelectorAll('.ed-jump')].map(b=>b.getBoundingClientRect());
          const svg=document.querySelector('.ed-edges'); const sr=svg.getBoundingClientRect(); const out=[];
          for (const p of svg.querySelectorAll('.smap-edge')) { const L=p.getTotalLength();
            for (let d=4; d<L-4; d+=4) { const pt=p.getPointAtLength(d), x=pt.x+sr.left, y=pt.y+sr.top;
              if (chips.some(r=>x>r.left+1&&x<r.right-1&&y>r.top+1&&y<r.bottom-1)) { out.push(p.dataset.from + ' ' + (p.dataset.k||'')); break; } } }
          return out; }""")
        assert not crossed, f"{key}: arrows run through jump chips {crossed}"
    await c.pg.set_viewport_size({"width": 390, "height": 844})


async def editor_streams(c):
    # a run of single-link steps shows as one framed stream; dragging a step
    # reorders it (Next links and Orders rewritten, the flow starts at the new
    # first step); insert-after and delete-and-join keep the chain linked
    await c.pg.set_viewport_size({"width": 1700, "height": 1000})
    await c.go("#/edit")
    await c.pg.wait_for_selector(".ed-pick")
    await c.pg.select_option(".ed-pick", "deactivated-now")
    await c.pg.wait_for_selector(".ed-stream[data-head='deact-now-save']")
    assert "3 steps" in await c.pg.inner_text(".ed-stream")
    rec = lambda t, i: t[t.index(f"Id: {i}"):].split("\n\n")[0]
    text = lambda: c.pg.evaluate("sessionStorage.getItem('import:urgent.rec')")
    # drag deact-now-date above deact-now-save
    b = await c.pg.locator(".ed-box[data-id='deact-now-date']").bounding_box()
    await c.pg.mouse.move(b["x"] + 100, b["y"] + 50); await c.pg.mouse.down()
    await c.pg.mouse.move(b["x"] + 100, b["y"] - 80, steps=8); await c.pg.mouse.up()
    await c.pg.wait_for_selector(".ed-stream[data-head='deact-now-date']")
    t = await text()
    assert "Next: deact-now-save" in rec(t, "deact-now-date") and "Order: 1" in rec(t, "deact-now-date"), rec(t, "deact-now-date")
    assert "Next: deact-now-end" in rec(t, "deact-now-save"), rec(t, "deact-now-save")
    # the app's urgent flow now starts at the moved step
    await c.go("#/urgent/deactivated")
    await c.pg.wait_for_selector("h1:text-is('Your 21 days have started')")
    await c.pg.evaluate("localStorage.removeItem('logs')")
    await c.go("#/edit")
    await c.pg.wait_for_selector(".ed-stream")
    await c.pg.click(".ed-bar button:text-is('Undo')")
    await c.pg.wait_for_selector(".ed-stream[data-head='deact-now-save']")
    # insert a step after deact-now-save, then delete it and join up
    await c.pg.locator(".ed-box[data-id='deact-now-save']").click()
    await c.pg.click(".ed-panel button:text-is('+ Insert step after')")
    await c.pg.wait_for_selector(".ed-box[data-id='deactivated-new-1']")
    t = await text()
    assert "Next: deactivated-new-1" in rec(t, "deact-now-save") and "Next: deact-now-date" in rec(t, "deactivated-new-1")
    assert "4 steps" in await c.pg.inner_text(".ed-stream")
    await c.pg.click(".ed-panel button:text-is('Delete and join up')")
    await c.pg.click(".ed-panel button:text-is('Tap again: delete and join up')")
    await c.pg.wait_for_selector(".ed-box[data-id='deactivated-new-1']", state="detached")
    t = await text()
    assert "Next: deact-now-date" in rec(t, "deact-now-save") and "deactivated-new-1" not in t
    await c.pg.evaluate("Object.keys(sessionStorage).filter(k => k.startsWith('import:')).forEach(k => sessionStorage.removeItem(k))")
    await c.pg.set_viewport_size({"width": 390, "height": 844})


async def editor_link_menu(c):
    # click an arrow: show it as a jump (display only, data unchanged), back as
    # an arrow from the chip, then delete the link (data changes, Undo restores)
    await c.pg.set_viewport_size({"width": 1700, "height": 1000})
    await c.go("#/edit")
    await c.pg.wait_for_selector(".ed-pick")
    await c.pg.select_option(".ed-pick", "theft-now")
    await c.pg.wait_for_selector(".ed-hit[data-from='q-theft-danger'][data-k='Yes']", state="attached")
    await c.pg.locator(".ed-hit[data-from='q-theft-danger'][data-k='Yes']").click(force=True)
    await c.pg.click(".ed-menu button:text-is('Show as jump')")
    await c.pg.wait_for_selector(".ed-box[data-id='q-theft-danger'] .ed-jump.j-Yes")
    assert await c.pg.evaluate("sessionStorage.getItem('import:urgent.rec')") is None, "display choice changed the data"
    await c.pg.locator(".ed-box[data-id='q-theft-danger'] .ed-jump.j-Yes").click(button="right")
    await c.pg.click(".ed-menu button:text-is('Show as arrow')")
    await c.pg.wait_for_selector(".ed-hit[data-from='q-theft-danger'][data-k='Yes']", state="attached")
    await c.pg.locator(".ed-hit[data-from='q-theft-danger'][data-k='Yes']").click(force=True)
    await c.pg.click(".ed-menu button:text-is('Delete link')")
    await c.pg.wait_for_selector(".ed-hit[data-from='q-theft-danger'][data-k='Yes']", state="detached")
    t = await c.pg.evaluate("sessionStorage.getItem('import:urgent.rec')")
    rec = t[t.index("Id: q-theft-danger"):].split("\n\n")[0]
    assert "Yes:" not in rec, rec
    await c.pg.click(".ed-bar button:text-is('Undo')")
    t = await c.pg.evaluate("sessionStorage.getItem('import:urgent.rec')")
    assert "Yes: theft-000" in t[t.index("Id: q-theft-danger"):].split("\n\n")[0]
    # side panel: remove from there too
    await c.pg.locator(".ed-box[data-id='q-theft-danger']").click()
    assert await c.pg.locator(".ed-panel button:text-is('✕ Remove')").count() >= 2
    await c.pg.evaluate("Object.keys(sessionStorage).filter(k => k.startsWith('import:')).forEach(k => sessionStorage.removeItem(k))")
    await c.pg.set_viewport_size({"width": 390, "height": 844})


SCENARIOS = [home_loads, editor_link_menu, editor_streams, editor_arrows_never_under_boxes, urgent_triage_bands_and_deactivated, editor_drag_link_edit_undo, review_wide_on_desktop, review_zip_and_import_preview, review_downloads_every_recfile, ux_review_layout, urgent_menu_000_and_no_start_screen, tap_targets_44px, after_card_highlight_window, faq_on_topic_and_list, menu_opens_everywhere, not_sure_guide, have_ready_and_tac_deadline, review_page_lists_every_node, works_offline_after_first_visit, crash_urgent_then_after, dry_run_never_dials, false_alarm_cancels_urgent, guide_and_browsing_create_no_log,
             theft_report, order_deadline_waits_for_date, send_prepared_then_sent,
             topic_send_suggests_and_logs_general]


async def main():
    import subprocess
    # editor text edits must round-trip the data files exactly (plain node, no browser)
    subprocess.run(["node", os.path.join(ROOT, "tests", "editor-text.mjs")], check=True)
    httpd = serve()
    failed = 0
    async with async_playwright() as p:
        launch = {"args": ["--no-sandbox"]}
        if os.environ.get("CHROME_PATH"):
            launch["executable_path"] = os.environ["CHROME_PATH"]
        browser = await p.chromium.launch(**launch)
        for scenario in SCENARIOS:
            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, locale="en-AU", accept_downloads=True, has_touch=True, is_mobile=True,
                                            timezone_id="Australia/Melbourne",
                                            permissions=["geolocation", "clipboard-read", "clipboard-write"],
                                            geolocation={"latitude": -37.8136, "longitude": 144.9631})
            await ctx.add_init_script(TEL_SPY)
            c = Ctx(await ctx.new_page())
            try:
                await scenario(c)
                assert not c.errors, f"console/page errors: {c.errors}"
                print(f"ok    {scenario.__name__}")
            except Exception as e:  # noqa: BLE001 - report every scenario
                failed += 1
                print(f"FAIL  {scenario.__name__}: {e}")
            await ctx.close()
        await browser.close()
    httpd.shutdown()
    print(f"\n{len(SCENARIOS) - failed}/{len(SCENARIOS)} passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    asyncio.run(main())
