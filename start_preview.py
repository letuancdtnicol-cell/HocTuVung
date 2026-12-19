"""Run on Windows to preview the app on an iPhone on the same Wi-Fi."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import functools
import os
import socket

os.chdir(Path(__file__).resolve().parent)
port = 8765
print("Mo tren iPhone cung Wi-Fi. Thu mot dia chi ben duoi:")
try:
    addresses = sorted({item[4][0] for item in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)})
    for address in addresses:
        if not address.startswith("127."):
            print(f"  http://{address}:{port}/")
except OSError:
    pass
print(f"  http://localhost:{port}/ (tren may tinh)")
print("Giu cua so nay mo khi thu. Ctrl+C de dung.")
print("Ban thu HTTP can may tinh dang chay; dung HTTPS de cai PWA ngoai tuyen.")
handler = functools.partial(SimpleHTTPRequestHandler, directory=str(Path.cwd()))
try:
    ThreadingHTTPServer(("", port), handler).serve_forever()
except KeyboardInterrupt:
    print("\nDa dung.")
