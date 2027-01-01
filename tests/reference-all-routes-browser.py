from playwright.sync_api import sync_playwright
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlparse,parse_qs
import re,os,json
from datetime import datetime,timedelta,timezone
root=Path(__file__).resolve().parents[1];build=root/'frontend'/'build'
class SPA(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.startswith('/app') or self.path in ['/login','/','/planos']: self.path='/index.html'
  super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SPA,directory=build));Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
# Inventory from actual router; fail if a new authenticated route isn't reflected.
app=(root/'frontend'/'src'/'App.js').read_text()
internal=app.split('<Route path="/app"',1)[1].split('<Route path="*"',1)[0]
routes=['/app']+['/app/'+x for x in re.findall(r'<Route path="([^"]+)"',internal)]
assert len(routes)==len(set(routes))==44,routes
tenant='d400a7f3-caa7-49f8-821d-0ead9302612b'
role='owner';admin=True;scope=tenant;profile_id='3137dca3-ea84-4ef8-a78e-f8390800a843';perms={'crm.read':True,'finance.read':True,'projects.read':True,'tasks.read':True,'clients.read':True,'reports.read':True,'services.read':True,'support.read':True,'inventory.read':True,'purchases.read':True,'rentals.read':True,'whatsapp.read':True,'automation.read':True}
writes=[]
chart_fixture=False
module_fixture=False
fixture_now=datetime.now(timezone(timedelta(hours=-3)))
fixture_today=fixture_now.date()
fixture_start=(fixture_today-timedelta(days=30)).isoformat();fixture_end=(fixture_today-timedelta(days=1)).isoformat()
fixture_days=[(fixture_today-timedelta(days=30-i)).isoformat() for i in range(30) if i!=14]
fixture_ga=[{'date':day,'sessions':5+i%8,'views':11+i%12,'users':3+i%4} for i,day in enumerate(fixture_days)]
fixture_gsc=[{'date':day,'clicks':i%5,'impressions':21+i%19,'ctr':(i%5)/(21+i%19),'position':5+i%9} for i,day in enumerate(fixture_days)]
def mock(route):
 req=route.request;u=urlparse(req.url);q=parse_qs(u.query);p=q.get('path',[''])[0]
 if u.path.endswith('/auth-profile'):
  return route.fulfill(status=200,json={'id':profile_id,'tenant_id':scope,'tenant_name':'ATR Studio | teste sem dados','role':role,'name':'Teste isolado','email':'tramposshop@gmail.com' if profile_id.startswith('3137') else 'test@example.invalid','is_super_admin':admin,'tenant':{'id':scope,'name':'ATR Studio | teste sem dados','status':'active','niche_code':'marketing','subscription_status':'active'},'subscription_status':'active','effective_permissions':perms})
 if req.method not in ('GET','HEAD','OPTIONS'):
  writes.append((req.method,p))
  return route.fulfill(status=405,json={'error':'Nenhuma escrita nesta auditoria'})
 if module_fixture and u.path.endswith('/engajar-api'):
  return route.fulfill(status=200,json={'mailboxes':[{'id':'fixture-mailbox','sender':'comercial@example.invalid','sender_name':'QA','inbound_domain':'reply.example.invalid','enabled':False,'daily_limit':10,'dns':{'domain_verified':True,'spf':True,'dkim':True,'dmarc':True},'test_address':'fixture-test@reply.example.invalid'}],'templates':[],'sequences':[],'enrollments':[],'suppression':[],'tasks':[],'attempts':[],'ab':[],'sequence_metrics':[],'capacity':{'global_limit':30,'attempts_today':0,'queued':0,'overdue_tasks':0,'mailboxes':[]},'metrics':{'accepted':3,'delivered':2,'opened':1,'clicked':0,'replied':0,'bounced':0,'opted_out':0,'review':0}})
 if module_fixture and u.path.endswith('/social-studio-api'):
  if q.get('resource',[''])[0]=='posts':return route.fulfill(status=200,json={'posts':[{'id':'fixture-post','title':'Post de teste isolado','scheduled_at':fixture_today.isoformat()+'T15:00:00Z','status':'scheduled','channel':'instagram','format':'post','notes':''}],'usage':[]})
  return route.fulfill(status=200,json={'items':[{'id':'fixture-only','client_name':'Cliente sintético · não real','deliverables':{}}]})
 if module_fixture:
  record={'tenant_id':scope}
  fixture_rows={
   '/clients':[{**record,'id':'fixture-a','name':'Cliente QA A','kind':'company','email':'qa-a@example.invalid','address':{'city':'São Paulo','state':'SP'}},{**record,'id':'fixture-b','name':'Cliente QA B','kind':'person','email':'qa-b@example.invalid'}],
   '/opportunities':[{**record,'id':'fixture-opp','title':'Oportunidade QA','client':'Cliente QA A','stage':'contato','value':100,'currency':'BRL'}],
   '/tickets':[{**record,'id':'fixture-ticket-a','subject':'Chamado QA A','client':'Cliente QA A','status':'aberto','priority':'media','description':'Descrição de teste A','created_at':fixture_today.isoformat()+'T10:00:00Z','sla_hours':24},{**record,'id':'fixture-ticket-b','subject':'Chamado QA B','client':'Cliente QA B','status':'andamento','priority':'alta','description':'Descrição de teste B','created_at':fixture_today.isoformat()+'T10:00:00Z','sla_hours':24}],
   '/ad-accounts':[{**record,'id':'fixture-ad','client_id':'fixture-a','account_name':'Conta QA','platform':'google_ads','status':'active','monthly_budget':123}],
   '/campaigns':[{**record,'id':'fixture-campaign','client_id':'fixture-a','campaign_name':'Campanha QA','campaign_type':'search','status':'draft','daily_budget':15}],
   '/finance':[{**record,'id':'fixture-fin','description':'Registro QA','kind':'receber','amount':100,'status':'pendente','due_date':fixture_today.isoformat(),'category':'Geral'}],
   '/projects':[],'/finance-schedules':[],'/leads':[],'/commercial/proposals':[],'/proposals':[],'/services':[],'/commercial/service-orders':[],'/service-orders':[],'/niches':[],'/growth/seo-sites':[],'/seo-sites':[],'seo-sites':[],'/hosting':[],'/vercel-inventory':[]
  }
  if p in fixture_rows:return route.fulfill(status=200,json=fixture_rows[p])
 if chart_fixture and u.path.endswith('/google-insights'):
  mode=q.get('mode',[''])[0]
  if mode=='targets':return route.fulfill(status=200,json={'target':{'ga4_property':'fixture-ga','gsc_property':'fixture-gsc'}})
  if mode=='diagnostics':return route.fulfill(status=200,json={'connected':True,'sources':{'analytics':{'ready':True},'search_console':{'ready':True}}})
  if mode=='history':
   def snap(source,prop,days,keys):return {'source':source,'property_id':prop,'period_start':fixture_start,'period_end':fixture_end,'synced_at':fixture_now.astimezone(timezone.utc).isoformat(),'metrics':{'status':'ok','daily':days,**{k:sum(r[k] for r in days) for k in keys}}}
   return route.fulfill(status=200,json={'history':[snap('analytics','fixture-ga',fixture_ga,['sessions','views']),snap('search_console','fixture-gsc',fixture_gsc,['clicks','impressions'])]})
 if u.path.endswith('/agency-access'):
  return route.fulfill(status=200 if admin else 403,json={'allowed':admin,'tenant_id':scope})
 if p=='/access' and u.path.endswith('/lead-hunter'):
  return route.fulfill(status=200 if admin else 403,json={'allowed':admin})
 return route.fulfill(status=503,json={'message':'Fonte indisponível na verificação isolada'})
