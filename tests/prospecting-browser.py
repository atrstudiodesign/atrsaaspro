from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlparse
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import json, os

class SPA(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.startswith('/app/'): self.path='/index.html'
  super().do_GET()

build=Path(__file__).resolve().parents[1] / 'frontend' / 'build'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SPA,directory=build))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
role,tenant,write='owner','prospecting-test',True
records={
 'baseline':[{'id':'baseline-test','followers':304,'views30':737,'date':'2026-12-17','olderReelViewsMin':42,'olderReelViewsMax':216,'reelViewsMin':3,'reelViewsMax':10}],
 'schedules':[{'id':'test-a','title':'Fixture 1','date':'2026-12-19','time':'10:00','status':'agendado','format':'reel'},{'id':'test-b','title':'Fixture 2','date':'2026-12-19','time':'10:00','status':'cancelar_no_app','format':'reel'}],
 'leads':[],
}
requests=[]
def mock(route):
 req=route.request
 path=urlparse(req.url).path
 if path.endswith('/auth-profile'):
  route.fulfill(json={'id':'test-user','tenant_id':tenant,'tenant_name':'Synthetic','role':role,'name':'Synthetic','effective_permissions':{'crm.read':True,'crm.write':write}})
 elif path.endswith('/prospecting-api'):
  if req.method=='GET':
   requests.append('read')
   route.fulfill(json={'records':records})
  elif req.method=='POST':
   payload=req.post_data_json
   requests.append(payload)
   if payload['action']!='upsert' or payload['kind']!='leads':
    raise AssertionError('Unexpected mutation')
   row=payload['record']
   records['leads']=[r for r in records['leads'] if r['id']!=row['id']]+[row]
   route.fulfill(json={'record':row})
  else: raise AssertionError(req.method)
 else: route.fulfill(json=[])

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 def page(width=1440):
  c=b.new_context(service_workers='block',viewport={'width':width,'height':960})
  c.add_init_script("""sessionStorage.setItem('atr_saas_session', JSON.stringify({access_token:'synthetic-only',expires_at:4102444800}));""")
  c.route('**/mock/**',mock)
  c.route('https://**/*',lambda route:route.abort())
  p=c.new_page()
  p.goto(base+'/app/prospeccao')
  return p
 def panel(p): return p.get_by_test_id('prospecting-panel')
 def tab(p,name): return p.get_by_role('navigation',name='Navegação da prospecção').get_by_role('button',name=name,exact=True)
 p=page()
 expect(panel(p)).to_be_visible()
 expect(panel(p).get_by_text('304',exact=True)).to_be_visible()
 expect(panel(p).get_by_text('737',exact=True)).to_be_visible()
 tab(p,'Funil de leads').click()
 p.get_by_role('button',name='Novo lead',exact=True).click()
 dialog=p.get_by_role('dialog',name='Adicionar Lead')
 dialog.get_by_label('Nome').fill('Fixture autorizado')
 dialog.get_by_label('Instagram (@)').fill('fixture.test')
 dialog.get_by_role('button',name='Salvar',exact=True).click()
 expect(p.get_by_text('Fixture autorizado',exact=True)).to_be_visible()
 assert records['leads'][0]['instagram'].lstrip('@')=='fixture.test'
 p.reload()
 expect(panel(p)).to_be_visible()
 tab(p,'Funil de leads').click()
 expect(p.get_by_text('Fixture autorizado',exact=True)).to_be_visible()
 tab(p,'Agendamento').click()
 p.get_by_role('combobox',name='Mês do agendamento').select_option('2026-12')
 expect(p.get_by_text('Conflito: mais de um post no dia',exact=True)).to_have_count(2)
 p.context.close()
 p=page(390)
 expect(panel(p)).to_be_visible()
 for label in ['Visão geral','Funil de leads','Posts','Agendamento','Tarefas do Instagram','Scripts de DM','Calendário do sprint','Métricas']:
  tab(p,label).click()
  assert p.locator('body').evaluate('(node)=>node.scrollWidth <= innerWidth+1'), label
 p.context.close()
 write=False
 p=page()
 expect(panel(p)).to_be_visible()
 tab(p,'Funil de leads').click()
 expect(p.get_by_role('button',name='Novo lead',exact=True)).to_have_count(0)
 p.context.close()
 last=len(requests)
 tenant='other-tenant'
 p=page()
 p.wait_for_url('**/app')
 expect(panel(p)).to_have_count(0)
 p.context.close()
 tenant,role='prospecting-test','client'
 p=page()
 p.wait_for_url('**/app/portal-cliente')
 expect(panel(p)).to_have_count(0)
 assert len(requests)==last
 assert len([x for x in requests if isinstance(x,dict)])==1
 b.close()
 print('Browser: route gating, synthetic lead persisted through reload, conflict, mobile, and read-only verified')
