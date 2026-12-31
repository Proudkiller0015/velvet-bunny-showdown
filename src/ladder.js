'use strict';
/**
 * The bot on the ladder.
 *
 * Challenging is fine, but the button everyone actually reaches for is Battle!,
 * and a challenge does not count for anything. Sitting in the ladder queue fixes
 * both at once: the ordinary Find a random opponent button matches the player
 * against the bot, and because it came through the ladder the result is rated
 * and lands on a real Elo table that /ladder will show.
 *
 * One account per rung, for every format. An account can search several formats
 * at once and play several battles at once, so a rung never needed more than one.
 *
 * And a rung does not sit in any queue. It connects, and waits to be rung: when a
 * player presses Battle! in some format, the server sends the rung that player
 * wants a `|velvetsummon|<format>` line (config/showdown-config.js). Only then is a
 * team built for that format and the search started, and when nobody is waiting
 * any more the server sends `|velvetunsummon|<format>` and the search is dropped.
 * Five bots idling in every queue cost memory for nothing; this costs a socket each.
 */

const WebSocket = require('ws');
const { TeamBuilder } = require('./teambuilder');
const { BattleAI } = require('./ai');
const { BattleState } = require('./battle');
// A finished battle has to stay finished; see forgetBattle() in src/bot.js.
const { forgetBattle, isEndedBattle } = require('./bot');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { logIn } = require('./login');
const { loginOrder } = require('./recycle');

// One queue per difficulty, so each carries its OWN rating. That is the whole
// point: if a single account played at whatever difficulty each opponent asked
// for, its Elo would mean nothing - beating it at easy and at champion would be
// worth exactly the same. Kept to one format by default so the four ratings are
// directly comparable, which also makes them a real measurement of the bots
// against each other.
const { DEFAULT_FORMATS, DEFAULT_DIFFICULTIES, ladderQueues } = require('./ladder-defaults');

// Shared with the server's matchmaking rules, which have to know which accounts
// are bots. See src/queue-names.js for why the names are as short as they are.
const { queueName } = require('./queue-names');

class LadderBot {
	/**
	 * @param {object} options
	 * @param {string} options.url        websocket url
	 * @param {string} options.name       this queue's account name
	 * @param {string} options.format     the format it queues for
	 * @param {TeamBuilder} options.builder  shared with the main bot
	 */
	constructor(options) {
		this.url = options.url;
		this.name = options.name;
		// No fixed format any more: whatever the server rings this rung for.
		this.formats = new Set();       // formats currently being searched
		this.pending = new Set();       // formats a team is being built for
		this.builder = options.builder;
		// Fixed for the life of this queue. Deliberately NOT taken from the
		// player's preference: a rating only means something if the thing being
		// rated played the same way every game.
		this.difficulty = options.difficulty || 'hard';
		this.log = options.log || (() => {});
		this.baseName = options.baseName || 'Velvet Bunny';
		// Every rung wears the bot's face. Like the main account these are guests,
		// so the avatar has to be asked for rather than left to login to apply.
		this.avatar = options.avatar || process.env.PS_BOT_AVATAR || 'bunny.png';
		// Each queue is its own account, so each needs its own proof of identity
		// once the server stops accepting unproven names. One password for all of
		// them is the usual arrangement; PS_LADDER_PASSWORD_<RUNG> overrides it.
		const perRung = process.env[`PS_LADDER_PASSWORD_${String(options.difficulty || '').toUpperCase()}`];
		this.password = options.password || perRung || process.env.PS_LADDER_PASSWORD ||
			process.env.PS_BOT_PASSWORD || '';
		this.battles = new Map();
		this.ended = new Set();

		this.ws = null;
		this.reconnectDelay = 2000;
		// A pause after a game against another rung. The server refuses to pair two
		// bots at all now, so this should never come up; it is kept as a brake in
		// case one ever slips through, because four queues left to play each other
		// filled five battle rooms in six and moved every rating at random.
		this.selfPlayCooldown = Number(process.env.PS_LADDER_SELFPLAY_COOLDOWN || 120000);
		this.stopped = false;
	}

