import functools, http.server, socketserver, threading, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path('/workspace/web-tools/kbo-fa-repo'); PORT = 8797
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
handler.log_message = lambda *a, **k: None
socketserver.TCPServer.allow_reuse_address = True
httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, name in ((768, 900, 'tablet'), (1024, 800, 'mid')):
        pg = b.new_context(viewport={"width": w, "height": h}).new_page()
        pg.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle")
        pg.wait_for_timeout(400)
        pg.click("#toggle-nego")
        pg.wait_for_timeout(300)
        ov = pg.evaluate("""() => ({vw: document.documentElement.clientWidth,
            docW: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
            drawerTop: document.querySelector('#drawer').getBoundingClientRect().top,
            togglesTop: document.querySelector('.board-toggles').getBoundingClientRect().top,
            gradesTop: document.querySelector('.cell-grades').getBoundingClientRect().top})""")
        print(name, ov)
        pg.screenshot(path=f"/workspace/check-{name}.png", full_page=False)
    b.close()
httpd.shutdown()
