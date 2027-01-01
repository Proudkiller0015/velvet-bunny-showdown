'use strict';
/**
 * "Allow real players" (the owner, 1 Jan 2027): Battle! waits for a person first, longer while others are looking, then
 * sends a bot. On a local server, with the waits cut to 6 and 18 seconds.  node test/allow-players.test.js
 */
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = Number(process.env.TEST_PORT) || 8797;
const ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(done => setTimeout(done, ms));
const toId = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
let passed = 0, failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (ok) passed++; else failed++; };

class Player {
	constructor(name) {
		this.name = name;
		this.battles = new Map();
		this.told = [];
		this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/showdown/websocket`);
		this.ready = new Promise(done => this.ws.on('message', data => {
			const lines = String(data).split('\n');
			const room = lines[0].startsWith('>') ? lines.shift().slice(1).trim() : '';
			for (const line of lines) {
				const parts = line.slice(1).split('|');
				if (parts[0] === 'challstr') this.send(`/trn ${name},0,`);
				if (parts[0] === 'updateuser' && toId(parts[1]) === toId(name)) done();
				if (parts[0] === 'queryresponse' && parts[1] === 'velvetsearch') this.told.push(JSON.parse(parts.slice(2).join('|')));
				if (room.startsWith('battle-') && parts[0] === 'player' && parts[2] && toId(parts[2]) !== toId(name)) this.battles.set(room, toId(parts[2]));
			}
		}));
	}
	send(line) { this.ws.send(`|${line}`); }
	search(format) { this.told = []; this.battles.clear(); this.at = Date.now(); this.send('/utm null'); this.send(`/search ${format}`); }
	/** Who they got and after how long, or null. */
	async met(ms) {
		while (Date.now() - this.at < ms && !this.battles.size) await sleep(100);
		const [room, who] = [...this.battles][0] || [];
		if (!room) return null;
		const seconds = (Date.now() - this.at) / 1000;
		this.ws.send(`${room}|/forfeit`);
		return { who, seconds };
	}
}

(async () => {
	// Ratings far apart, so the two are no match until one has waited out their time.
	const table = path.join(ROOT, 'node_modules/pokemon-showdown/config/ladders/gen8randombattle.tsv');
	const ours = !fs.existsSync(table);
	// Every run rates these players again on this PC, until the two are too far apart to meet: they start new each time.
	const rated = path.join(path.dirname(table), 'gen9randombattle.tsv');
	const forget = () => { try { fs.writeFileSync(rated, fs.readFileSync(rated, 'utf8').split('\n').filter(l => !/\tWaiter(low|high|plain)\t/.test(l)).join('\n')); } catch (e) { /* no table yet */ } };
	forget();
	if (ours) fs.writeFileSync(table, 'Elo\tUsername\tW\tL\tT\tLast update\r\n1900\tWaiterhigh\t9\t1\t0\tx\r\n');
	const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'velvet-allow-'));
	let log = '';
	const server = spawn(process.execPath, [path.join(ROOT, 'src', 'index.js')], {
		cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
		env: {
			...process.env, PORT: String(PORT), PS_REAL_ACCOUNTS: '0', PS_NO_RP_BOT: '1', PS_LADDER_LOGIN_SPACING_MS: '1000', PS_CACHE_DIR: cache,
			GITHUB_REPO: 'local/none', GITHUB_TOKEN: '', DISCORD_TOKEN: '', PS_PLAYER_WAIT_MS: '6000', PS_PLAYER_WAIT_LONG_MS: '18000',
		},
	});
	server.stdout.on('data', d => { log += d; });
	server.stderr.on('data', d => { log += d; });
	const end = code => {
		server.kill();
		forget();
		if (ours) try { fs.unlinkSync(table); } catch (e) { /* gone */ }
		if (code) console.log(log.split('\n').slice(-15).join('\n'));
		process.exit(code);
	};
	try {
		for (let i = 0, up = false; i < 120 && !up; i++) {
			up = await new Promise(done => { const s = net.connect(PORT, '127.0.0.1', () => { s.destroy(); done(true); }); s.on('error', () => done(false)); });
			if (!up) await sleep(500);
		}
		const low = new Player('Waiterlow'), high = new Player('Waiterhigh'), plain = new Player('Waiterplain');
		await Promise.all([low.ready, high.ready, plain.ready]);
		await sleep(9000); // the five bots logging in
		const format = 'gen9randombattle';

		plain.search(format);
		let got = await plain.met(20000);
		check(got && /^bunny/.test(got.who) && got.seconds < 5, `box off: a bot straight away (${JSON.stringify(got)})`);

		low.send('/allowplayers on quiet');
		low.search(format);
		got = await low.met(25000);
		check(got && /^bunny/.test(got.who) && got.seconds >= 6 && got.seconds < 13, `nobody else: a bot after the wait (${JSON.stringify(got)})`);
		check(low.told.length && low.told[0].looking === 0 && low.told[0].online === 2 && low.told[0].left > 3000, `told how long and how many (${JSON.stringify(low.told[0])})`);
		check(low.told.every(t => t.format === format), 'for that format');

		high.send('/allowplayers on quiet');
		low.search(format);
		await sleep(1500);
		high.search(format);
		got = await low.met(5000);
		check(got && got.who === 'waiterhigh', `two who are looking get each other (${JSON.stringify(got)})`);
		await sleep(1500);

		// 900 points apart: the wait goes on past its time while the other is looking, and then they meet all the same.
		low.search('gen8randombattle');
		await sleep(2500);
		check(!low.battles.size, 'alone so far');
		high.search('gen8randombattle');
		await sleep(1800);
		const apart = !low.battles.size;
		got = await low.met(17000);
		check(apart && got && got.who === 'waiterhigh' && got.seconds >= 6, `far apart: each other after the wait, no bot (${JSON.stringify(got)})`);
		check(low.told.some(t => t.looking === 1 && t.left > 6000), 'and the wait was longer while another was looking');

		low.send('/allowplayers off quiet');
		await sleep(6000); // a bot is rung for the same player once in 15 seconds
		low.search(format);
		got = await low.met(20000);
		check(got && /^bunny/.test(got.who) && got.seconds < 5, `box off again: a bot straight away (${JSON.stringify(got)})`);
	} catch (e) { check(false, e.stack); }
	console.log(`\n${passed} passed, ${failed} failed`);
	end(failed ? 1 : 0);
})();
