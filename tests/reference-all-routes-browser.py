from playwright.sync_api import sync_playwright
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlparse,parse_qs
import re,os,json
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
def mock(route):
 req=route.request;u=urlparse(req.url);q=parse_qs(u.query);p=q.get('path',[''])[0]
 if u.path.endswith('/auth-profile'):
  return route.fulfill(status=200,json={'id':profile_id,'tenant_id':scope,'tenant_name':'ATR Studio | teste sem dados','role':role,'name':'Teste isolado','email':'tramposshop@gmail.com' if profile_id.startswith('3137') else 'test@example.invalid','is_super_admin':admin,'tenant':{'id':scope,'name':'ATR Studio | teste sem dados','status':'active','niche_code':'marketing','subscription_status':'active'},'subscription_status':'active','effective_permissions':perms})
 if req.method not in ('GET','HEAD','OPTIONS'):
  writes.append((req.method,p))
  return route.fulfill(status=405,json={'error':'Nenhuma escrita nesta auditoria'})
 if u.path.endswith('/agency-access'):
  return route.fulfill(status=200 if admin else 403,json={'allowed':admin,'tenant_id':scope})
 if p=='/access' and u.path.endswith('/lead-hunter'):
  return route.fulfill(status=200 if admin else 403,json={'allowed':admin})
 return route.fulfill(status=503,json={'message':'Fonte indisponível na verificação isolada'})
out=Path(os.environ.get('REFERENCE_SCREENSHOTS','/tmp/reference-all-routes'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 browser=pw.chromium.launch(args=['--no-sandbox'])
 def context(width,auth=True):
  c=browser.new_context(service_workers='block',viewport={'width':width,'height':930})
  if auth:c.add_init_script("sessionStorage.setItem('atr_saas_session',JSON.stringify({access_token:'synthetic-only',expires_at:4102444800}));")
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
 print('ROUTES:',len(routes),'VIEWPORTS: 2','ISSUES:',issues,flush=True)
 assert not issues,issues
