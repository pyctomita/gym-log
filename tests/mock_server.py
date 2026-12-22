# GitHub contents API のまねをするテスト用サーバー(アプリ本体も配信する)
import base64, hashlib, http.server, json, sys, os, urllib.parse, datetime
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
today = datetime.date.today().isoformat()
state = {"md": "---\nauthor: gym-log\n---\n# ジム記録\n\n| 日付 | 時刻 | 種目 | 重量kg | 回数 |\n| --- | --- | --- | ---: | ---: |\n| [[2026-12-18]] | 20:00 | ベンチプレス | 57.5 | 10 |\n",
         "puts": 0, "conflicts_left": 1}
sha = lambda: hashlib.sha1(state["md"].encode()).hexdigest()
TEST = f"""<script>
localStorage.setItem('gym.api', JSON.stringify(location.origin));
localStorage.setItem('gym.cfg', JSON.stringify({{token:'x',repo:'t/r',path:'07_dashboards/ジム記録.md',step:2.5,ex:['ベンチプレス','スクワット']}}));
const a={{date:'{today}',time:'19:30',ex:'ベンチプレス',w:60,r:10}}, b={{date:'{today}',time:'19:33',ex:'ベンチプレス',w:62.5,r:8}};
localStorage.setItem('gym.queue', JSON.stringify([{{type:'add',set:a}},{{type:'add',set:b}},{{type:'add',set:{{...a,time:'19:40',ex:'スクワット'}}}},{{type:'del',set:{{...a,time:'19:40',ex:'スクワット'}}}}]));
location.replace('/index.html');
</script>"""
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=APP, **k)
    def log_message(s, *a): pass
    def send_json(s, code, obj):
        b = json.dumps(obj).encode(); s.send_response(code); s.send_header("Content-Type", "application/json")
        s.send_header("Content-Length", str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_GET(s):
        p = urllib.parse.urlparse(s.path)
        if p.path == "/test.html":
            b = TEST.encode(); s.send_response(200); s.send_header("Content-Type", "text/html; charset=utf-8"); s.end_headers(); s.wfile.write(b); return
        if p.path.startswith("/repos/t/r/contents/"):
            assert s.headers["Authorization"] == "Bearer x"
            return s.send_json(200, {"content": base64.encodebytes(state["md"].encode()).decode(), "sha": sha()})
        return super().do_GET()
    def do_PUT(s):
        body = json.loads(s.rfile.read(int(s.headers["Content-Length"])))
        path = urllib.parse.unquote(urllib.parse.urlparse(s.path).path)
        assert path == "/repos/t/r/contents/07_dashboards/ジム記録.md", path
        if state["conflicts_left"]:
            state["conflicts_left"] -= 1
            state["md"] += f"| [[2026-12-19]] | 07:00 | スクワット | 80 | 5 |\n"   # 別の端末が先に書いた想定
            return s.send_json(409, {"message": "conflict"})
        if body.get("sha") != sha(): return s.send_json(409, {"message": "sha mismatch"})
        state["md"] = base64.b64decode(body["content"]).decode(); state["puts"] += 1
        open(os.path.join(os.path.dirname(__file__), "result.md"), "w", encoding="utf-8").write(state["md"])
        return s.send_json(200, {"content": {"sha": sha()}})
http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
