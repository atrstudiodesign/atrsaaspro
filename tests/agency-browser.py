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
evidence=Path(os.environ['AGENCY_VISUAL_DIR']) if os.environ.get('AGENCY_VISUAL_DIR') else None
if evidence: evidence.mkdir(parents=True,exist_ok=True)
def screenshot(p,name):
 if evidence:
  p.evaluate('document.activeElement?.blur(); window.scrollTo(0, 0)')
  # Fixed navigation is verified separately in the app; suppress it only for the full-page composite.
  style='.atr-skip-content,[data-testid="mobile-bottom-nav"]{visibility:hidden!important}' if name.endswith('-mobile') else '.atr-skip-content{visibility:hidden!important}'
  p.screenshot(path=str(evidence / (name+'.png')),animations='disabled',full_page=True,style=style)
saved=[]
proposals={}
reads=[]
def mock(route):
 req=route.request
 u=urlparse(req.url)
 p=parse_qs(u.query).get('path',[''])[0]
 data=[]
 if u.path.endswith('/auth-profile'):
  data={'id':'test-user','tenant_id':tenant,'tenant_name':'ATR Synthetic','role':role,'name':'Synthetic','effective_permissions':{'crm.read':True,'crm.write':True,'finance.read':finance}}
 elif p=='/opportunities':
  data=[{'id':'test-opp','client_id':'test-client','client':'Cliente Teste','title':'Projeto Teste','value':990,'stage':'proposta','expected_close':'2027-01-15'}, {'id':'test-alt','client_id':'test-client','client':'Cliente Teste','title':'Venda Teste BRL','value':1500,'currency':'BRL','stage':'venda','expected_close':'2027-02-15'}, {'id':'test-eur-nov','client_id':'test-client','title':'Venda Teste EUR Novembro','value':490,'currency':'EUR','stage':'venda','expected_close':'2026-11-15'}, {'id':'test-eur-dec','client_id':'test-client','title':'Venda Teste EUR Dezembro','value':680,'currency':'EUR','stage':'venda','expected_close':'2026-12-15'}, {'id':'test-active','client_id':'test-client','title':'Segundo Projeto Teste','value':350,'currency':'EUR','stage':'contato','expected_close':'2027-01-26'}, {'id':'test-lead','client_id':'test-client','title':'Terceiro Projeto Teste','stage':'lead','expected_close':'2027-02-10'}]
 elif p=='/clients':
  data=[{'id':'test-client','name':'Cliente Teste'}]
 elif p=='/proposals' and req.method=='POST':
  saved.append(req.post_data_json)
  x=saved[-1]
  total=sum(i['unit_price']*i['quantity'] for i in x['items'])-x['discount']
  proposal={**x,'id':'new-test','number':1,'status':'draft','total':total,'internal_notes':'INTERNAL_COST_MARGIN_SENTINEL_390_30'}
  proposals['new-test']=proposal
  data={'proposal':proposal}
 elif p=='/proposals' and req.method=='GET':
  data=list(proposals.values())
 elif p=='/proposals/new-test' and req.method=='GET':
  proposal=proposals['new-test']
  reads.append((proposal['status'],proposal['total']))
  data={'proposal':proposal,'items':proposal['items']}
 elif req.method not in ('GET','HEAD'):
  raise AssertionError(f'Unexpected mock write: {req.method} {u.path} {p}')
 route.fulfill(json=data or ([] if req.method=='GET' else {}))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 def page(path='/app/crm',viewport=None):
  c=b.new_context(service_workers='block',viewport=viewport)
  c.add_init_script("""sessionStorage.setItem('atr_saas_session',JSON.stringify({access_token:'synthetic-only',expires_at:4102444800}));""")
  c.route('**/mock/**', mock)
  c.route('https://**/*',lambda route:route.abort())
  p=c.new_page()
  p.on("pageerror",lambda e: print("PAGE ERROR",e))
  p.goto(base+path)
  return p
 def configure(p):
  p.get_by_role('heading',name='Gestão da Agência').wait_for()
  assert p.get_by_role('region',name='Visão geral da agência').is_visible()
  assert p.locator('#gestao-agencia').get_by_role('combobox',name='Oportunidade',exact=True).count()==0
  p.get_by_role('button',name='Simular preço').click()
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
 p=page(viewport={'width':1440,'height':1050})
 configure(p)
 assert p.get_by_text('600,00 €',exact=True).first.is_visible()
 assert not p.locator('.agency-legacy').evaluate('(node)=>node.open')
 p.get_by_role('button',name='Visão geral',exact=True).click()
 overview=p.get_by_role('region',name='Desempenho por mês')
 currency_filter=overview.get_by_role('combobox',name='Moeda do gráfico')
 currency_filter.select_option('EUR')
 assert '01/2027' in overview.inner_text() and '02/2027' not in overview.inner_text()
 currency_filter.select_option('BRL')
 assert '02/2027' in overview.inner_text() and '01/2027' not in overview.inner_text()
 currency_filter.select_option('EUR')
 assert p.get_by_role('region',name='Pipeline por etapa').is_visible()
 assert not saved
 screenshot(p,'ATR-Gestao-da-Agencia-desktop')
 p.get_by_role('button',name='Precificação',exact=True).click()
 assert p.get_by_text('600,00 €',exact=True).first.is_visible()
 screenshot(p,'ATR-Precificacao-desktop')
 p.get_by_role('button',name='Revisar proposta em rascunho').click()
 p.get_by_test_id('save-proposal-button').wait_for()
 assert not saved, saved
 p.get_by_test_id('save-proposal-button').click()
 p.wait_for_timeout(750)
 assert len(saved)==1, saved
 x=saved[0]
 assert x['currency']=='EUR' and x['installments']==2 and x['client_id']=='test-client' and x['opportunity_id']=='test-opp' and x['items'][0]['unit_price']==600 and 'margin' not in str(x), x
 print("mock browser: CRM to draft, attachment to registered test client, EUR, two installments, no early POST")
 def validate_preview(p, label):
  p.get_by_test_id('propostas-page').wait_for()
  p.get_by_text('Projeto Teste',exact=True).wait_for()
  assert p.get_by_text('Rascunho',exact=True).count()>0
  p.get_by_test_id('proposal-document-cards').get_by_text('Ações do documento',exact=True).click()
  pdf_button=p.get_by_test_id('proposal-document-cards').locator('button[title="Gerar proposta"]')
  assert pdf_button.count()==1, p.get_by_test_id('proposal-document-cards').inner_text()
  with p.expect_popup() as handle:
   pdf_button.click(timeout=10000)
  popup=handle.value
  popup.get_by_text('Projeto Teste',exact=False).first.wait_for()
  body=popup.locator('body').inner_text()
  assert 'Cliente Teste' in body and '€' in body and '600,00' in body and '300,00' in body, body[:1000]
  assert 'INTERNAL_COST_MARGIN_SENTINEL_390_30' not in popup.content() and 'Margem-alvo' not in body, body[:1000]
  assert reads[-1]==('draft',600), reads
  pdf=popup.pdf(format='A4')
  assert pdf.startswith(b'%PDF') and len(pdf)>1500
  print(f'mock browser: {label} readback draft EUR 600 and A4 preview hides internal notes ({len(pdf)} bytes)')
  popup.close()
 validate_preview(p,'desktop')
 p.close()
 p=page('/app/propostas',{'width':390,'height':844})
 validate_preview(p,'mobile')
 assert len(saved)==1 and len(reads)==2, (len(saved),reads)
 p.close()
 p=page(viewport={'width':390,'height':844})
 configure(p)
 assert p.locator('#gestao-agencia').evaluate('(node)=>node.scrollWidth <= node.clientWidth+1')
 assert p.get_by_text('600,00 €',exact=True).first.is_visible()
 p.get_by_role('button',name='Visão geral',exact=True).click()
 assert p.locator('#gestao-agencia').evaluate('(node)=>node.scrollWidth <= node.clientWidth+1')
 p.get_by_label('Moeda do gráfico').select_option('EUR')
 screenshot(p,'ATR-Gestao-da-Agencia-mobile')
 p.get_by_role('button',name='Precificação',exact=True).click()
 p.get_by_role('button',name='Revisar proposta em rascunho').click()
 p.get_by_test_id('save-proposal-button').wait_for()
 assert len(saved)==1, saved
 print('mock browser: mobile pricing, no horizontal overflow and safe draft handoff')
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
