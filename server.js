/* Optional helper: node server.js  ->  http://localhost:3000
   Serves the pages and forwards /ttms/* to the TSMS server (same-origin, avoids CORS / mixed-content).
   If you open the pages straight from the file system (file://) app.js calls http://web.fc.utm.my directly instead. */
const http = require("http"), fs = require("fs"), path = require("path"), { URL } = require("url");
const TARGET = new URL(process.env.TTMS_TARGET || "http://web.fc.utm.my");
const PORT = process.env.PORT || 3000;
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
http.createServer((req, res) => {
  if (req.url.startsWith("/ttms/")) {
    const up = http.request({ hostname: TARGET.hostname, port: TARGET.port || 80, path: req.url, method: req.method,
      headers: { ...req.headers, host: TARGET.host } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on("error", e => { res.writeHead(502); res.end("Cannot reach TSMS server: " + e.message); });
    return req.pipe(up);
  }
  const p = req.url.split("?")[0];
  const file = path.join(__dirname, p === "/" ? "login.html" : p);
  if (!file.startsWith(__dirname)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" }); res.end(data);
  });
}).listen(PORT, () => console.log("FC TimeLens running at http://localhost:" + PORT));
