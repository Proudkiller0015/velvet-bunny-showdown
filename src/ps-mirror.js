'use strict';
/**
 * Showdown's own client files, served from here.
 *
 * Our page loads jQuery, the battle engine, the old client and the dex data from
 * play.pokemonshowdown.com. When their server is down (11 Dec 2026: a 521 for
 * hours) Cloudflare keeps answering with whatever copies each of its edges still
 * holds - so the page loaded from North America while a player in France sat on
 * "Loading client..." forever: one missing script at their edge, and the client
 * never starts.
 *
 * `/pscdn/<path>` answers for `https://play.pokemonshowdown.com/<path>`:
 * - a copy fetched in the last hour is served as it is;
 * - otherwise it is fetched again, kept on disk and served;
 * - when that fails, the last copy on disk, else the snapshot in the repo
 *   (`client-seed/pscdn/`, taken 11 Dec 2026) is served instead.
 * So their files stay current while their server is up, and the page still loads
 * when it is not.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const HOST = process.env.PS_MIRROR_HOST || 'play.pokemonshowdown.com';
const PREFIX = '/pscdn/';
const FRESH_MS = 60 * 60 * 1000;
const MAX_BYTES = 16 * 1024 * 1024;
const CACHE_DIR = process.env.PS_MIRROR_DIR || path.join(__dirname, '..', 'logs', 'pscdn-cache');
const SEED_DIR = path.join(__dirname, '..', 'client-seed', 'pscdn');
const TYPES = {
	'.js': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.png': 'image/png',
	'.gif': 'image/gif',
	'.jpg': 'image/jpeg',
	'.ico': 'image/x-icon',
	'.svg': 'image/svg+xml',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
	'.eot': 'application/vnd.ms-fontobject',
};

/** Their path for one of ours, or null: plain file paths of a known type only. */
function upstreamPath(url) {
	if (!url.startsWith(PREFIX)) return null;
	const rel = decodeURIComponent(url.slice(PREFIX.length).split('?')[0]);
	if (!/^[\w\-./]+$/.test(rel) || rel.includes('..') || rel.startsWith('/')) return null;
	if (!TYPES[path.extname(rel).toLowerCase()]) return null;
	return rel;
}

/**
 * Fetches one file from their server: a Buffer, or null on anything but a 200. `query` is passed on as it came:
 * Cloudflare keeps its copies by the whole address, so `?hash` is what still finds one while their server is down.
 */
function fetchUpstream(rel, query = '', timeoutMs = 10000) {
	return new Promise(resolve => {
		const req = https.get({ host: HOST, path: '/' + rel + query, timeout: timeoutMs, headers: { 'User-Agent': 'velvet-showdown-mirror' } }, res => {
			if (res.statusCode !== 200) {
				res.resume();
				return resolve(null);
			}
			const chunks = [];
			let size = 0;
			res.on('data', c => {
				size += c.length;
				if (size > MAX_BYTES) req.destroy();
				else chunks.push(c);
			});
			res.on('end', () => resolve(size > MAX_BYTES ? null : Buffer.concat(chunks)));
			res.on('error', () => resolve(null));
		});
		req.on('timeout', () => req.destroy());
		req.on('error', () => resolve(null));
	});
}

const pending = new Map();
/** The file to serve for `rel`, refreshing the disk copy when it is over an hour old. */
async function localCopy(rel, query = '') {
	const cached = path.join(CACHE_DIR, rel);
	let age = Infinity;
	try {
		age = Date.now() - fs.statSync(cached).mtimeMs;
	} catch {}
	if (age < FRESH_MS) return cached;
	if (!pending.has(rel)) {
		pending.set(rel, (async () => {
			const body = await fetchUpstream(rel, query);
			if (body) {
				try {
					fs.mkdirSync(path.dirname(cached), { recursive: true });
					const tmp = `${cached}.${process.pid}.tmp`;
					fs.writeFileSync(tmp, body);
					fs.renameSync(tmp, cached);
				} catch {}
			} else if (age !== Infinity) {
				// Their server is down: keep the old copy, and ask again in a minute rather than on every request.
				try {
					const t = new Date(Date.now() - FRESH_MS + 60 * 1000);
					fs.utimesSync(cached, t, t);
				} catch {}
			}
		})().finally(() => pending.delete(rel)));
	}
	await pending.get(rel);
	if (fs.existsSync(cached)) return cached;
	const seed = path.join(SEED_DIR, rel);
	return fs.existsSync(seed) ? seed : null;
}

/** The route: true when the request was one of ours (answered, or being answered). */
function serveMirror(req, res) {
	const rel = upstreamPath(req.url || '');
	if (!rel) return false;
	const q = (req.url || '').indexOf('?');
	const query = q < 0 ? '' : (req.url || '').slice(q).replace(/[^\w?=&.-]/g, '');
	localCopy(rel, query).then(file => {
		if (!file) {
			res.writeHead(502, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
			res.end('Not available right now.');
			return;
		}
		res.writeHead(200, {
			'Content-Type': TYPES[path.extname(rel).toLowerCase()],
			'Cache-Control': 'public, max-age=3600',
			'Access-Control-Allow-Origin': '*',
		});
		if (req.method === 'HEAD') return res.end();
		fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
	}, () => {
		if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
		res.end('');
	});
	return true;
}

module.exports = { serveMirror, upstreamPath, fetchUpstream, PREFIX, CACHE_DIR, SEED_DIR };