out=Path(os.environ.get('REFERENCE_SCREENSHOTS','/tmp/reference-all-routes'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 browser=pw.chromium.launch(args=['--no-sandbox'])
 def context(width,auth=True):
  c=browser.new_context(service_workers='block',timezone_id='America/Sao_Paulo',viewport={'width':width,'height':930})
  if auth:c.add_init_script("sessionStorage.setItem('atr_saas_session',JSON.stringify({access_token:'synthetic-only',expires_at:4102444800}));")
  if auth:c.add_init_script("sessionStorage.setItem('atr-mr-call-welcome:"+profile_id+":"+scope+":"+role+"','1');")
  c.route('**/mock/**',mock);c.route('**/api/**',mock);c.route('https://**/*',lambda r:r.abort())
  return c
 issues=[]
 for width in (1440,390):
  c=context(width)
  for route in routes:
   p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   try:
    p.goto(base+route)
    p.locator('[data-workspace-design="premium"]').wait_for(timeout=15000)
    p.locator('#workspace-content').wait_for(timeout=10000)
    p.wait_for_timeout(900)
    current=urlparse(p.url).path
    assert current==route,(route,current)
    assert p.locator('#workspace-content').inner_text().strip(),'empty workspace'
    family=p.locator('.app-page').get_attribute('data-module-family')
    assert family in {'overview','commercial','operations','finance','marketing','intelligence','admin','portal'},(route,family)
    assert (route=='/app')==(family=='overview'),(route,family)
    assert p.locator('html').evaluate('(e)=>e.classList.contains("dark")'),(route,'dark theme')
    assert p.locator('[data-musi-layout][data-musi-polish]').count()==1
    assert p.locator('[data-atr-linear]').evaluate('(e)=>getComputedStyle(e).getPropertyValue("--linear-canvas").trim()') .lower()=='#08090a',(route,'canvas token')
    assert p.locator('.app-page').evaluate('(e)=>getComputedStyle(e).getPropertyValue("--module-accent").trim()').startswith('#'),(route,'accent')
    assert p.locator('#workspace-navigation [aria-current="page"],#workspace-navigation [aria-current="location"]').count()<=1,(route,'duplicate selection')
    if route=="/app":
     assert p.locator(".atr-reference-home").count()==1
     assert p.locator(".ref-kpis .ref-kpi").count()==4
     assert p.locator("#workspace-navigation").evaluate("(e)=>getComputedStyle(e).backgroundImage")=="none", (route,"sidebar must be neutral")
     assert p.locator(".app-main").evaluate("(e)=>getComputedStyle(e).backgroundImage")=="none", (route,"dashboard must not inherit green gradient")
     tones=p.locator(".ref-kpis .ref-kpi header span").evaluate_all("(els)=>els.map(e=>getComputedStyle(e).color)")
     assert len(set(tones))==4,(route,"distinct reference module accents")
     assert p.locator(".musi-tiles a").count()>=5
     assert p.locator(".exec-google").count()==0 and p.locator("#central-aquisicao").count()==0
     assert p.locator(".dashboard-taskbar,.atr-ops-workspace-toolbar").count()==0
    assert p.locator('body').evaluate('(e)=>e.scrollWidth<=innerWidth+1'), 'body overflow'
    assert p.locator('#workspace-content').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),'main overflow'
    assert p.get_by_text('Não foi possível carregar esta tela',exact=True).count()==0,'error boundary'
    assert not errors,errors
    if width==1440 or route in ['/app','/app/clientes','/app/projetos','/app/tarefas','/app/engajar','/app/financeiro','/app/portal-cliente','/app/auditor-site']:
     p.screenshot(path=str(out/(route.replace('/','_').strip('_')+'-'+str(width)+'.png')))
    print('PASS',route,width,flush=True)
   except Exception as e:
    issues.append((route,width,str(e)));p.screenshot(path=str(out/('issue-'+route.replace('/','_').strip('_')+'-'+str(width)+'.png')));print('ISSUE',route,width,str(e),flush=True)
   finally:p.close()
  c.close()
 # Verify a custom multi-year interval, invalid dates, and reset on both viewports.
 for width in (1440,390):
  c=context(width);p=c.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
  p.goto(base+'/app?secao=desempenho')
  picker=p.get_by_label('Período do painel executivo');picker.wait_for(timeout=20000)
  picker.select_option('custom')
  p.get_by_label('Data inicial',exact=True).fill('2020-01-01')
  p.get_by_label('Data final',exact=True).fill('2026-12-31')
  p.get_by_role('button',name='Aplicar período').click()
  assert p.locator('.exec-period strong').inner_text()=='01/01/2020 a 31/12/2026'
  p.get_by_label('Data final',exact=True).fill('2019-12-31')
  assert p.get_by_role('button',name='Aplicar período').is_disabled()
  assert p.locator('.exec-period strong').inner_text()=='01/01/2020 a 31/12/2026'
  p.get_by_label('Data final',exact=True).fill('2026-12-31')
  assert p.locator('body').evaluate('(e)=>e.scrollWidth<=innerWidth+1')
  assert not errs,errs
  p.screenshot(path=str(out/f'periodo-personalizado-{width}.png'))
  p.get_by_role('button',name='Limpar filtros').click()
  assert picker.input_value()=='30'
  print('PASS custom period',width,flush=True)
  c.close()
 # Confirm rendered charts with isolated fixtures, including null gaps and reduced-motion.
 chart_fixture=True
 for width in (1440,390):
  c=context(width);p=c.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
  # Keep the chart fixture and browser on the same Brasilia date, even at midnight.
  p.clock.set_fixed_time(fixture_now)
  p.emulate_media(reduced_motion='reduce' if width==390 else 'no-preference')
  p.goto(base+'/app?secao=google');google=p.locator('.exec-google');google.wait_for(timeout=20000)
  ga=google.locator('article[aria-label="Google Analytics 4"]');gsc=google.locator('article[aria-label="Google Search Console"]')
  ga.locator('.recharts-line-curve').first.wait_for(timeout=20000);gsc.locator('.recharts-line-curve').first.wait_for(timeout=20000)
  assert ga.locator('.recharts-line-curve').count()==2
  assert gsc.locator('.recharts-line-curve').count()==2
  assert ga.get_by_text('29 dias reportados',exact=False).count()==2
  assert ga.locator('.exec-google-totals strong').first.inner_text()==str(sum(r['sessions'] for r in fixture_ga))
  assert p.locator('.atr-reference-home,.exec-kpi,#central-aquisicao').count()==0
  if width==390:assert ga.locator('.recharts-surface').first.evaluate('(e)=>getComputedStyle(e).animationName')=='none'
  for view,selector in [('bar','.recharts-rectangle'),('area','.recharts-area-area'),('line','.recharts-line-curve')]:
   google.get_by_label('Visualização dos gráficos Google').select_option(view)
   ga.locator(selector).first.wait_for(timeout=10000)
   assert p.locator('body').evaluate('(e)=>e.scrollWidth<=innerWidth+1')
  assert not errs,errs
  google.screenshot(path=str(out/f'google-fixture-{width}.png'))
  for route,view in [('/app?secao=desempenho','desempenho'),('/app#central-aquisicao','aquisicao'),('/app?secao=visitantes','visitantes'),('/app?secao=pendencias','pendencias'),('/app?secao=acompanhamento','acompanhamento'),('/app?secao=aplicativos','aplicativos'),('/app?secao=areas','areas')]:
   p.goto(base+route);p.locator('[data-operation-screen="'+view+'"]').wait_for(timeout=15000)
   assert p.locator('.atr-reference-home').count()==0
   if view!='aquisicao':assert p.locator('#central-aquisicao').count()==0
   if view=='desempenho':
    p.locator('.exec-kpi').first.wait_for(timeout=15000)
    assert p.locator('.exec-kpi').nth(0).evaluate('(e)=>getComputedStyle(e).borderTopColor')!=p.locator('.exec-kpi').nth(1).evaluate('(e)=>getComputedStyle(e).borderTopColor')
   assert p.locator('body').evaluate('(e)=>e.scrollWidth<=innerWidth+1')
   assert not errs,errs
  p.goto(base+'/app/super-admin#command-center');p.locator('#command-center').wait_for(timeout=15000)
  assert not errs,errs
  c.close()
 chart_fixture=False
 # Open every Engajar and Social Studio view with isolated fixture responses, without submitting actions.
 write_count_before=len(writes)
 module_fixture=True
 for width in (1440,390):
  c=context(width)
  for route,nav_name,tabs in [('/app/engajar','Seções Engajar',11),('/app/social-studio','Seções do Social Studio',5)]:
   p=c.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
   p.goto(base+route);nav=p.get_by_role('navigation',name=nav_name);nav.wait_for(timeout=20000)
   if route.endswith('engajar'):p.locator('.atr-evidence-kpi').first.wait_for(timeout=20000)
   else:p.get_by_text('Cliente sintético · não real',exact=True).first.wait_for(state='attached',timeout=20000)
   bs=nav.get_by_role('button');assert bs.count()==tabs
   for i in range(tabs):
    b=bs.nth(i);b.click();p.wait_for_timeout(350)
    assert b.get_attribute('aria-current')=='page'
    assert b.evaluate('(e)=>getComputedStyle(e).color')=='rgb(255, 255, 255)', (route,i)
    assert p.locator('body').evaluate('(e)=>e.scrollWidth<=innerWidth+1'),(route,i,width)
    assert p.get_by_text('Não foi possível carregar esta tela',exact=True).count()==0,(route,i)
    assert not errs,errs
    if width==1440:p.screenshot(path=str(out/f'{route.rsplit(chr(47),1)[-1]}-tab-{i}-fixture.png'))
   if route.endswith('engajar'):
    nav.get_by_role('button',name='Caixas conectadas').click()
    existing=p.get_by_test_id('engajar-existing-mailboxes');existing.wait_for()
    assert p.get_by_test_id('engajar-new-mailbox').count()==0
    assert existing.get_by_role('button',name='Liberar caixa').is_disabled()
    assert existing.get_by_role('button',name='Copiar endereço de teste').is_enabled()
    existing.get_by_role('button',name='Nova caixa').click()
    form=p.get_by_test_id('engajar-new-mailbox')
    form.get_by_label('E-mail remetente').fill('COMERCIAL@example.invalid')
    assert form.get_by_role('button',name='Conectar e verificar DNS').is_disabled()
    form.get_by_role('button',name='Usar caixa existente').click()
    assert p.get_by_test_id('engajar-new-mailbox').count()==0
    assert len(writes)==write_count_before
   p.close()
  # Populated, non-production workflows. Click only read-only view controls.
  for route,marker in [('/app/clientes','musi-client-master-detail'),('/app/crm','musi-real-funnel'),('/app/atendimento','musi-support-inbox'),('/app/campanhas','musi-campaign-library'),('/app/financeiro','module-overview')]:
   p=c.new_page();errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
   p.goto(base+route);p.get_by_test_id(marker).wait_for(timeout=20000)
   if route.endswith('clientes'):
    p.get_by_role('button',name='Cliente QA B',exact=True).wait_for(timeout=20000)
    p.get_by_role('button',name='Cliente QA B',exact=True).click()
    assert 'qa-b@example.invalid' in p.get_by_role('complementary',name='Ficha do cliente').inner_text()
    p.get_by_test_id('client-fixture-b-more').click()
    p.get_by_role('menuitem',name='Gerar PDF').wait_for()
    assert p.get_by_role('menuitem',name='Compartilhar').count()==1
    p.keyboard.press('Escape')
    p.evaluate('window.scrollTo(0,0)')
    if width==1440:
     assert p.locator('.musi-client-global-filters').bounding_box()['y']<p.get_by_test_id(marker).bounding_box()['y']
     assert abs(p.locator('.musi-client-master-detail>section').bounding_box()['y']-p.locator('.musi-client-detail').bounding_box()['y'])<5
   elif route.endswith('crm'):
    funnel=p.get_by_test_id(marker)
    funnel.get_by_role('button',name='Contato 1').wait_for(timeout=20000)
    assert p.locator('[data-musi-kanban="crm"] [data-musi-stage]').count()==4
    funnel.get_by_role('button',name='Contato 1').click()
    assert p.locator('[data-musi-kanban="crm"] [data-musi-stage]').count()==1
    if width==1440:
     assert p.locator('.musi-deal-card').bounding_box()['width']<360
     assert p.locator('.musi-deal-head').count()==1
    p.get_by_role('navigation',name='Etapas do quadro').get_by_role('button',name='Encerradas').click()
    assert p.locator('[data-musi-kanban="crm"] [data-musi-stage]').count()==2
    p.get_by_role('navigation',name='Etapas do quadro').get_by_role('button',name='Em andamento').click()
    assert p.locator('[data-musi-kanban="crm"] [data-musi-stage]').count()==4
   elif route.endswith('atendimento'):
    p.get_by_role('button',name=re.compile('Chamado QA B')).wait_for(timeout=20000)
    p.get_by_role('button',name=re.compile('Chamado QA B')).click()
    assert p.get_by_text('Descrição de teste B',exact=True).count()==1
    p.get_by_role('button',name='Kanban',exact=True).click()
    assert p.locator('[data-musi-kanban="support"]').count()==1
    p.get_by_role('button',name='Caixa de atendimento',exact=True).click()
   elif route.endswith('campanhas'):
    p.get_by_text('Campanha QA',exact=True).wait_for(timeout=20000)
    p.get_by_role('button',name='Lista',exact=True).click()
    assert p.locator('table').count()>=1
    p.get_by_role('button',name='Cartões',exact=True).click()
   elif route.endswith('financeiro'):
    p.get_by_role('region',name='Composição por vencimento').wait_for(timeout=20000)
    assert p.locator('.musi-inline-analysis').count()==1
    assert p.get_by_role('region',name='Resumo financeiro').count()==1
    if width==1440:
     left=p.get_by_role('region',name='Composição por vencimento').bounding_box()
     right=p.get_by_role('region',name='Resumo financeiro').bounding_box()
     assert left and right and abs(left['y']-right['y'])<6 and right['x']>left['x']
     assert p.locator('#finance-ledger').bounding_box()['y']<1000
   assert p.locator('body').evaluate('(e)=>e.scrollWidth<=innerWidth+1'),(route,width)
   assert not errs,errs
   p.screenshot(path=str(out/f'musi-v2-{route.rsplit(chr(47),1)[-1]}-{width}.png'))
   p.close()
  p=c.new_page();p.goto(base+'/app/integracoes');nav=p.get_by_role('navigation',name='Áreas de integrações');nav.wait_for(timeout=20000)
  assert p.locator('#integracao-mercado-pago').count()==0
  nav.get_by_role('button',name='Configurações da empresa').click()
  p.locator('#integracao-mercado-pago').wait_for()
  assert p.locator('#module-details').count()==0
  nav.get_by_role('button',name='Conexões e provedores').click()
  assert p.locator('#integracao-mercado-pago').count()==0
  p.close()
  p=c.new_page();p.goto(base+'/app/social-studio');p.get_by_test_id('musi-editorial-calendar').wait_for(timeout=20000)
  p.get_by_text('Post de teste isolado',exact=True).wait_for(timeout=20000)
  p.get_by_role('button',name='Próximo mês').click()
  assert p.get_by_text('Post de teste isolado',exact=True).count()==0
  p.get_by_role('button',name='Mês anterior').click()
  p.get_by_text('Post de teste isolado',exact=True).wait_for(timeout=20000)
  p.screenshot(path=str(out/f'musi-v2-calendario-{width}.png'));p.close()
  c.close()
 module_fixture=False
 assert len(writes)==write_count_before,writes[write_count_before:]
 # Route permissions: unauthenticated user, regular member, and a distinct tenant.
 for route in ['/app','/app/engajar','/app/super-admin']:
  c=context(390,False);p=c.new_page();p.goto(base+route);p.wait_for_url('**/login',timeout=15000);c.close()
 admin=False;role='owner';profile_id='user-b';scope='tenant-b';perms={'crm.read':True}
 for route in ['/app/engajar','/app/super-admin','/app/cacador-leads','/app/social-studio','/app/auditor-site','/app/financeiro']:
  c=context(390);p=c.new_page();p.goto(base+route);p.wait_for_url('**/app',timeout=15000);assert p.get_by_role('link',name='Engajar',exact=True).count()==0;c.close()
 # Another super admin, but not authorized Engajar owner.
 admin=True
 c=context(1440);p=c.new_page();p.goto(base+'/app/engajar');p.wait_for_url('**/app',timeout=15000);assert p.get_by_role('link',name='Engajar',exact=True).count()==0;c.close()
 # Client account must redirect to its portal, not commercial or admin screens.
 admin=False;role='client';perms={}
 c=context(390);p=c.new_page();p.goto(base+'/app/crm');p.wait_for_url('**/app/portal-cliente',timeout=15000);p.locator('#workspace-content').wait_for();assert p.get_by_role('link',name='Engajar',exact=True).count()==0;p.screenshot(path=str(out/'cliente-portal-390.png'));c.close();browser.close()
 print('ROUTES:',len(routes),'VIEWPORTS: 2','MODULE TABS:',32,'ISSUES:',issues,flush=True)
 assert not issues,issues
