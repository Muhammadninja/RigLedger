const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve('dist');
const feedback = import('../server/feedback.mjs').then(module => module.createHandler());
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
http.createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/api/feedback') {
        try {
            const chunks = []; let bytes = 0;
            for await (const chunk of request) {
                bytes += chunk.length;
                if (bytes > 12000) { response.writeHead(413, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Message is too long.' })); return; }
                chunks.push(chunk);
            }
            const data = Buffer.concat(chunks);
            const result = await (await feedback)(new Request(`http://127.0.0.1:8094${request.url}`, { method: request.method, headers: request.headers, body: data.length ? data : undefined }));
            response.writeHead(result.status, Object.fromEntries(result.headers));
            response.end(Buffer.from(await result.arrayBuffer()));
        } catch { response.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Feedback is unavailable.' })); }
        return;
    }
    let file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep) && file !== root) { response.writeHead(403).end(); return; }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(root, 'index.html');
    response.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(response);
}).listen(8094, '127.0.0.1', () => console.log('RigLedger preview: http://127.0.0.1:8094'));
