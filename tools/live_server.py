"""Local-only, token-protected Faster Whisper worker. Audio lives in memory."""
import argparse, io, json, os, secrets, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN = secrets.token_hex(16)
LOCK = threading.Lock()
MODEL = None
LIMIT = 2_000_000

class Handler(BaseHTTPRequestHandler):
    def respond(self, code, payload):
        data = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(code)
        origin = self.headers.get('Origin', '')
        if origin.startswith('chrome-extension://'):
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers(); self.wfile.write(data)
    def authorized(self):
        return secrets.compare_digest(self.headers.get('X-SoundMod-Token', ''), TOKEN)
    def do_OPTIONS(self):
        origin = self.headers.get('Origin', '')
        if not origin.startswith('chrome-extension://'):
            self.send_error(403); return
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', origin)
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'X-SoundMod-Token, Content-Type')
        self.end_headers()
    def do_GET(self):
        if not self.authorized(): self.respond(403, {'error':'token'}); return
        self.respond(200 if self.path=='/health' else 404, {'ready': MODEL is not None})
    def do_POST(self):
        if not self.authorized(): self.respond(403, {'error':'token'}); return
        if self.path != '/transcribe': self.respond(404, {}); return
        try: size = int(self.headers.get('Content-Length', '0'))
        except ValueError: size = 0
        if not 0 < size <= LIMIT: self.respond(413, {'error':'size'}); return
        if not LOCK.acquire(blocking=False): self.respond(429, {'error':'busy'}); return
        try:
            raw = self.rfile.read(size)
            segments, _ = MODEL.transcribe(io.BytesIO(raw), word_timestamps=True, beam_size=3, vad_filter=False, condition_on_previous_text=False)
            words = [{'text':w.word.strip(),'start':w.start,'end':w.end} for s in segments for w in (s.words or []) if w.word.strip() and w.start is not None and w.end is not None and w.end>w.start and w.probability>=.35]
            self.respond(200, {'words':words})
        except Exception as exc:
            self.respond(500, {'error':str(exc)})
        finally: LOCK.release()

def main():
    global MODEL
    parser=argparse.ArgumentParser(); parser.add_argument('--model',default='base'); parser.add_argument('--device',choices=['cpu','cuda'],default='cpu'); args=parser.parse_args()
    from faster_whisper import WhisperModel
    print('Loading model; first launch downloads weights.', flush=True)
    MODEL=WhisperModel(args.model,device=args.device,compute_type='int8' if args.device=='cpu' else 'float16',cpu_threads=max(1,min(4,(os.cpu_count() or 2)//2)))
    print('SoundMod token:',TOKEN,flush=True)
    print('Listening on 127.0.0.1:8765. Ctrl+C to stop.',flush=True)
    ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
if __name__=='__main__': main()
