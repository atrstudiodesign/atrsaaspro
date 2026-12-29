from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os

class SPA(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.startswith('/app'): self.path='/index.html'
  super().do_GET()

build=Path(__file__).resolve().parents[1]/'frontend'/'build'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SPA,directory=build))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
out=Path(os.environ.get("PREVIEW_DIR","/tmp/premium-workspace"));out.mkdir(parents=True,exist_ok=True)
role='owner'
admin=True
def mock(route):
 req=route.request
 u=urlparse(req.url)
 if u.path.endswith('/auth-profile'):
  tenant_id='d400a7f3-caa7-49f8-821d-0ead9302612b'
  profile={'id':'3137dca3-ea84-4ef8-a78e-f8390800a843','tenant_id':tenant_id,'tenant_name':'ATR Studio | prévia sem dados','role':role,'name':'Prévia sem dados','email':'tramposshop@gmail.com','is_super_admin':admin,'tenant':{'id':tenant_id,'name':'ATR Studio | prévia sem dados','status':'active','niche_code':'marketing','subscription_status':'active'},'subscription_status':'active','effective_permissions':{'crm.read':True,'finance.read':True,'clients.read':True,'projects.read':True,'tasks.read':True,'reports.read':True,'services.read':True}}
  return route.fulfill(status=200,json=profile)
 # Every other source remains unavailable. No live requests or fabricated data.
 return route.fulfill(status=503,json={'message':'Fonte indisponível nesta prévia visual.'})

with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox'])
 for route,label in [('/app','dashboard'),('/app/crm','crm'),('/app/financeiro','financeiro'),('/app/super-admin','command'),('/app/engajar','engajar'),('/app/propostas','propostas')]:
  for width in (1440,390):
   c=b.new_context(service_workers='block',viewport={'width':width,'height':1000})
   c.add_init_script("sessionStorage.setItem('atr_saas_session',JSON.stringify({access_token:'synthetic-only',expires_at:4102444800}));")
   c.route('**/mock/**',mock)
   c.route('**/api/**',mock)
   c.route('https://**/*',lambda route:route.abort())
   p=c.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
   p.goto(base+route)
   p.locator('[data-workspace-design="premium"]').wait_for(timeout=25000)
   p.wait_for_timeout(4200)
   assert p.locator('.topbar').evaluate('(e)=>getComputedStyle(e).backgroundColor') not in ('rgb(245, 246, 254)','rgb(255, 255, 255)'), 'legacy white header'
   assert not errs, (label, width, errs)
   assert p.locator('body').evaluate('(e)=>e.scrollWidth <= window.innerWidth + 1'),(label,width)
   assert p.get_by_text('Não foi possível carregar esta tela',exact=True).count()==0,(label,width)
   p.screenshot(path=str(out/f'{label}-{width}.png'),full_page=False)
   if label=='dashboard':
    p.goto(base+'/app?secao=desempenho')
    executive=p.locator('.atr-executive')
    executive.wait_for(timeout=10000)
    assert executive.locator('.exec-kpi').count()==5 and executive.locator('.exec-panel').count()==6
    assert executive.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
    p.get_by_label('Período do painel executivo').select_option('7')
    assert p.get_by_label('Período do painel executivo').input_value()=='7'
    p.get_by_role('button',name='Limpar filtros').click()
    assert p.get_by_label('Período do painel executivo').input_value()=='30'
    executive.screenshot(path=str(out/f'executivo-{width}.png'))
    p.goto(base+'/app#central-aquisicao')
    central=p.locator('#central-aquisicao')
    if central.count():
     central.evaluate('(e)=>e.scrollIntoView({block:"start"})')
     p.wait_for_timeout(300)
     p.screenshot(path=str(out/f'central-aquisicao-{width}.png'))
   if label=='financeiro':
    graph=p.get_by_role('button',name='Ver gráficos do período')
    if graph.count(): graph.click();p.wait_for_timeout(300)
    evidence=p.get_by_role('region',name='Composição por vencimento')
    if evidence.count(): evidence.evaluate('(e)=>e.scrollIntoView({block:"center"})');p.screenshot(path=str(out/f'financeiro-graficos-{width}.png'))
   if label=='command':
    cc=p.locator('#command-center')
    if cc.count(): cc.evaluate('(e)=>e.scrollIntoView({block:"start"})');p.wait_for_timeout(250);p.screenshot(path=str(out/f'command-center-{width}.png'))
   print('viewport/render:',label,width,flush=True)
   c.close()
 # Existing permission guard: ordinary account redirected from Engajar; no visible entry.
 role='owner';admin=False
 c=b.new_context(service_workers='block')
 c.add_init_script("sessionStorage.setItem('atr_saas_session',JSON.stringify({access_token:'synthetic-only',expires_at:4102444800}));")
 c.route('**/mock/**',mock);c.route('**/api/**',mock);c.route('https://**/*',lambda r:r.abort())
 p=c.new_page();p.goto(base+'/app/engajar');p.wait_for_url('**/app',timeout=25000)
 assert p.get_by_role('link',name='Engajar',exact=True).count()==0
 print('ordinary account Engajar gate: confirmed')
 b.close()
