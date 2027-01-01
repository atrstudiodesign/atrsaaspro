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
              window.__voiceStarts=0;
              window.__recognition=null;
              window.__say=phrase=>{const rec=window.__recognition;if(!rec)return false;rec.onresult?.({results:[Object.assign([{transcript:phrase}],{isFinal:true})]});return true;};
              window.__silence=()=>window.__recognition?.onerror?.({error:"no-speech"});
              window.__networkError=()=>window.__recognition?.onerror?.({error:"network"});
              window.__interim=phrase=>window.__recognition?.onresult?.({results:[Object.assign([{transcript:phrase}],{isFinal:false})]});
              window.SpeechRecognition=class {
                processLocally=false;
                static available(){return Promise.resolve("downloadable")}
                static install(){return Promise.resolve(true)}
                start(){window.__voiceStarts++;window.__recognition=this;}
                stop(){window.__recognition=null;this.onend?.();}
                abort(){window.__recognition=null;}
              };
              window.__neuralWorkers=0;
              window.__neuralClosed=0;
              window.Worker=class {
                constructor(url){if(url!=="/mr-atr-neural/engine.mjs")throw new Error("unexpected worker");window.__neuralWorkers++;window.__neuralWorker=this}
                postMessage(m){if(m.type==="prepare"){window.__prepared=true;setTimeout(()=>this.onmessage?.({data:{type:"ready"}}),500);return}if(m.type!=="speak")throw new Error("unexpected message");setTimeout(()=>{if(this.closed)return;this.onmessage?.({data:{type:"ready"}});this.onmessage?.({data:{type:"audio",audio:new Float32Array(240),sampleRate:24000}});this.onmessage?.({data:{type:"done"}})},20)}
                terminate(){this.closed=true;window.__neuralClosed++}
              };
              window.AudioContext=class {
                currentTime=0;destination={};
                resume(){return Promise.resolve()}
                close(){return Promise.resolve()}
                createBuffer(){return {copyToChannel(){},duration:0.01}}
                createBufferSource(){return {connect(){},disconnect(){},stop(){},start(){setTimeout(()=>this.onended?.(),20)}}}
              };
            """)
            context.route("https://**/*",lambda route:route.abort())
            page=context.new_page()
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.goto(base+"/app/projetos")
            page.get_by_test_id("app-sidebar").wait_for(state="attached")
            if profile is owner:
                welcome=page.get_by_role("dialog",name="Conversar com Mr ATR")
                try:
                    welcome.wait_for(timeout=8000)
                except Exception:
                    print("VOICE_WELCOME_DIAGNOSTIC", {"dialogs":page.locator("dialog").count(),"open_dialogs":page.locator("dialog[open]").count(),"owner_link":page.get_by_test_id("mr-atr-shortcut").count(),"sidebar":page.get_by_test_id("app-sidebar").count(),"welcome_key":page.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith(\"atr-mr-call-welcome:\")).length"),"errors":errors,"body":page.locator("body").inner_text()[:1500]},flush=True)
                    raise
                assert welcome.get_by_role("button",name="Ligar",exact=True).count()==1
                assert welcome.get_by_role("textbox").count()==0
                assert page.evaluate("window.__voiceStarts")==0
                assert page.evaluate("window.__neuralWorkers")==0
                welcome.get_by_role("button",name="Fechar janela").click()
                assert welcome.count()==0
            else:
                assert page.get_by_role("dialog",name="Conversar com Mr ATR").count()==0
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
            # Invalid or unavailable Gantt data must never crash the complete workspace.
            page.get_by_test_id("view-gantt").click()
            page.get_by_text("Cronograma indisponível.", exact=False).wait_for()
            assert page.get_by_test_id("app-sidebar").count()==1
            page.get_by_test_id("view-portfolio").click()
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
                call=page.locator('[data-mr-atr-private="true"]')
                assert call.count()==1 and call.get_by_role("textbox").count()==0
                button=call.get_by_role("button",name="Ligar",exact=True)
                button.wait_for()
                assert page.evaluate("window.__voiceStarts")==0
                assert page.evaluate("window.__neuralWorkers")==0
                page.once("dialog", lambda dialog:dialog.accept())
                button.click()
                state=page.get_by_test_id("mr-atr-call-state")
                page.wait_for_function("document.querySelector('[data-testid=mr-atr-call-state]').textContent==='Ouvindo você'")
                assert page.evaluate("window.__prepared && window.__voiceStarts===1")
                page.evaluate("window.__silence()")
                page.wait_for_function("window.__voiceStarts>=2")
                page.evaluate("window.__interim('crie uma tarefa')")
                assert not assistant_posts
                assert page.evaluate("window.__say('crie uma tarefa chamada revisar site')")
                page.wait_for_function("window.__voiceStarts>=3")
                assert not assistant_posts
                assert page.evaluate("window.__say('sim')")
                page.wait_for_function("window.__voiceStarts>=4")
                assert not assistant_posts
                with page.expect_response(lambda r:"path=chat" in r.url and r.request.method=="POST"):
                    assert page.evaluate("window.__say('confirmo a ação')")
                assert len(assistant_posts)==1 and assistant_posts[0]["mr_atr"] is True and assistant_posts[0]["confirmed"] is True
                assert assistant_posts[0]["message"].startswith("/criar tarefa revisar site")
                assert assistant_posts[0]["use_ai"] is False
                call.get_by_role("button",name="Desligar").click()
                assert page.evaluate("window.__recognition === null")
                assert page.evaluate("window.__neuralWorkers === 1 && window.__neuralClosed === 1")
                # Footer operator is mounted only for the owner, not on the dedicated call page.
                assistant_posts.clear()
                page.goto(base+"/app/projetos")
                page.get_by_role("button",name="Abrir IA da ATR").click()
                panel=page.get_by_role("complementary",name="IA da ATR, janela grande sobre o SaaS")
                panel.wait_for()
                page.once("dialog",lambda dialog:dialog.accept())
                panel.get_by_role("button",name="Falar com a IA").click()
                page.wait_for_function("window.__prepared && window.__voiceStarts===1")
                # A microphone check answers locally before any SaaS/AI request.
                assert page.evaluate("window.__say('Oi, Músi!')")
                panel.get_by_text("Olá, Marcel. Estou ouvindo. O que você precisa no SaaS?",exact=True).wait_for()
                page.wait_for_function("window.__voiceStarts>=2")
                assert not assistant_posts
                page.evaluate("window.__interim('resumo executivo')")
                assert not assistant_posts
                with page.expect_response(lambda r:"path=chat" in r.url and r.request.method=="POST"):
                    assert page.evaluate("window.__say('resumo executivo')")
                page.wait_for_function("window.__voiceStarts>=3")
                assert len(assistant_posts)==1 and assistant_posts[0]["confirmed"] is False
                assert page.evaluate("window.__say('abre o financeiro')")
                page.wait_for_url("**/app/financeiro")
                page.wait_for_function("window.__voiceStarts>=4")
                assert page.locator(".atr-ai-compact").count()==1
                assert page.evaluate("window.__say('crie uma tarefa chamada revisar site')")
                panel.get_by_role("button",name="Sim, executar").wait_for()
                assert len(assistant_posts)==1
                panel.get_by_role("button",name="Não",exact=True).click()
                panel.get_by_role("button",name="Fechar IA da ATR").click()
                assert page.evaluate("window.__recognition===null && window.__neuralClosed===1")
                assert len(assistant_posts)==1
                # Neural download failures do not abandon a confirmed recognition session.
                page.get_by_role("button",name="Abrir IA da ATR").click()
                panel=page.get_by_role("complementary",name="IA da ATR, janela grande sobre o SaaS")
                page.once("dialog",lambda dialog:dialog.accept())
                panel.get_by_role("button",name="Falar com a IA").click()
                page.wait_for_function("window.__recognition!==null")
                page.evaluate("window.__neuralWorker.onmessage({data:{type:'error',stage:'download'}})")
                assert page.evaluate("window.__say('Você tá me ouvindo?')")
                panel.get_by_text("Sim, Marcel. Recebi sua voz. Pode falar.",exact=True).wait_for()
                page.wait_for_function("window.__recognition!==null")
                assert len(assistant_posts)==1
                # Network errors remain explicit; local speech package is opt-in.
                for _ in range(3):
                    page.wait_for_function("window.__recognition!==null")
                    page.evaluate("window.__networkError()")
                    page.wait_for_timeout(450)
                local=panel.get_by_role("button",name="Tentar reconhecimento local")
                local.wait_for()
                page.once("dialog",lambda dialog:dialog.accept())
                local.click()
                panel.get_by_text("Reconhecimento local pronto. Toque em Falar com a IA.",exact=True).wait_for()
                page.once("dialog",lambda dialog:dialog.dismiss())
                panel.get_by_role("button",name="Falar com a IA").click()
                page.wait_for_function("window.__recognition?.processLocally === true")
                panel.get_by_role("button",name="Encerrar conversa").click()
                panel.get_by_role("button",name="Fechar IA da ATR").click()
                assert len(assistant_posts)==1

            else:
                assert page.locator('[data-mr-atr-private="true"]').count()==0
                assert page.get_by_role("button",name="Ligar",exact=True).count()==0
                assert page.get_by_role("button",name="Abrir IA da ATR").count()==0
                assert "mr-atr/access" not in calls
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
            context.close()
            print(f"PASS {width}px {profile['role']} — navegação, permissões, busca e Escape")
    browser.close()
assert not errors, errors
