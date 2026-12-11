'use strict';
/**
 * Names while Showdown's login server is down (src/login-watch.js).
 *
 * Boots the server with PS_LOGIN_FORCE_DOWN=1 and checks, over the real socket
 * and the real HTTP relay: any name can be taken; a staff name taken that way
 * gets no rank; the bot's name is refused; a forged token is refused; a token
 * made for one connection does not work on another.
 *
 *   node test/login-fallback.test.js
 */
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = Number(process.env.TEST_PORT) || 8793;
const root = path.join(__dirname, '..');
let failures = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function post(body) {
	return new Promise((resolve, reject) => {
		const data = new URLSearchParams(body).toString();
		const req = http.request({ host: '127.0.0.1', port: PORT, path: '/~~velvetbunny/action.php', method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(data) } }, res => {
			let out = ''; res.on('data', c => { out += c; }); res.on('end', () => resolve(out));
		});
		req.on('error', reject); req.end(data);
	});
}
function getJson(p) {
	return new Promise((resolve, reject) => {
		http.get({ host: '127.0.0.1', port: PORT, path: p }, res => {
			let out = ''; res.on('data', c => { out += c; }); res.on('end', () => { try { resolve(JSON.parse(out)); } catch (e) { reject(e); } });
		}).on('error', reject);
	});
}

/** A connection: its challstr, and every line it was sent. */
function connect() {
	return new Promise((resolve, reject) => {
		const ws = new WebSocket(`ws://127.0.0.1:${PORT}/showdown/websocket`);
		const c = { ws, lines: [], challstr: null };
		ws.on('message', m => {
			for (const line of String(m).split('\n')) {
				c.lines.push(line);
				if (line.startsWith('|challstr|')) { c.challstr = line.slice(10); resolve(c); }
			}
		});
		ws.on('error', reject);
	});
}
async function waitFor(c, test, ms = 8000) {
	const end = Date.now() + ms;
	while (Date.now() < end) {
		const hit = c.lines.find(test);
		if (hit) return hit;
		await sleep(100);
	}
	return null;
}

(async () => {
	const env = { ...process.env, PORT: String(PORT), PS_LOGIN_FORCE_DOWN: '1', PS_ADMINS: 'Unseen Face', PS_OWNERS: 'SlimeQueenSamantha' };
	delete env.GITHUB_TOKEN; delete env.DISCORD_TOKEN;
	const server = spawn(process.execPath, [path.join(root, 'src', 'index.js')], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
	let log = '';
	server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
	try {
		let up = false;
		for (let i = 0; i < 180 && !up; i++) { await sleep(1000); try { await getJson('/velvet/health.json'); up = true; } catch (e) { /* booting */ } }
		check(up, 'server boots');
		const health = await getJson('/velvet/health.json');
		check(health.loginServer && health.loginServer.down === true, `health shows the login server down (${JSON.stringify(health.loginServer)})`);

		// 1. A staff name, taken without proof: works, no rank.
		const a = await connect();
		const tok = await post({ act: 'getassertion', userid: 'unseenface', challstr: a.challstr });
		check(tok.startsWith('velvetnologin,unseenface;'), `relay hands out a name token (${tok.slice(0, 30)}...)`);
		a.ws.send(`|/trn Unseen Face,0,${tok}`);
		const named = await waitFor(a, l => l.startsWith('|updateuser|') && /Unseen Face/.test(l));
		check(!!named, `takes the name Unseen Face (${named})`);
		await sleep(6000); // the rank pass runs on a timer
		a.ws.send('|/cmd userdetails unseenface');
		const details = await waitFor(a, l => l.includes('|queryresponse|userdetails|'));
		const group = details && JSON.parse(details.split('|userdetails|')[1]).group;
		check(group === ' ' || group === undefined, `no rank for a name taken without proof (group "${group}")`);
		check(!a.lines.some(l => l.startsWith('|updateuser|') && /\|~|@|&/.test(l.split('|')[2] || '') && /Unseen Face/.test(l)), 'never shown with a staff symbol');

		// 2. The bot's name is refused.
		const b = await connect();
		const botTok = await post({ act: 'getassertion', userid: 'velvetbunny', challstr: b.challstr });
		b.ws.send(`|/trn Velvet Bunny,0,${botTok}`);
		check(!!(await waitFor(b, l => l.startsWith('|nametaken|'))), "the bot's name is refused");

		// 3. A token for one name does not work for another, and a forged one is refused.
		const cTok = await post({ act: 'getassertion', userid: 'someoneelse', challstr: b.challstr });
		const c = await connect();
		c.ws.send(`|/trn Some Player,0,${cTok}`);
		check(!!(await waitFor(c, l => l.startsWith('|nametaken|'))), "another name's token is refused");
		const d = await connect();
		d.ws.send('|/trn Some Player,0,velvetnologin,someplayer;' + '0'.repeat(64));
		check(!!(await waitFor(d, l => l.startsWith('|nametaken|'))), 'a forged token is refused');
		const e = await connect();
		const eTok = await post({ act: 'getassertion', userid: 'someplayer', challstr: e.challstr });
		e.ws.send(`|/trn Some Player,0,${eTok}`);
		check(!!(await waitFor(e, l => l.startsWith('|updateuser|') && /Some Player/.test(l))), 'a plain name works with its own token');
		// The real client's request did not carry the challstr the way the socket had it (11 Dec).
		const f = await connect();
		const fTok = await post({ act: 'getassertion', userid: 'clientstyle', challstr: 'something else entirely' });
		f.ws.send(`|/trn Client Style,0,${fTok}`);
		check(!!(await waitFor(f, l => l.startsWith('|updateuser|') && /Client Style/.test(l))), "a token works whatever challstr the client sent");
		f.ws.close();
		for (const x of [a, b, c, d, e]) x.ws.close();
	} catch (e) {
		check(false, `crashed: ${e.stack}`);
	} finally {
		server.kill();
	}
	if (failures) console.log(log.split('\n').filter(l => /login|error|Error/i.test(l)).slice(-15).join('\n'));
	console.log(failures ? `${failures} failure(s)` : 'all ok');
	process.exit(failures ? 1 : 0);
})();
