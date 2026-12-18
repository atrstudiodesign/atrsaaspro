from playwright.sync_api import sync_playwright
from urllib.parse import urlparse,parse_qs
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os

class SPA(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.startswith('/app/'): self.path='/index.html'
  super().do_GET()

build=Path(__file__).resolve().parents[1] / 'frontend' / 'build'
assert (build / 'index.html').is_file(), 'frontend build required'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SPA,directory=build))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
role='owner'
finance=True
tenant='pilot-test'
saved=[]
def mock(route):
 req=route.request
 u=urlparse(req.url)
 p=parse_qs(u.query).get('path',[''])[0]
 data=[]
 if u.path.endswith('/auth-profile'):
  data={'id':'test-user','tenant_id':tenant,'tenant_name':'ATR Synthetic','role':role,'name':'Synthetic','effective_permissions':{'crm.read':True,'crm.write':True,'finance.read':finance}}
 elif p=='/opportunities':
  data=[{'id':'test-opp','client_id':'test-client','client':'Cliente Teste','title':'Projeto Teste','value':990,'stage':'proposta','expected_close':'2027-01-15'}]
 elif p=='/clients':
  data=[{'id':'test-client','name':'Cliente Teste'}]
 elif p=='/proposals' and req.method=='POST':
  saved.append(req.post_data_json)
  data={'proposal':{'id':'new-test','number':1}}
 elif req.method not in ('GET','HEAD'):
  raise AssertionError(f'Unexpected mock write: {req.method} {u.path} {p}')
 route.fulfill(json=data or ([] if req.method=='GET' else {}))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 def page():
  c=b.new_context(service_workers='block')
  c.add_init_script("""sessionStorage.setItem('atr_saas_session',JSON.stringify({access_token:'synthetic-only',expires_at:4102444800}));""")
  c.route('**/mock/**', mock)
  c.route('https://**/*',lambda route:route.abort())
  p=c.new_page()
  p.on("pageerror",lambda e: print("PAGE ERROR",e))
  p.goto(base+'/app/crm')
  return p
 p=page()
 p.get_by_role('heading',name='Gestão da Agência').wait_for()
 selector=p.locator('#gestao-agencia').get_by_role('combobox',name='Oportunidade',exact=True)
 selector.wait_for(timeout=10000)
 assert selector.locator('option[value="test-opp"]').count()==1, p.locator('#gestao-agencia').inner_text()
 selector.select_option('test-opp')
 p.get_by_label('Moeda da oportunidade').select_option('EUR')
 p.get_by_label('Probabilidade base (%)').fill('50')
 for label,value in [('Horas','3'),('Custo por hora','100'),('Terceiros','90'),('Rateio','0'),('Taxas (%)','5'),('Margem-alvo (%)','30')]:
  p.get_by_label(label,exact=True).fill(value)
 p.get_by_label('Periodicidade').select_option('monthly')
 p.get_by_label('Parcelas no ciclo (1–36)').fill('2')
 p.get_by_role('button',name='Revisar proposta em rascunho').click()
 p.get_by_test_id('save-proposal-button').wait_for()
 assert not saved, saved
 p.get_by_test_id('save-proposal-button').click()
 p.wait_for_timeout(750)
 assert len(saved)==1, saved
 x=saved[0]
 assert x['currency']=='EUR' and x['installments']==2 and x['client_id']=='test-client' and x['opportunity_id']=='test-opp' and x['items'][0]['unit_price']==600 and 'margin' not in str(x), x
 print("mock browser: CRM to draft, attachment to registered test client, EUR, two installments, no early POST")
 p.close()
 p=page()
 p.get_by_role('navigation',name='Gestão da Agência').wait_for()
 p.get_by_role('button',name='Simuladores',exact=True).click()
 assert p.locator('#agency-simuladores').is_visible()
 p.get_by_role('button',name='Diagnóstico',exact=True).click()
 assert p.locator('#agency-diagnostico').is_visible()
 p.set_viewport_size({'width':390,'height':844})
 p.get_by_role('button',name='Academia e Criativos').click()
 assert p.locator('#agency-academia').is_visible()
 p.close()
 finance=False
 p=page()
 p.get_by_role('navigation',name='Gestão da Agência').wait_for()
 assert p.get_by_role('button',name='Simuladores',exact=True).count()==0
 p.close()
 print('mock browser: tabs and finance permission')
 tenant='other-tenant'
 p=page()
 p.get_by_test_id('crm-page').wait_for()
 assert p.get_by_role('heading',name='Gestão da Agência').count()==0
 p.close()
 tenant='pilot-test'
 role='client'
 p=page()
 p.wait_for_url('**/app/portal-cliente')
 assert p.get_by_role('heading',name='Gestão da Agência').count()==0
 print("mock browser: second tenant and client denied")
 b.close()
