"""Browser contract integration with a mock ACE-Step server. Fixture only, NOT model generation."""
import io, json, os, shutil, subprocess, threading, wave, math, struct, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
payloads=[]
buf=io.BytesIO()
with wave.open(buf,'wb') as w:
    w.setparams((2,2,44100,0,'NONE','not compressed'))
    # Deterministic test fixture; not AI-generated music.
    w.writeframes(b''.join(struct.pack('<hh',*(int(6000*math.sin(i*2*math.pi*220/44100)),)*2) for i in range(44100*2)))
wav=buf.getvalue()
class FakeAce(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def reply(self,data):
        self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(json.dumps(dict(code=200,error=None,data=data)).encode())
    def do_GET(self):
        if self.path=='/health': self.reply(dict(status='ok',service='ACE-Step API'))
        elif self.path=='/v1/models': self.reply(dict(default_model='test-fixture-model'))
        elif self.path.startswith('/v1/audio?'):
            self.send_response(200);self.send_header('Content-Type','audio/wav');self.end_headers();self.wfile.write(wav)
        else: self.send_error(404)
    def do_POST(self):
        p=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        if self.path=='/release_task':
            payloads.append(p);self.reply(dict(task_id='test-job'))
        elif self.path=='/query_result':
            self.reply([dict(task_id='test-job',status=1,result=json.dumps([dict(file='/v1/audio?path=%2Ftmp%2Ftest.wav',dit_model='test-fixture-model',metas=dict(bpm=142,keyscale='D minor'))]))])
        else: self.send_error(404)
server=ThreadingHTTPServer(('127.0.0.1',0),FakeAce)
threading.Thread(target=server.serve_forever,daemon=True).start()
proc=subprocess.Popen(['node','scripts/local-studio.mjs'],env={**os.environ,'ACESTEP_API_PORT':str(server.server_port),'STUDIO_PORT':'8789'})
try:
    time.sleep(1)
    # Test the real local server/proxy over HTTP before the optional browser step.
    base='http://127.0.0.1:8789'
    def call(path,data=None):
        req=urllib.request.Request(base+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
        with urllib.request.urlopen(req,timeout=5) as r:return r.read()
    assert b'V4.0' in call('/')
    assert json.loads(call('/ace/health'))['data']['status']=='ok'
    task=json.loads(call('/ace/release_task',dict(task_type='text2music',prompt='test',lyrics='[Instrumental]',audio_duration=30,audio_format='wav',batch_size=1)))['data']['task_id']
    result=json.loads(call('/ace/query_result',dict(task_id_list=[task])))
    assert result['data'][0]['status']==1
    assert call('/ace/v1/audio?path=%2Ftmp%2Ftest.wav')==wav
    print('PASS: local bridge health, submit, poll and WAV download (mock ACE-Step fixture)')
    if os.getenv('BRIDGE_ONLY')=='1': raise SystemExit(0)
    payloads.clear()
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),args=['--no-sandbox'])
        page=b.new_page(viewport={'width':390,'height':844},accept_downloads=True)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.goto('http://127.0.0.1:8789',wait_until='networkidle')
        page.locator('button[data-nav=create]').click()
        page.locator('#ace-connection summary').click()
        page.get_by_role('button',name='測試連線').click()
        page.wait_for_function("document.querySelector('#ace-status').textContent.includes('API 已連線')")
        page.locator('#ace-title').fill('Open model test')
        page.locator('#ace-prompt').fill('An evolving jazz waltz, unexpected harmony and solo saxophone')
        page.locator('#ace-duration').fill('30')
        page.get_by_role('button',name='生成原創音樂').click()
        page.get_by_role('button',name='收錄曲庫').wait_for(timeout=12000)
        assert payloads and 'bpm' not in payloads[0] and 'key_scale' not in payloads[0]
        assert page.locator('#ace-takes audio').count()==1
        page.get_by_role('button',name='收錄曲庫').click()
        page.get_by_role('button',name='已收錄').wait_for(timeout=15000)
        page.locator('button[data-nav=library]').click()
        assert 'Open model test' in page.locator('#view').inner_text()
        page.reload(wait_until='networkidle')
        page.locator('button[data-nav=library]').click()
        assert 'Open model test' in page.locator('#view').inner_text()
        assert not errors, errors
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        b.close()
    print('PASS: mobile layout, real API contract via mock bridge, audio download, QC + IndexedDB/localStorage save across reload')
finally:
    proc.terminate();proc.wait(timeout=5);server.shutdown()
