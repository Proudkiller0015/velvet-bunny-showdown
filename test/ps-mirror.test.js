'use strict';
// node test/ps-mirror.test.js - the /pscdn/ mirror of Showdown's client files (src/ps-mirror.js).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

async function withMirror(env, fn) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pscdn-'));
	Object.assign(process.env, { PS_MIRROR_DIR: dir }, env);
	delete require.cache[require.resolve('../src/ps-mirror')];
	const { serveMirror } = require('../src/ps-mirror');
	const server = http.createServer((req, res) => { if (!serveMirror(req, res)) { res.writeHead(404); res.end(); } });
	await new Promise(r => server.listen(0, '127.0.0.1', r));
	const get = u => new Promise(r => http.get(`http://127.0.0.1:${server.address().port}${u}`, res => {
		const c = []; res.on('data', d => c.push(d)); res.on('end', () => r({ status: res.statusCode, type: res.headers['content-type'], body: Buffer.concat(c) }));
	}));
	try { await fn(get, dir); } finally { server.close(); delete process.env.PS_MIRROR_HOST; }
}

(async () => {
	// Their server unreachable: the snapshot in the repo answers.
	await withMirror({ PS_MIRROR_HOST: 'unreachable.invalid' }, async (get, dir) => {
		const r = await get('/pscdn/js/oldclient/client.js?cb7d0108');
		assert.strictEqual(r.status, 200);
		assert.match(r.type, /javascript/);
		assert.ok(r.body.length > 10000, 'seed body');
		const seed = fs.readFileSync(path.join(__dirname, '..', 'client-seed', 'pscdn', 'js', 'oldclient', 'client.js'));
		assert.ok(seed.equals(r.body), 'serves the seed copy');
		assert.strictEqual((await get('/pscdn/js/not-there.js')).status, 502);
		console.log('ok - snapshot served while their server is unreachable; unknown file 502');
	});
	// Refused paths never reach their server.
	await withMirror({ PS_MIRROR_HOST: 'unreachable.invalid' }, async get => {
		for (const u of ['/pscdn/../package.json', '/pscdn/%2e%2e/src/ps-mirror.js', '/pscdn/js/x.php', '/pscdn//etc/passwd', '/pscdnx/js/a.js']) {
			assert.strictEqual((await get(u)).status, 404, u);
		}
		console.log('ok - traversal, .php and odd paths are not ours (404)');
	});
	// Live: fetched with its ?hash (Cloudflare's key), kept on disk.
	await withMirror({}, async (get, dir) => {
		const r = await get('/pscdn/js/lib/backbone.js?8a8d8296');
		if (r.status === 200) {
			assert.ok(fs.existsSync(path.join(dir, 'js', 'lib', 'backbone.js')), 'kept on disk');
			console.log('ok - live fetch with its hash, kept on disk');
		} else {
			console.log(`skip - live fetch answered ${r.status} (their server/cache)`);
		}
	});
	console.log('all ok');
})().catch(e => { console.error(e); process.exit(1); });