	connect() {
		if (this.stopped) return;
		// Local, and saying so (see src/bot.js connect()).
		this.ws = new WebSocket(this.url, { headers: { 'X-Forwarded-For': '127.0.0.1' } });
		this.ws.on('open', () => { this.reconnectDelay = 2000; });
		this.ws.on('message', d => this.onData(String(d)));
		this.ws.on('error', err => {
			noteQueue(this.name, { connected: false, error: `socket: ${err && err.message ? err.message : err}` });
		});
		this.ws.on('close', () => {
			this.formats.clear();
			this.pending.clear();
			this.ready = false;
			if (this.guestRetry) { clearTimeout(this.guestRetry); this.guestRetry = null; }
			noteQueue(this.name, { connected: false });
			if (this.stopped) return;
			setTimeout(() => this.connect(), this.reconnectDelay);
			this.reconnectDelay = Math.min(this.reconnectDelay * 2, 60000);
		});
	}

	stop() {
		this.stopped = true;
		try { this.ws && this.ws.close(); } catch (e) { /* already gone */ }
	}

	send(line) {
		if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(line);
	}

	onData(frame) {
		const lines = frame.split('\n');
		let roomid = '';
		if (lines[0] && lines[0].startsWith('>')) roomid = lines.shift().slice(1).trim();
		for (const line of lines) {
			if (!line.startsWith('|')) continue;
			const parts = line.slice(1).split('|');
			try { this.onLine(roomid, parts); } catch (e) { this.log(`${this.name}: ${e.message}`); }
		}
	}

	onLine(roomid, parts) {
		switch (parts[0]) {
		case 'challstr':
			void logIn({
				name: this.name,
				password: this.password,
				challstr: `${parts[1]}|${parts[2]}`,
				send: line => this.send(line),
				log: this.log,
			});
			return;
		case 'updateuser':
			if (parts[2] === '1' && !this.ready) {
				this.ready = true;
				// Named now, so the guest retry below has nothing left to do. See there.
				if (this.guestRetry) { clearTimeout(this.guestRetry); this.guestRetry = null; }
				if (this.avatar) this.send(`|/avatar ${this.avatar}`);
				this.log(`${this.name} ready, waiting to be rung`);
				noteQueue(this.name, { connected: true, named: parts[1], error: null, since: new Date().toISOString(), searching: [] });
			} else if (parts[2] !== '1' && !this.ready) {
				/*
				 * Still a guest, which used to be the end of it.
				 *
				 * Nothing closes the socket when a name is refused - the connection
				 * is perfectly healthy, it just belongs to Guest 7 - so the reconnect
				 * on 'close' never fired and the queue sat there, connected and
				 * nameless, until the next deploy. Five of ten queues spent their
				 * entire lives like that.
				 *
				 * So: try again, backing off, rather than wait for a restart.
				 */
				noteQueue(this.name, { connected: false, named: parts[1], error: 'still a guest, retrying login' });
				if (!this.guestRetry) {
					/*
					 * Wait longer, and not in step with everybody else.
					 *
					 * A refused name is not a broken socket. It means the login
					 * server would not sign an assertion just then - and the reason
					 * it would not is almost always that fifteen accounts from one
					 * address asked it inside a minute. Retrying in two seconds
					 * asks the same overloaded thing the same question sooner, and
					 * every refused queue doing it on the same clock turns the
					 * retry into a second burst exactly like the first.
					 *
					 * So: a floor of fifteen seconds, and a random half-minute on
					 * top, which is what breaks the lockstep. Nine queues that all
					 * failed together come back one at a time.
					 */
					const wait = Math.max(15000, this.reconnectDelay) + Math.floor(Math.random() * 30000);
					/*
					 * Only if the name still has not come through.
					 *
					 * Showdown says "you are a guest" to every connection the moment it
					 * opens, before the login has even been tried - so this timer was
					 * armed on every connection, and nothing disarmed it when the name
					 * was accepted a second later. Fifteen to forty-five seconds after
					 * every login, every queue closed its own perfectly good socket,
					 * reconnected, logged in again, rebuilt its team and went back in
					 * the queue: the "queueing for" and "is now a global bot" pair the
					 * live log shows for all fifteen of them, around the clock, with a
					 * login-server request and a fresh parse of the format's usage
					 * statistics each time. A game that happened to start inside the
					 * window had its bot's socket shut under it.
					 */
					this.guestRetry = setTimeout(() => {
						this.guestRetry = null;
						if (this.ready) return;
						try { this.ws.close(); } catch (e) {}
					}, wait);
				}
			}
			return;
		case 'updatesearch': {
			// What the server says we are searching for. No re-queueing: if a player
			// is still waiting once a game starts, the server rings again.
			let data = {};
			try { data = JSON.parse(parts.slice(1).join('|') || '{}'); } catch (e) { return; }
			this.formats = new Set(Array.isArray(data.searching) ? data.searching : []);
			noteQueue(this.name, { searching: [...this.formats] });
			return;
		}
		case 'velvetsummon':
			if (parts[1]) void this.search(parts[1]);
			return;
		case 'velvetunsummon':
			if (parts[1] && this.formats.has(parts[1])) this.send(`|/cancelsearch ${parts[1]}`);
			return;
		}
		if (roomid && roomid.startsWith('battle-')) this.onBattleLine(roomid, parts);
	}

