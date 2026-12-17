"""Interview Prep study app - local server.

Serves the app and saves your progress to progress.json in this folder.
Run:  python server.py    then open http://127.0.0.1:8765
"""
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
PROGRESS = os.path.join(ROOT, "progress.json")
FEEDBACK = os.path.join(ROOT, "feedback.json")
PORT = 8765


def read_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return default


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        # always fetch fresh content so new modules show up immediately
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/progress":
            return self.send_json(read_json(PROGRESS, {}))
        if self.path == "/api/feedback":
            return self.send_json(read_json(FEEDBACK, {}))
        return super().do_GET()

    def do_POST(self):
        if self.path != "/api/progress":
            return self.send_json({"error": "not found"}, 404)
        length = int(self.headers.get("Content-Length", 0))
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return self.send_json({"error": "bad json"}, 400)
        tmp = PROGRESS + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        os.replace(tmp, PROGRESS)
        return self.send_json({"ok": True})

    def log_message(self, fmt, *args):
        pass  # keep the console quiet


if __name__ == "__main__":
    import sys
    import webbrowser
    httpd = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)  # bound and listening here
    url = f"http://127.0.0.1:{PORT}"
    print(f"Study app running at {url}  (keep this window open; Ctrl+C to stop)")
    if "--open" in sys.argv:
        webbrowser.open(url)
    httpd.serve_forever()
