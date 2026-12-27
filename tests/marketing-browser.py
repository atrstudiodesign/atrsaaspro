"""Exercise the built landing in Chromium; never load a live site, Google tag or WhatsApp."""
from pathlib import Path
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import json
from urllib.parse import urlsplit, unquote

from playwright.sync_api import sync_playwright


build = Path("frontend/build").resolve()
origin = "https://saas.atrstudio.com.br"
allowed_ga = "https://www.googletagmanager.com/gtag/js"
blocked_google = []
errors = []
# Synthetic response only: current test date avoids time-dependent fixture expiry.
fx_day = (datetime.now(ZoneInfo('America/Sao_Paulo')).date() - timedelta(days=1)).isoformat()
fx_fixture = {"base":"BRL","kind":"indicative_midpoint","asOf":fx_day,"source":"Banco Central do Brasil · câmbio de fechamento","sourceUrl":"https://www4.bcb.gov.br/Download/fechamento/" + fx_day.replace('-', '') + '.csv',"rates":{"BRL":1,"EUR":0.2,"USD":0.25,"AOA":160}}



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
    if parsed.path == "/api/fx-rates":
        route.fulfill(status=200, content_type="application/json", body=json.dumps(fx_fixture))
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
        page.get_by_role("button", name="AOA", exact=True).first.click()
        page.locator("#preco").get_by_text("Banco Central do Brasil · fechamento", exact=False).wait_for()
        assert fx_day in page.locator("#preco").inner_text()
        assert "4.784" in page.locator("#preco").inner_text()
        assert "em BRL" in unquote(page.locator('main a[href*="wa.me/"]').first.get_attribute("href"))
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.goto(origin + "/planos", wait_until="domcontentloaded")
        page.locator("main h1").wait_for()
        assert page.locator("h1").count() == 1
        assert page.title() == "Planos e assinaturas | ATR SaaS Pro"
        assert page.locator('link[rel="canonical"]').get_attribute("href") == origin + "/planos"
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        assert page.locator('script[src*="googletagmanager.com/gtag"]').count() == 0
        page.get_by_role("button", name="EUR", exact=True).click()
        page.get_by_test_id("currency-evidence").get_by_text("Boletim original BCB").wait_for()
        assert "5,98" in page.locator("main").inner_text()
        assert "Origem: R$" in page.locator("main").inner_text()
        assert "fidelidade de 12 meses" in page.locator("main").inner_text()
        # Simulate provider failure; a foreign selector may not invent a quote.
        page.route("**/api/fx-rates", lambda route: route.fulfill(status=503, content_type="application/json", body='{}'))
        page.reload(wait_until="domcontentloaded")
        page.get_by_role("button", name="AOA", exact=True).click()
        page.get_by_text("Cotação indisponível. Exibindo apenas o preço de origem em BRL.", exact=True).wait_for()
        assert "29,90" in page.locator("main").inner_text()
        page.goto(origin + "/registrar", wait_until="domcontentloaded")
        page.get_by_test_id("register-form").wait_for()
        assert "não contrata plano nem fidelidade" in page.get_by_test_id("register-form").inner_text()
        assert page.locator('meta[name="robots"]').get_attribute("content") == "noindex, nofollow"
        assert page.locator('link[rel="canonical"]').count() == 0
        assert page.locator('script[src*="googletagmanager.com/gtag"]').count() == 0
        print(f"PASS {viewport['width']}px: layout; canonical; refusal; opt-in; one WhatsApp conversion; private noindex")
        context.close()
    browser.close()

assert not errors, errors
assert len(blocked_google) == 2, blocked_google
