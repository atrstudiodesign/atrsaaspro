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
access_allowed=True
access_tenant=None
row_tenant=None
write_permission=True
premium_reads=[]
audit_ai_requests=[]
flow_requests=[]
google_requests=[]
video_requests=[]
finance=True
tenant='pilot-test'
saved=[]
proposals={}
reads=[]
def mock(route):
 req=route.request
 u=urlparse(req.url)
 p=parse_qs(u.query).get('path',[''])[0]
 data=[]
 if u.path.endswith('/auth-profile'):
  data={'id':'test-user','tenant_id':tenant,'tenant_name':'ATR Synthetic','role':role,'name':'Synthetic','effective_permissions':{'crm.read':True,'crm.write':write_permission,'finance.read':finance}}
 elif u.path.endswith('/agency-commercial-audit-ai'):
  assert req.method=='POST' and not u.query and req.post_data_json=={'confirm':True}
  audit_ai_requests.append(req.post_data_json)
  data={'action':{'code':'NO_CLOSE_DATE','title':'Revisar data de fechamento','detail':'Atualize a previsão das oportunidades abertas.'}}
 elif u.path.endswith('/agency-academy-video'):
  assert req.method=='GET' and req.headers.get('authorization')=='Bearer synthetic-only'
  video_requests.append(parse_qs(u.query).get('lesson'))
  route.fulfill(status=200,content_type='video/mp4',body=b'V'*1600)
  return
 elif u.path.endswith('/agency-flow-evidence'):
  assert req.method=='GET' and not u.query and req.headers.get('authorization')=='Bearer synthetic-only'
  flow_requests.append(tenant)
  data={'tenant_id':tenant,'window_days':90,'count_proposals':3,'count_linked_proposals':2,'count_signed_contracts':1,'receipt_access':True,'count_receipts':0}
 elif u.path.endswith('/google-insights') and parse_qs(u.query).get('mode')==['agency-marketing']:
  assert req.method=='GET'
  google_requests.append(parse_qs(u.query).get('month'))
  data={'tenant_id':tenant,'month':'2026-12','sources':{'analytics':{'status':'no_data'},'ads':{'status':'no_data'}}}
 elif u.path.endswith('/agency-access'):
  assert req.method=='GET' and not u.query and req.headers.get('authorization')=='Bearer synthetic-only'
  data={'allowed':access_allowed,'tenant_id':access_tenant or tenant}
  route.fulfill(status=200 if access_allowed else 403,json=data)
  return
 elif p=='/opportunities':
  if parse_qs(u.query).get('agency_view')==['premium']:
   premium_reads.append(p)
  data=[{'id':'test-opp','tenant_id':row_tenant or tenant,'client_id':'test-client','client':'Cliente Teste','title':'Projeto Teste','value':990,'stage':'proposta','expected_close':'2027-01-15'}]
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
 p=page()
 p.get_by_role('heading',name='Gestão da Agência').wait_for()
 selector=p.locator('#gestao-agencia').get_by_role('combobox',name='Oportunidade',exact=True)
 selector.wait_for(timeout=10000)
 assert selector.locator('option[value="test-opp"]').count()==1, p.locator('#gestao-agencia').inner_text()
 selector.select_option('test-opp')
 p.get_by_label('Moeda da oportunidade').select_option('EUR')
 p.get_by_label('Probabilidade base (%)').fill('50')
 chart=p.get_by_test_id('agency-forecast-chart')
 chart.get_by_role('button',name='Otimista:',exact=False).click()
 assert '643,50' in p.get_by_test_id('agency-chart-value').inner_text()
 assert p.get_by_role('combobox',name='Cenário',exact=True).input_value()=='optimistic'
 adjustment=p.get_by_label('Ajuste do cenário (pontos percentuais)')
 adjustment.fill('30')
 assert '792,00' in p.get_by_test_id('agency-chart-value').inner_text()
 assert '792,00' in p.locator('#gestao-agencia').get_by_text('Previsto ponderado:',exact=False).inner_text()
 adjustment.fill('')
 p.get_by_text('Informe um ajuste válido:',exact=False).wait_for()
 p.get_by_role('button',name='Restaurar ajuste do cenário').click()
 assert adjustment.input_value()=='15'
 p.get_by_role('combobox',name='Cenário',exact=True).select_option('base')
 assert '495,00' in p.locator('#gestao-agencia').inner_text()
 for label,value in [('Horas','3'),('Custo por hora','100'),('Terceiros','90'),('Rateio','0'),('Taxas (%)','5'),('Margem-alvo (%)','30')]:
  p.get_by_label(label,exact=True).fill(value)
 breakdown=p.get_by_test_id('agency-price-breakdown')
 assert all(n in breakdown.inner_text() for n in ['600,00','390,00','30,00','180,00'])
 for width in (1440,375):
  p.set_viewport_size({'width':width,'height':900})
  for widget in (chart,breakdown):
   assert widget.evaluate('(e) => e.scrollWidth <= e.clientWidth')
 if os.environ.get('AGENCY_SCREENSHOT_DIR'):
  out=Path(os.environ['AGENCY_SCREENSHOT_DIR'])
  out.mkdir(parents=True,exist_ok=True)
  for width in (375,1440):
   p.set_viewport_size({'width':width,'height':900})
   p.locator('#gestao-agencia').screenshot(path=str(out/f'crm-agencia-{width}.png'))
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
 p=page()
 p.get_by_role('navigation',name='Gestão da Agência').wait_for()
 p.get_by_role('button',name='Auditoria',exact=True).click()
 audit=p.get_by_test_id('agency-operational-audit')
 assert audit.is_visible() and 'Moeda não informada: 1' in audit.inner_text()
 assert 'Cliente Teste' not in audit.inner_text() and 'Recebido não verificado' in audit.inner_text()
 audit.get_by_role('button',name='Revisar pipeline',exact=True).click()
 assert p.locator('#gestao-agencia').is_visible()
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
 p.close()
 role='owner'
 finance=True
 access_allowed=False
 premium_reads.clear()
 p=page('/app/gestao-agencia')
 p.get_by_text('O módulo não está liberado para esta empresa ou perfil.',exact=True).wait_for()
 assert not premium_reads
 p.close()
 access_allowed=True
 access_tenant='other-tenant'
 p=page('/app/gestao-agencia')
 p.get_by_text('Não foi possível confirmar o acesso ao módulo.',exact=True).wait_for()
 assert not premium_reads
 p.close()
 access_tenant=None
 row_tenant='other-tenant'
 p=page('/app/gestao-agencia')
 p.get_by_test_id('agency-premium-page').wait_for()
 assert p.get_by_text('Não foi possível consultar o CRM.',exact=True).is_visible()
 assert not p.get_by_text('Projeto Teste',exact=True).count()
 p.close()
 row_tenant=None
 p=page('/app/gestao-agencia')
 p.get_by_test_id('agency-premium-page').wait_for()
 p.get_by_role('button',name='Auditoria',exact=True).click()
 flow=p.get_by_role('region',name='Trilha comercial verificada')
 assert not flow_requests
 flow.get_by_role('button',name='Verificar vínculos').click()
 flow.get_by_text('Recebimentos vinculados no Asaas',exact=True).wait_for()
 assert flow_requests==['pilot-test']
 ai=p.get_by_role('region',name='Auditoria comercial por IA')
 assert ai.get_by_role('button',name='Gerar recomendação').is_disabled()
 assert not audit_ai_requests
 ai.get_by_label('Autorizo esta consulta').check()
 ai.get_by_role('button',name='Gerar recomendação').click()
 ai.get_by_text('Revisar data de fechamento',exact=True).wait_for()
 assert audit_ai_requests==[{'confirm':True}]
 assert ai.get_by_role('button',name='Gerar recomendação').is_disabled()
 p.get_by_role('button',name='Simuladores',exact=True).click()
 p.locator('#agency-simuladores select').first.select_option(label='Marketing')
 google=p.get_by_role('region',name='Dados do Google Hub')
 assert google.get_by_role('button',name='Consultar dados salvos').is_disabled()
 p.get_by_label('Mês de referência',exact=True).fill('2026-12')
 assert not google_requests
 google.get_by_role('button',name='Consultar dados salvos').click()
 google.get_by_text('Google Analytics 4',exact=True).wait_for()
 assert google_requests==[['2026-12']]
 p.get_by_role('button',name='Academia e Criativos',exact=True).click()
 player=p.locator('#academia-prospeccao')
 assert not video_requests
 player.get_by_role('button',name='Assistir microaula',exact=True).click()
 player.locator('video').wait_for()
 assert video_requests==[['prospeccao']]
 p.close()
 write_permission=False
 p=page('/app/gestao-agencia')
 p.get_by_test_id('agency-premium-page').wait_for()
 p.get_by_label('Oportunidade',exact=True).select_option('test-opp')
 assert p.get_by_text('Seu perfil permite simular, mas não criar propostas.',exact=True).is_visible()
 assert p.get_by_role('button',name='Revisar proposta em rascunho').is_disabled()
 print('mock browser: premium grant, scope mismatch, mixed tenant result discarded, reader cannot start proposal')
 p.close()
 b.close()
