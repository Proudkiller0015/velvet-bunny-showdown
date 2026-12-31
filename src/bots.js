'use strict';
/**
 * The bots, in a process of their own.
 *
 * Started by src/index.js once the server is listening, and restarted by it
 * whenever this exits. Everything that plays lives here: the lobby bot, the RP
 * guide and its encounter opponents, and the ladder rungs, all sharing one team
 * builder.
 *
 * Why a separate process: the team builder loads each generation's dex mod the
 * first time a format from it is played, and V8 never gives that back. With
 * every tier on the ladder, one sitting through ~125 different formats walked
 * the heap up to the 200MB cap and the process died of it - and when this code
 * ran inside the wrapper, the wrapper dying took the battle server with it.
 * Here, a crash costs the bots a reconnect and nothing else.
 *
 * And so it rarely comes to a crash: when the memory gets high (src/recycle.js)
 * and nobody is in a battle, searching, or being challenged by one of these,
 * the process exits on purpose and comes back fresh. Nobody is mid-anything
 * when that happens, so nobody notices.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.PORT) || 8000;
const HOST = '127.0.0.1';
const url = `ws://${HOST}:${PORT}/showdown/websocket`;

const CHECK_MS = Number(process.env.PS_BOTS_CHECK_MS || 30000);
// How often it looks whether this is the moment to start fresh (src/recycle.js has the rules).
const WATCH_MS = Number(process.env.PS_BOTS_WATCH_MS || 2000);

/** The container's anon memory in MB, or null where there is no Linux control group. */
function containerAnonMB() {
	try {
		const file = process.env.PS_BOTS_CGROUP_STAT || '/sys/fs/cgroup/memory.stat';
		const found = /^anon (\d+)$/m.exec(fs.readFileSync(file, 'utf8'));
		return found ? Number(found[1]) / 1048576 : null;
	} catch (e) {
		return null;
	}
}

// If the wrapper goes, so do we: an orphan holding the bot names would lock the
// next boot's bots out of their own accounts.
process.on('disconnect', () => process.exit(0));

const players = [];   // every bot that can be in a battle
const difficultyFor = new Map();

const { ShowdownBot, expireIdleBattles } = require('./bot');
const aiDex = require('./ai-dex');
const { tidy } = require('./tidy');
const { due, HEAP_MB } = require('./recycle');
const bot = new ShowdownBot({ url, difficultyFor });
bot.connect();
players.push(bot);

let guide = null;
if (process.env.PS_NO_RP_BOT !== '1') {
	const { RpGuide } = require('./rp-bot');
	guide = new RpGuide({ url, builder: bot.builder });
	guide.connect();
	players.push(guide);
}

const { describeBrain } = require('./brain');
console.log(`[bots] ${describeBrain()}`);

// When each bot last played, kept over a restart: whoever was just being played logs in first.
const playedFile = path.join(process.env.PS_CACHE_DIR || os.tmpdir(), 'velvet-bots-played.json');
let played = {};
try { played = JSON.parse(fs.readFileSync(playedFile, 'utf8')) || {}; } catch (e) {}

const { startLadderBots } = require('./ladder');
const ladder = startLadderBots({
	url,
	baseName: bot.name,
	builder: bot.builder,
	difficulty: bot.defaultDifficulty,
	difficultyFor,
	played,
	log: (...a) => console.log('[ladder]', ...a),
});
players.push(...ladder);
console.log(`[bots] ${ladder.length} ladder queue(s) starting`);

/** What would be interrupted by a restart right now, or '' if nothing. */
function busyWith() {
	const battles = players.reduce((n, p) => n + (p.battles ? p.battles.size : 0), 0);
	if (battles) return `${battles} battle(s)`;
	const searching = ladder.reduce((n, q) => n + (q.formats ? q.formats.size : 0) + (q.pending ? q.pending.size : 0), 0);
	if (searching) return `${searching} search(es)`;
	if (guide && guide.live.size) return `${guide.live.size} RP encounter(s)`;
	return '';
}

const statusFile = path.join(process.env.PS_CACHE_DIR || os.tmpdir(), 'velvet-bots.json');
let recycling = false;
let quietSince = null;   // since when nobody has been playing
let partnerChecks = 0;
let hadPartner = false;   // this process has loaded the Partner section, and let it go

function check() {
	const memory = process.memoryUsage();
	// 24 Sep 2026: a battle that went silent without a deinit would otherwise
	// count as "busy" forever and hold the recycle off; see expireIdleBattles().
	for (const p of players) {
		if (!p.battles) continue;
		const dropped = expireIdleBattles(p);
		if (dropped) console.log(`[bots] ${p.name}: dropped ${dropped} battle(s) idle for over 30 minutes`);
	}
	const busy = busyWith();
	// The Partner section's Pokemon, once its last battle is a minute old: a rematch finds them still here.
	const on = players.flatMap(p => [...(p.battles ? p.battles.keys() : [])].map(room => room.split('-')[1]));
	const playing = on.filter(aiDex.isPartner);
	partnerChecks = aiDex.partnerIdle(playing) ? partnerChecks + 1 : 0;
	if (partnerChecks > 2) {
		aiDex.forgetPartner(bot.builder, playing, on.filter(format => !aiDex.isPartner(format)));
		hadPartner = true;
		console.log('[bots] no Partner battle left: their Pokemon are let go');
	}
	try {
		fs.mkdirSync(path.dirname(statusFile), { recursive: true });
		fs.writeFileSync(statusFile, JSON.stringify({
			pid: process.pid,
			uptimeSeconds: Math.round(process.uptime()),
			heapLimit: require('v8').getHeapStatistics().heap_size_limit,
			nodeOptions: process.env.NODE_OPTIONS || '',
			rss: memory.rss,
			heapUsed: memory.heapUsed,
			heapTotal: memory.heapTotal,
			external: memory.external,
			recycleMB: HEAP_MB,
			busy,
			at: new Date().toISOString(),
		}));
	} catch (e) {
		// Diagnostics must never be the thing that breaks the bots.
	}
}

/** Start fresh when it is time to (src/recycle.js). Looks often: between two games there are only seconds. */
function watch() {
	if (recycling) return;
	const now = Date.now();
	for (const p of players) if (p.battles && p.battles.size) played[p.name] = now;
	if (busyWith()) { quietSince = null; return; }
	quietSince = quietSince || now;
	const { heapUsed, rss } = process.memoryUsage();
	const why = due({
		anon: containerAnonMB(), heap: heapUsed / 1048576, rss: rss / 1048576, uptime: process.uptime(),
		quiet: (now - quietSince) / 1000, afterPartner: hadPartner && !aiDex.knowsPartner(),
	});
	if (!why) return;
	recycling = true;
	console.log(`[bots] ${why} and nobody is playing: restarting fresh`);
	try { fs.writeFileSync(playedFile, JSON.stringify(played)); } catch (e) {}
	for (const p of players) {
		try { if (p.ws) p.ws.close(); } catch (e) {}
	}
	// A moment for the closes to reach the server, then go.
	setTimeout(() => process.exit(0), 500);
}
check();
setInterval(check, CHECK_MS);
setInterval(watch, WATCH_MS);

/*
 * Garbage goes while there is little of it (src/tidy.js): what loading leaves behind, a team's 30 MB once
 * the team is sent, and in a long battle what the turns add up to. Unasked, the heap grew to 165 MB in a
 * Partner battle of which 120 were in use, and the process keeps most of what it once had.
 */
const { build } = bot.builder;
bot.builder.build = function (...args) {
	setImmediate(tidy);
	return build.apply(this, args);
};
setInterval(tidy, 5000);
