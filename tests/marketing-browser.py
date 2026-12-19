"""Exercise the built landing in Chromium; never load a live site, Google tag or WhatsApp."""
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


build = Path("frontend/build").resolve()
origin = "https://saas.atrstudio.com.br"
allowed_ga = "https://www.googletagmanager.com/gtag/js"
blocked_google = []
errors = []


def serve(route):
    url = route.request.url
    parsed = urlsplit(url)
    if url.startswith(allowed_ga):
        blocked_google.append(url)
        route.fulfill(status=200, content_type="text/javascript", body="")
        return
    if parsed.netloc != "saas.atrstudio.com.br":
        route.abort()
        return
    path = parsed.path.strip("/")
    file = build / path
    if not path:
        file = build / "index.html"
    elif not file.is_file():
        marketing = build / "seo-shell" / (path + ".html")
        file = marketing if marketing.is_file() else build / "seo-shell/fallback.html"
    try:
        file.resolve().relative_to(build)
    except ValueError:
        route.abort()
        return
    route.fulfill(path=file)


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox"])
    for viewport in [{"width": 390, "height": 844}, {"width": 1440, "height": 900}]:
        context = browser.new_context(viewport=viewport, reduced_motion="reduce", service_workers="block")
        context.route("**/*", serve)
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(origin + "/", wait_until="domcontentloaded")
        page.locator("main h1").wait_for()
        assert page.locator("h1").count() == 1
        assert page.locator('link[rel="canonical"]').get_attribute("href") == origin + "/"
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        assert page.locator("video").get_attribute("preload") == "none"
        assert page.locator('script[src*="googletagmanager.com/gtag"]').count() == 0
        page.get_by_role("button", name="Não permitir").click()
        assert page.locator('script[src*="googletagmanager.com/gtag"]').count() == 0
        page.get_by_role("button", name="Preferências de medição").click()
        page.get_by_role("button", name="Permitir medição").click()
        page.wait_for_function("window.dataLayer && window.dataLayer.length >= 6")
        # Capture a real, trusted link click while stopping the outbound navigation.
        page.evaluate("""document.addEventListener('click', event => {
            if (event.target.closest('a[href*="wa.me/"]')) event.preventDefault();
        })""")
        page.locator('main a[href*="wa.me/"]').first.click()
        events = page.evaluate("window.dataLayer.map(item => Array.from(item)).filter(item => item[0] === 'event')")
        assert [item[1] for item in events] == ["page_view", "contact_click"], events
        assert events[-1][2] == {
            "contact_channel": "whatsapp", "send_to": "G-L6F5BMPRNP",
            "page_location": origin + "/", "page_referrer": "",
        }
        page.get_by_role("button", name="Preferências de medição").click()
        page.get_by_role("button", name="Não permitir").click()
        assert page.evaluate("window['ga-disable-G-L6F5BMPRNP']") is True
        page.goto(origin + "/planos", wait_until="domcontentloaded")
        page.locator("main h1").wait_for()
        assert page.locator("h1").count() == 1
        assert page.title() == "Planos e assinaturas | ATR SaaS Pro"
        assert page.locator('link[rel="canonical"]').get_attribute("href") == origin + "/planos"
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        assert page.locator('script[src*="googletagmanager.com/gtag"]').count() == 0
        page.goto(origin + "/registrar", wait_until="domcontentloaded")
        page.get_by_test_id("register-form").wait_for()
        assert page.locator('meta[name="robots"]').get_attribute("content") == "noindex, nofollow"
        assert page.locator('link[rel="canonical"]').count() == 0
        assert page.locator('script[src*="googletagmanager.com/gtag"]').count() == 0
        print(f"PASS {viewport['width']}px: layout; canonical; refusal; opt-in; one WhatsApp conversion; private noindex")
        context.close()
    browser.close()

assert not errors, errors
assert len(blocked_google) == 2, blocked_google