	/**
	 * Build a team for this format and search it. The team is sent immediately
	 * before its /search, so each search carries its own team even when several
	 * formats are being searched at once.
	 */
	async search(format) {
		format = String(format || '').toLowerCase().replace(/[^a-z0-9]/g, '');
		if (this.stopped || !this.ready || !format || this.formats.has(format) || this.pending.has(format)) return;
		this.pending.add(format);
		try {
			let team = 'null';
			if (this.builder.needsTeam(format)) {
				try { await this.builder.prefetch(format); } catch (e) { /* offline */ }
				// Building is synchronous work; give running battles a turn first.
				await new Promise(resolve => setImmediate(resolve));
				team = this.builder.build(format);
			}
			this.send(`|/utm ${team}`);
			this.send(`|/search ${format}`);
			this.formats.add(format);
			this.log(`${this.name} rung for ${format}`);
		} catch (e) {
			this.log(`${this.name}: cannot queue for ${format}: ${e.message}`);
		} finally {
			this.pending.delete(format);
		}
	}

	onBattleLine(roomid, parts) {
		// Over, or gone from the server (deinit/noinit): see isEndedBattle().
		if (isEndedBattle(this, roomid, parts)) return;
		let battle = this.battles.get(roomid);
		if (!battle) {
			battle = { state: new BattleState(roomid), ai: new BattleAI({ difficulty: this.difficulty }), greeted: false };
			battle.state.myName = this.name;
			// The format decides what the bot may assume about the other side: in
			// Random Battle the sets are published, in a built format they are not.
			// It is in the room id: battle-<format>-<number>.
			const format = roomid.split('-')[1] || '';
			battle.ai.setFormat(format);
			const usage = this.builder.usage.get(format);
			if (usage) battle.ai.setUsage(usage);
			else {
				// Not cached (the bots process restarted, or a team came from elsewhere):
				// fetch it, as the lobby bot does, rather than play the battle blind to sets.
				this.builder.prefetch(format)
					.then(() => { const u = this.builder.usage.get(format); if (u) battle.ai.setUsage(u); })
					.catch(() => {});
			}
			this.battles.set(roomid, battle);
		}
		battle.lastSeen = Date.now();
		const { state, ai } = battle;

		switch (parts[0]) {
		case 'player': {
			const id = (parts[2] || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
			const mine = this.name.toLowerCase().replace(/[^a-z0-9]/g, '');
			if (id === mine) { state.myPlayer = parts[1]; break; }
			if (!id) break;
			// Every rung queues the same format, so left alone they would spend all
			// day playing each other on an instance with one shared CPU. Note when
			// the opponent is one of us and back off afterwards, which keeps a queue
			// waiting for real players without burning the box between games.
			const baseId = this.baseName.toLowerCase().replace(/[^a-z0-9]/g, '');
			battle.versusBot = id.startsWith(baseId);
			if (!battle.greeted) {
				battle.greeted = true;
				this.send(`${roomid}|Good luck! Playing on **${ai.difficultyName}**.`);
			}
			break;
		}
		case 'request': {
			const raw = parts.slice(1).join('|');
			if (!raw) return;
			let request;
			try { request = JSON.parse(raw); } catch (e) { return; }
			battle.retries = 0;
			const choice = ai.decide(request, state);
			if (choice) this.send(`${roomid}|/choose ${choice}|${request.rqid || ''}`);
			return;
		}
		case 'error': {
			// 24 Sep 2026: the same guard src/bot.js has. Answering every error
			// with "default" is right for an illegal choice, but when there is
			// nothing left to choose the server refuses "default" too, and the two
			// answered each other as fast as the socket allowed - pinning the one
			// shared CPU. Nothing to choose means stop; otherwise five tries per
			// request, reset when the next request arrives.
			const message = parts.slice(1).join('|');
			if (/nothing to choose|game is over|too late/i.test(message)) return;
			battle.retries = (battle.retries || 0) + 1;
			if (battle.retries > 5) return;
			this.send(`${roomid}|/choose default`);
			return;
		}
		case 'win': case 'tie': {
			const wait = battle.versusBot ? this.selfPlayCooldown : 4000;
			setTimeout(() => {
				this.send(`${roomid}|/leave`);
				forgetBattle(this, roomid);
			}, wait);
			break;
		}
		}
		state.line(parts);
	}
}

/**
 * What the queues are doing, written where something else can read it.
 *
 * The bots run in this process; the HTTP server runs in a socket worker. There
 * is no shared memory between the two, and this host gives no way to read the
 * logs, so "are the bots up?" had no answer short of opening the site and
 * waiting. A small file on the disk they share is the cheapest thing that does
 * answer it.
 *
 * Deliberately boring: names, formats, connected or not, and the last error.
 * Nothing secret - every one of these names is visible to anyone who plays one.
 */
const STATUS_FILE = path.join(process.env.PS_CACHE_DIR || os.tmpdir(), 'velvet-ladder-status.json');
const status = { startedAt: new Date().toISOString(), reason: 'not started yet', queues: {} };

function writeStatus() {
	try {
		fs.mkdirSync(path.dirname(STATUS_FILE), { recursive: true });
		fs.writeFileSync(STATUS_FILE, JSON.stringify(Object.assign({}, status, { updatedAt: new Date().toISOString() }), null, 1));
	} catch (e) {
		// Diagnostics must never be the thing that breaks the ladder.
	}
}

function noteQueue(name, fields) {
	status.queues[name] = Object.assign(status.queues[name] || { name }, fields);
	writeStatus();
}

/** Start one queue for every difficulty, in every laddered format. */
function startLadderBots(options) {
	const base = options.baseName || process.env.PS_BOT_NAME || 'Velvet Bunny';
	const queues = process.env.PS_LADDER === '0' ? [] : ladderQueues(base);
	if (!queues.length) {
		status.reason = process.env.PS_LADDER === '0' ?
			'PS_LADDER=0, so the queues are switched off' :
			'nothing to run: no formats or no difficulties';
		writeStatus();
		return [];
	}
	status.reason = 'starting';
	status.formats = 'any, on demand';
	status.difficulties = [...new Set(queues.map(queue => queue.difficulty))];

	const builder = options.builder || new TeamBuilder();
	const bots = queues.map(queue => new LadderBot({
		url: options.url,
		name: queue.name,
		builder,
		difficulty: queue.difficulty,
		baseName: base,
		log: options.log,
	}));
	/*
	 * One at a time, a few seconds apart.
	 *
	 * Every queue asks Showdown's login server for an assertion the moment its
	 * socket opens, and ten of them opening together is ten requests from one
	 * address inside a second. The first five were answered and the last five
	 * were not, which is exactly the shape the ladder was in: Random Battle up,
	 * RP Random Battle stuck as guests.
	 */
	/*
	 * Far enough apart that the login server will actually answer.
	 *
	 * Four seconds was set when there were ten queues and it was already the fix
	 * for five of them failing. At fifteen it stopped being enough: nine came up
	 * as guests, and a queue with no name is a queue nobody can be matched
	 * against, so most of the ladder was quietly missing.
	 *
	 * Nine seconds means the last queue is up a little over two minutes after
	 * boot, which nobody notices, against a ladder that works.
	 */
	const spacing = Number(process.env.PS_LADDER_LOGIN_SPACING_MS || 9000);
	status.reason = `${bots.length} queue(s) starting, ${spacing}ms apart`;
	// After a restart the ones people were playing come back first, not after two minutes.
	const order = loginOrder(bots.map(bot => bot.name), options.played);
	bots.forEach(bot => {
		noteQueue(bot.name, { difficulty: bot.difficulty, connected: false, error: null, searching: [] });
		const timer = setTimeout(() => bot.connect(), order.indexOf(bot.name) * spacing);
		if (timer.unref) timer.unref();
	});
	writeStatus();
	return bots;
}

module.exports = { LadderBot, startLadderBots, queueName, ladderQueues, DEFAULT_FORMATS, DEFAULT_DIFFICULTIES };
