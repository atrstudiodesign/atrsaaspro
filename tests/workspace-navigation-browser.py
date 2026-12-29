"""Run built workspace with synthetic API data. No production sessions or network calls."""
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

class SPA(SimpleHTTPRequestHandler):
    def do_GET(self):
        if urlparse(self.path).path.startswith("/app"):
            self.path = "/index.html"
        super().do_GET()

build = Path("frontend/build").resolve()
assert (build / "index.html").is_file()
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SPA, directory=build))
Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"
owner = {"id":"3137dca3-ea84-4ef8-a78e-f8390800a843","email":"tramposshop@gmail.com",
         "role":"admin","tenant_id":"d400a7f3-caa7-49f8-821d-0ead9302612b","active_tenant_id":"d400a7f3-caa7-49f8-821d-0ead9302612b","tenant_name":"ATR Studio","tenant":{"status":"active","niche_code":"marketing"},"is_super_admin":True}
member = {"id":"synthetic-member","role":"member","tenant_id":"synthetic-tenant","tenant":{"status":"active","niche_code":"marketing"},"effective_modules":["projetos","tarefas","crm"],
          "effective_permissions":{"projects.read":True}}
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--no-sandbox"])
    for width in [390,1440]:
        for profile in [owner, member]:
            calls = []
            assistant_posts = []
            def mock(route):
                req=route.request
                url=urlparse(req.url)
                path=parse_qs(url.query).get("path",[""])[0]
                calls.append(path)
                if url.path.endswith("/auth-profile"):
                    route.fulfill(json=profile); return
                if url.path=="/api/ai-assistant":
                    if path=="mr-atr/access":
                        route.fulfill(status=200 if profile is owner else 403,json={"allowed":profile is owner,"tenant_id":profile["tenant_id"]}); return
                    if path=="briefing":
                        route.fulfill(json={"owner_ai_manual":profile is owner,"attention":{"items":[],"counts":{"P0":0,"P1":0,"P2":0}}}); return
                    if path=="chat":
                        assistant_posts.append(req.post_data_json)
                        route.fulfill(json={"thread_id":"fixture-thread","message":{"id":"synthetic-answer","role":"assistant","content":"Ação sintética confirmada"}}); return
                    route.fulfill(json=[]); return
                if url.path=="/api/lead-hunter" and path=="/access":
                    route.fulfill(json={"allowed":True}); return
                if path=="/projects":
                    route.fulfill(json=[{"id":"synthetic-project","name":"Projeto sintético","tenant_id":profile["tenant_id"],"status":"planejamento"}]); return
                route.fulfill(json=[])
            context=browser.new_context(viewport={"width":width,"height":844 if width==390 else 900},service_workers="block")
            context.add_init_script("sessionStorage.setItem('atr_saas_session',JSON.stringify({access_token:'synthetic-only',expires_at:4102444800}));")
            context.route("**/mock/**",mock)
            context.route("**/api/lead-hunter?*",mock)
            context.route("**/api/ai-assistant?*",mock)
            context.add_init_script("""
              window.SpeechRecognition=class {
                start(){setTimeout(()=>{this.onresult?.({results:[Object.assign([{transcript:'crie uma tarefa chamada revisar site'}],{isFinal:true})]});this.onend?.();},30);}
                stop(){this.onend?.();}
                abort(){this.onend?.();}
              };
            """)
            context.route("https://**/*",lambda route:route.abort())
            page=context.new_page()
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.goto(base+"/app/projetos")
            page.get_by_test_id("app-sidebar").wait_for(state="attached")
            if width==390: page.get_by_test_id("mobile-open-menu").click()
            assert page.get_by_test_id("app-sidebar").is_visible()
            assert page.get_by_test_id("nav-projetos").count()==1
            if profile is owner:
                pinned=page.get_by_test_id("nav-assistente-ia")
                assert pinned.count()==1 and pinned.is_visible()
                assert pinned.inner_text().strip()=="Mr ATR"
                assert pinned.get_attribute("href")=="/app/assistente-ia"
                assert page.get_by_test_id("mr-atr-shortcut").count()==1
                if width==1440: assert page.get_by_test_id("mr-atr-shortcut").is_visible()
                for nav in ["central-aquisicao","command-center","engajar","super-admin","lead-hunter"]:
                    page.get_by_test_id("nav-"+nav).wait_for()
                assert page.get_by_test_id("nav-central-aquisicao").get_attribute("href")=="/app#central-aquisicao"
                assert page.get_by_test_id("nav-command-center").get_attribute("href")=="/app/super-admin#command-center"
            else:
                assert page.get_by_test_id("mr-atr-shortcut").count()==0
                assert page.get_by_role("link", name="Mr ATR", exact=True).count()==0
                for nav in ["central-aquisicao","command-center","engajar","super-admin","lead-hunter","financeiro","cobranca","capacidade","followup"]:
                    assert page.get_by_test_id("nav-"+nav).count()==0, nav
            if width==390:
                page.get_by_test_id("mobile-close-menu").click()
                assert not page.get_by_test_id("app-sidebar").is_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.get_by_text("Projeto sintético", exact=True).first.wait_for()
            calls.clear()
            page.get_by_role("button",name="Busca global",exact=True).click()
            page.locator("dialog[open]").wait_for()
            page.get_by_role("textbox",name="Busca global no espaço de trabalho").fill("Projeto sintético")
            page.locator("dialog[open]").get_by_role("button",name="Projeto sintético",exact=False).wait_for()
            if profile is member:
                assert "/finance" not in calls and "/clients" not in calls and "/proposals" not in calls and "/tasks" not in calls,calls
            page.keyboard.press("Escape")
            assert page.locator("dialog[open]").count()==0
            calls.clear()
            page.goto(base+"/app/assistente-ia")
            page.get_by_test_id("assistant-dashboard").wait_for()
            if profile is owner:
                page.get_by_role("button",name="Falar com Mr ATR").wait_for()
                assert page.locator('[data-mr-atr-private="true"]').count()==1
                page.once("dialog", lambda dialog:dialog.accept())
                page.get_by_role("button",name="Falar com Mr ATR").click()
                page.wait_for_function("document.querySelector('[data-testid=assistant-composer]').value.startsWith('/criar tarefa revisar site')")
                assert not assistant_posts
                page.once("dialog", lambda dialog:dialog.dismiss())
                page.get_by_role("button",name="Enviar mensagem").click()
                assert not assistant_posts
                page.once("dialog", lambda dialog:dialog.accept())
                with page.expect_response(lambda r: "path=chat" in r.url and r.request.method=="POST"):
                    page.get_by_role("button",name="Enviar mensagem").click()
                assert len(assistant_posts)==1 and assistant_posts[0]["mr_atr"] is True and assistant_posts[0]["confirmed"] is True
            else:
                assert page.locator('[data-mr-atr-private="true"]').count()==0
                assert page.get_by_role("button",name="Falar com Mr ATR").count()==0
                assert "mr-atr/access" not in calls
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
            context.close()
            print(f"PASS {width}px {profile['role']} — navegação, permissões, busca e Escape")
    browser.close()
assert not errors, errors
