'use strict';
/**
 * The bots start fresh between two games when the box runs full (src/recycle.js, src/bots.js), and never
 * during one.  node test/recycle.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { WebSocketServer } = require('ws');
const { due, loginOrder } = require('../src/recycle');

const at = { anon: 300, heap: 90, rss: 200, uptime: 4000, quiet: 5 };
const is = (change, wanted, why) => assert.strictEqual(!!due({ ...at, ...change }), wanted, why);
is({}, false, 'an ordinary moment');
is({ anon: 425 }, true, 'nearly full: the first moment without a battle');
is({ anon: 500, quiet: null }, false, 'never while somebody plays');
is({ anon: 500, uptime: 100 }, false, 'not right after a start');
is({ anon: 500, rss: 160 }, false, 'the bots hold nothing they could give back');
is({ anon: 395 }, false, 'getting full: not between two games');
is({ anon: 395, quiet: 61 }, true, 'but after a quiet minute');
is({ anon: 372, quiet: 61 }, false);
is({ anon: 372, quiet: 61, afterPartner: true }, true, 'Partner Pokemon let go');
is({ anon: null, heap: 160 }, false);
is({ anon: null, heap: 160, quiet: 61 }, true, 'the heap rule works without a control group');
assert.deepStrictEqual(loginOrder(['a', 'b', 'c', 'd'], { c: 5, d: 9 }), ['d', 'c', 'a', 'b']);
assert.deepStrictEqual(loginOrder(['a', 'b'], undefined), ['a', 'b']);

// The real process, with a stand-in server and a box that says it is full.
(async () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'velvet-recycle-'));
	const stat = path.join(dir, 'memory.stat');
	const anon = mb => fs.writeFileSync(stat, `anon ${mb * 1048576}\nfile 0\n`);
	const run = (mb, seconds) => new Promise(resolve => {
		anon(mb);
		const server = new WebSocketServer({ port: 0, host: '127.0.0.1' }, () => {
			let log = '';
			const bots = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'bots.js')], {
				env: {
					...process.env, PORT: String(server.address().port), PS_CACHE_DIR: dir, PS_BOTS_CGROUP_STAT: stat, PS_NO_RP_BOT: '1',
					PS_BOTS_PRESSURE_MIN_UPTIME_S: '3', PS_BOTS_PRESSURE_MIN_RSS_MB: '1', PS_BOTS_WATCH_MS: '300',
				},
				stdio: ['ignore', 'pipe', 'pipe'],
			});
			const timer = setTimeout(() => bots.kill(), seconds * 1000);
			for (const out of [bots.stdout, bots.stderr]) out.on('data', d => { log += d; });
			bots.on('exit', code => { clearTimeout(timer); server.close(); for (const c of server.clients) c.terminate(); resolve({ code, log }); });
		});
	});
	const [full, fine] = [await run(430, 40), await run(300, 12)];
	assert.strictEqual(full.code, 0, `a clean exit, which src/index.js starts again: ${full.log.slice(-600)}`);
	assert(/container at 430MB .*restarting fresh/.test(full.log), full.log.slice(-600));
	assert(!/restarting fresh/.test(fine.log) && fine.code !== 0, 'and it stays when there is room');
	fs.rmSync(dir, { recursive: true, force: true });
	console.log('recycle: all checks passed');
	process.exit(0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
