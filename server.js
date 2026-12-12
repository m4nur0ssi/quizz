'use strict';
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const PUBLIC_FILES = new Set(['index.html', 'style.css', 'quiz-config.js', 'questions-data.js',
    'script.js', 'lobby.js', 'game.js', 'quiz-utils.js', 'reliability.js', 'apple-touch-icon.png']);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
    '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2' };
function isPublic(relative) {
    return PUBLIC_FILES.has(relative) || /^theme_[a-z0-9]+\.(png|jpg|svg)$/.test(relative) ||
        /^vendor\/lib-(core|id|db|qr)\.js$/.test(relative);
}
function createServer({ root = __dirname, tls } = {}) {
    const base = fs.realpathSync(root);
    const handler = async (req, res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer');
        if (!['GET', 'HEAD'].includes(req.method)) {
            res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return;
        }
        let requested;
        try { requested = decodeURIComponent(req.url.split('?')[0]); }
        catch { res.writeHead(400); res.end('Chemin invalide'); return; }
        const relative = requested === '/' ? 'index.html' : requested.slice(1);
        if (!requested.startsWith('/') || !isPublic(relative)) { res.writeHead(404); res.end('Fichier introuvable'); return; }
        try {
            const real = await fs.promises.realpath(path.join(base, relative));
            if (!real.startsWith(base + path.sep)) { res.writeHead(403); res.end(); return; }
            const stat = await fs.promises.stat(real);
            if (!stat.isFile()) { res.writeHead(404); res.end(); return; }
            res.writeHead(200, { 'Content-Type': MIME[path.extname(real).toLowerCase()] || 'application/octet-stream',
                'Content-Length': stat.size, 'Cache-Control': 'no-cache' });
            if (req.method === 'HEAD') { res.end(); return; }
            const stream = fs.createReadStream(real);
            stream.on('error', () => res.destroy());
            stream.pipe(res);
        } catch (error) { res.writeHead(error.code === 'ENOENT' ? 404 : 500); res.end('Fichier indisponible'); }
    };
    return tls ? https.createServer(tls, handler) : http.createServer(handler);
}
if (require.main === module) {
    const port = Number(process.env.PORT || 3000);
    const host = process.env.HOST || '127.0.0.1';
    if (!Number.isInteger(port) || port < 0 || port > 65535) { console.error('PORT doit être un entier entre 0 et 65535.'); process.exit(1); }
    try {
        let tls;
        if (process.env.TLS_CERT || process.env.TLS_KEY) {
            if (!process.env.TLS_CERT || !process.env.TLS_KEY) throw new Error('TLS_CERT et TLS_KEY sont requis ensemble.');
            tls = { cert: fs.readFileSync(process.env.TLS_CERT), key: fs.readFileSync(process.env.TLS_KEY) };
        }
        const server = createServer({ tls });
        server.on('error', error => {
            console.error(error.code === 'EADDRINUSE' ? `Port ${port} déjà occupé. Essayez PORT=${port + 1} npm start.` : `Démarrage impossible : ${error.message}`);
            process.exitCode = 1;
        });
        server.listen(port, host, () => {
            const protocol = tls ? 'https' : 'http', actualPort = server.address().port;
            console.log(`Serveur prêt : ${protocol}://${host}:${actualPort}`);
            if (host === '0.0.0.0') {
                Object.values(os.networkInterfaces()).flat().filter(n => n.family === 'IPv4' && !n.internal)
                    .forEach(n => console.log(`Téléphones : ${protocol}://${n.address}:${actualPort}`));
                if (!tls) console.log('Micro sur téléphone : utilisez Validation hôte/Arcade, ou un certificat HTTPS approuvé sur chaque appareil.');
            }
        });
    } catch (error) { console.error(`Démarrage impossible : ${error.message}`); process.exitCode = 1; }
}
module.exports = { createServer, isPublic };
