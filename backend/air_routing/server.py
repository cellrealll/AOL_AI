"""Local demo only. No emergency navigation service or external network binding."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
from datetime import datetime, timezone
from routing import plan, Config
from demo_data import snapshot

ROOT = Path(__file__).parent
class Handler(BaseHTTPRequestHandler):
    def send(self, status, payload, content_type='application/json; charset=utf-8'):
        raw = payload if isinstance(payload,bytes) else json.dumps(payload,allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',content_type)
        self.send_header('Content-Length',str(len(raw)))
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(raw)
    def do_GET(self):
        if self.path=='/':
            self.send(200,(ROOT/'index.html').read_bytes(),'text/html; charset=utf-8')
        else:
            self.send(404,{'error':'Not found'})
    def do_POST(self):
        if self.path!='/api/evacuation/routes':
            return self.send(404,{'error':'Not found'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0 < size <= 16000: raise ValueError('Invalid body length')
            body=json.loads(self.rfile.read(size))
            if not isinstance(body,dict): raise ValueError('Expected object')
            now=datetime.now(timezone.utc)
            data=snapshot(now,body.get('scenario','normal'))
            cfg=Config(risk_threshold=float(body.get('risk_threshold',.7)),buffer_min=float(body.get('buffer_min',5)),shelter_stay_min=float(body.get('shelter_stay_min',30)),shelter_penalty_min=float(body.get('shelter_penalty_min',20)))
            result=plan(data,body.get('start','U'),body.get('user',{}),cfg,now,body.get('mode','walking'))
            self.send(200,result|{'graph':{'nodes':data['nodes'],'edges':data['edges'],'shelters':data['shelters']}})
        except (ValueError,TypeError,KeyError,AttributeError,OverflowError) as e:
            self.send(400,{'error':str(e)})

if __name__=='__main__':
    print('AIR synthetic routing demo: http://127.0.0.1:8765')
    ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
