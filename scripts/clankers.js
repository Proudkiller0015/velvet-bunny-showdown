'use strict';
/**
 * The Clankers: draft-league bots that play a coach's roster (owner, 27 Nov 2026).
 *
 *   node scripts/clankers.js [wss://velvet-bunny-showdown.onrender.com/showdown/websocket]
 *
 * Clankstalker plays Gloomstalker's roster, magnabot plays Magna swing's. Each one:
 *  - knows who challenged it: the Showdown name a coach linked in the draft (rp-bot/data/draft.json,
 *    re-read on every challenge, so roster changes and trades show up without a restart);
 *  - preps against that coach: picks its 6 of 12 and its coverage against their roster, and reads
 *    their past RP Draft replays for the exact sets they brought (inputlog teams);
 *  - at team preview, sizes up their six (offence vs bulk) and picks how patiently it plays;
 *  - fears coverage: any move the foe can learn that hits its active Pokemon 4x counts as a
 *    move the foe may have (ai.cfg.fearCoverage);
 *  - gives every coach one game, saves the replay, and posts it in #draft-replays.
 */

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
process.chdir(ROOT);

const { Teams, TeamValidator, Dex } = require('pokemon-showdown');
const { ShowdownBot } = require('../src/bot');
const assembler = require('../src/team-assembler');

const URL = process.argv[2] || 'wss://velvet-bunny-showdown.onrender.com/showdown/websocket';
const RP = path.join(ROOT, '..', 'rp-bot');
const DRAFT = path.join(RP, 'data', 'draft.json');
const STATE = path.join(RP, 'data', 'clankers.json');
const REPLAYS = path.join(ROOT, 'data', 'replays');
const FORMAT = 'gen9rpdraft';
const OWNER_COACH = '475765697633583114';

const CLANKERS = [
	// They took over Gloomstalker's and Magna swing's seats (the owner, 28 Nov 2026): the seat ids in draft.json.
	{ name: 'Clankstalker', coach: 'clankstalker' },
	{ name: 'magnabot', coach: 'magnabot' },
];
/** Finished games the RP bot submits for them (it owns draft.json): one file per replay. */
const QUEUE = path.join(RP, 'data', 'clanker-queue');

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const readJSON = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; } };
const league = () => readJSON(DRAFT, { coaches: {}, sales: [] });
/** What a coach has now (same rule as rp-bot's league.roster: bought and not dropped). */
const roster = (d, coachId) => d.sales.filter(s => s.winner === coachId && !s.dropped).map(s => s.pokemon);
const coachOf = (d, showdownName) => {
	const id = toID(showdownName);
	const hit = Object.entries(d.coaches).find(([, c]) => toID(c.showdown) === id);
	return hit ? { id: hit[0], ...hit[1] } : null;
};
const state = () => readJSON(STATE, { played: {} });
/** One game per coach in the season, and one more in the playoffs (Bo1) if they meet there. */
const playedKey = (bot, d, coach) => `${toID(bot)}:${coach ? coach.id : ''}${d.playoffs ? ':playoff' : ''}`;
const saveState = s => fs.writeFileSync(STATE, JSON.stringify(s, null, 2) + '\n');

let dex = null;
const rpDex = () => dex || (dex = require('../src/rp-dex')());

/** The sets a Showdown user brought in their past RP Draft games on our server (from the inputlog). */
function scoutSets(showdownName) {
	const id = toID(showdownName);
	const out = {};
	let files = [];
	try { files = fs.readdirSync(REPLAYS).filter(f => f.includes('rpdraft')); } catch (e) { return out; }
	for (const f of files) {
		const r = readJSON(path.join(REPLAYS, f), null);
		if (!r || !r.inputlog) continue;
		for (const line of String(r.inputlog).split('\n')) {
			const m = /^>player (p\d) (\{.*\})$/.exec(line);
			if (!m) continue;
			let p;
			try { p = JSON.parse(m[2]); } catch (e) { continue; }
			if (toID(p.name) !== id || !p.team) continue;
			const team = Teams.unpack(p.team) || [];
			for (const set of team) {
				const key = toID(Dex.species.get(set.species).baseSpecies || set.species);
				(out[key] = out[key] || []).push({ moves: set.moves, item: set.item, ability: set.ability, evs: set.evs, nature: set.nature, at: r.uploadtime || 0 });
			}
		}
	}
	return out;
}

/** Six of the coach's roster, sets and coverage aimed at the challenger's roster. Legal, at most one Mega. */
function prepTeam(mine, theirs) {
	const d = rpDex();
	const v = TeamValidator.get(FORMAT);
	const threats = theirs.map(n => ({ name: n }));
	let best = null;
	for (let tries = 0; tries < 6; tries++) {
		let pool = mine.slice();
		const megas = pool.filter(n => /-Mega/.test(n));
		if (megas.length > 1) {
			const keep = megas[Math.floor(Math.random() * megas.length)];
			pool = pool.filter(n => !/-Mega/.test(n) || n === keep);
		}
		const team = assembler.assemble(d, pool.map(s => ({ species: s })), { threats, size: 6 });
		if (!team || team.length < Math.min(6, pool.length)) continue;
		const problems = v.validateTeam(team.map(s => ({ ...s })));
		if (!problems) return team;
		best = best || { team, problems };
	}
	if (best) console.log('[clankers] team problems:', best.problems.slice(0, 4));
	return best ? best.team : null;
}

/**
 * A gross read of their six at team preview: how much of it is offence (fast or hard-hitting)
 * against bulk (HP x defences). Offence in front of us -> switch more, respect their hits;
 * bulk in front of us -> stay in, hit hard, set up.
 */
function readPreview(species) {
	let off = 0, bulk = 0;
	for (const name of species) {
		const s = Dex.species.get(name);
		if (!s.exists) continue;
		const b = s.baseStats;
		const o = Math.max(b.atk, b.spa) + b.spe * 0.8;
		const k = b.hp * (b.def + b.spd) / 200;
		if (o / 1.8 > k / 1.1) off++; else bulk++;
	}
	const share = off / Math.max(1, off + bulk);
	if (share >= 0.67) return { label: 'hyper offense', switchMargin: 15, line: `${Math.round(share * 100)}% offense. Playing it safe: respecting every hit.` };
	if (share <= 0.34) return { label: 'bulk', switchMargin: 45, line: `${Math.round(share * 100)}% offense, the rest walls. Staying in and breaking you.` };
	return { label: 'balance', switchMargin: 25, line: `${Math.round(share * 100)}% offense. Balanced. Calculating.` };
}

class Clanker extends ShowdownBot {
	constructor(spec) {
		super({ url: URL, name: spec.name, difficulty: 'stockfish', avatar: 'bunny.png', homeRoom: 'lobby', log: (...a) => console.log(`[${spec.name}]`, ...a) });
		this.spec = spec;
		this.foeFor = new Map();   // roomid -> challenger info
		this.pending = new Map();  // userid -> challenger info (until the battle room opens)
	}

	greeting() { return `🤖 ${this.name} online. Prepped for you.`; }
	farewell(winner) { return winner && toID(winner) === toID(this.name) ? 'Clank clank. GG.' : 'GG. Recalibrating.'; }

	// No lobby panel: this is not the house bot.
	publishLobbyPanel() {}

	/*
	 * A restart can leave the old connection holding the name for a while, and the server refuses an
	 * unregistered name that is in use (|nametaken|): so any connection still unnamed after 30 s, or
	 * refused, starts over, until the old one is gone.
	 */
	connect() {
		this.named = false;
		super.connect();
		const ws = this.ws;
		ws.on('open', () => setTimeout(() => {
			if (!this.named && this.ws === ws && ws.readyState === 1) { this.log('still not logged in after 30 s, reconnecting'); ws.close(); }
		}, 30000));
	}

	onLine(roomid, parts, raw) {
		if (parts[0] === 'updateuser' && parts[2] === '1') this.named = true;
		if (parts[0] === 'nametaken') this.log('name refused:', (parts[2] || '').slice(0, 120));
		return super.onLine(roomid, parts, raw);
	}

	/** Over the public socket a name needs a login-server token (unregistered names: api/getassertion). */
	login(challstr1, challstr2) {
		const challstr = `${challstr1}|${challstr2}`;
		const body = new URLSearchParams({ act: 'getassertion', userid: toID(this.name), challstr });
		fetch('https://play.pokemonshowdown.com/api/getassertion', { method: 'POST', body, signal: AbortSignal.timeout(15000) })
			.then(r => r.text())
			.then(token => this.send(`|/trn ${this.name},0,${token.trim()}`))
			.catch(e => { this.log('assertion failed, reconnecting:', e.message); if (this.ws) this.ws.close(); });
	}

	async acceptChallenge(user, formatId) {
		if (toID(formatId) !== FORMAT) {
			this.pm(user, `I only play [Gen 9] RP Draft.`);
			this.send(`|/reject ${user}`);
			return;
		}
		const d = league();
		const coach = coachOf(d, user);
		const mine = roster(d, this.spec.coach);
		if (coach && coach.id === this.spec.coach) {
			this.pm(user, `I am you, but better. No mirror matches.`);
			this.send(`|/reject ${user}`);
			return;
		}
		const s = state();
		const key = playedKey(this.name, d, coach);
		if (coach && s.played[key]) {
			this.pm(user, `One shot each, and you've had yours: ${s.played[key].url || 'already played'}.`);
			this.send(`|/reject ${user}`);
			return;
		}
		if ([...this.foeFor.values(), ...this.pending.values()].some(f => f.userid === toID(user))) {
			this.pm(user, `We're already playing.`);
			this.send(`|/reject ${user}`);
			return;
		}
		const theirs = coach ? roster(d, coach.id) : [];
		const team = prepTeam(mine, theirs);
		if (!team) throw new Error('no legal team from my roster');
		this.pending.set(toID(user), { userid: toID(user), name: user, coach, scouted: scoutSets(user), theirs });
		this.log(`${user} (${coach ? coach.name : 'not a coach'}) - bringing ${team.map(t => t.species).join(', ')}`);
		this.send(`|/utm ${Teams.pack(team)}`);
		this.send(`|/accept ${user}`);
		if (!coach) this.pm(user, `You're not a draft coach, so this one's practice and doesn't count.`);
	}

	onBattleLine(roomid, parts, raw) {
		const fresh = !this.battles.has(roomid);
		super.onBattleLine(roomid, parts, raw);
		const battle = this.battles.get(roomid);
		if (!battle) return;
		if (fresh && !battle.clanked) {
			battle.clanked = true;
			battle.ai.setDifficulty('stockfish', { fearCoverage: true });
		}
		const kind = parts[0];
		if (kind === 'player' && parts[2] && toID(parts[2]) !== toID(this.name)) {
			const info = this.pending.get(toID(parts[2]));
			if (info) { this.pending.delete(info.userid); this.foeFor.set(roomid, info); battle.ai.scouted = info.scouted; }
		}
		if (kind === 'teampreview' && !battle.previewRead) {
			battle.previewRead = true;
			setTimeout(() => this.analysePreview(roomid), 300);
		}
		if (kind === 'win' || kind === 'tie') this.finish(roomid, kind === 'win' ? parts[1] : null);
	}

	/** Challenges another seat (the clankers' own game against each other: neither would ever ask first). */
	challenge(target) {
		const d = league();
		const coach = coachOf(d, target);
		if (coach && state().played[playedKey(this.name, d, coach)]) return this.log(`already played ${target}`);
		const theirs = coach ? roster(d, coach.id) : [];
		const team = prepTeam(roster(d, this.spec.coach), theirs);
		if (!team) return this.log('no legal team from my roster');
		this.pending.set(toID(target), { userid: toID(target), name: target, coach, scouted: scoutSets(target), theirs });
		this.log(`challenging ${target} - bringing ${team.map(t => t.species).join(', ')}`);
		this.send(`|/utm ${Teams.pack(team)}`);
		this.send(`|/challenge ${target}, ${FORMAT}`);
	}

	analysePreview(roomid) {
		const battle = this.battles.get(roomid);
		if (!battle) return;
		const st = battle.state;
		const theirs = (st.preview && st.preview[st.theirPlayer]) || [];
		if (!theirs.length) return;
		const read = readPreview(theirs.map(t => t.species));
		battle.ai.cfg = { ...battle.ai.cfg, switchMargin: read.switchMargin };
		battle.style = read.label;
		this.send(`${roomid}|🤖 Analysis: ${read.line}`);
	}

	finish(roomid, winner) {
		const info = this.foeFor.get(roomid);
		if (!info || info.done) return;
		info.done = true;
		this.send(`${roomid}|/savereplay`);
		// (a hidden battle's room carries a password after its number - battle-gen9rpdraft-4-<password> - and the
		// replay doesn't, so only format and number are matched)
		const id = (/^battle-(\w+-\d+)/.exec(roomid) || [, roomid.replace(/^battle-/, '')])[1];
		const record = url => {
			if (info.coach) {
				const s = state();
				s.played[playedKey(this.name, league(), info.coach)] = { url, winner, at: Date.now(), coach: info.coach.name };
				saveState(s);
			}
			postReplay(this.name, info, url, winner);
			this.foeFor.delete(roomid);
		};
		// The replay id is the room's name plus the server's boot suffix; it is read off the server's answer.
		const timeout = setTimeout(() => { this.replayWaiters.delete(id); record(null); }, 20000);
		this.replayWaiters = this.replayWaiters || new Map();
		this.replayWaiters.set(id, rid => { clearTimeout(timeout); record(`https://velvet-bunny-showdown.onrender.com/replay/${rid}`); });
	}

	onData(data) {
		if (this.replayWaiters && this.replayWaiters.size) {
			for (const [id, done] of this.replayWaiters) {
				const m = new RegExp(`replay/(${id}-[a-z0-9]+)`).exec(data);
				if (m) { this.replayWaiters.delete(id); done(m[1]); }
			}
		}
		return super.onData(data);
	}
}

/** Hands a coach's game to the RP bot, which submits it like !submit (standings, doc, #draft-replays). */
function postReplay(botName, info, url, winner) {
	const who = info.coach ? info.coach.name : `${info.name} (practice)`;
	console.log('[clankers]', `${botName} vs ${who}: ${winner ? `${winner} wins` : 'tie'}${url ? ` ${url}` : ''}`);
	if (!info.coach) return;
	if (!url) return console.log('[clankers] no replay link, so nothing to submit: submit it by hand');
	fs.mkdirSync(QUEUE, { recursive: true });
	const id = url.split('/').pop();
	fs.writeFileSync(path.join(QUEUE, `${id}.json`), JSON.stringify({ url, bot: botName, coach: info.coach.id, at: Date.now() }));
}

module.exports = { prepTeam, readPreview, scoutSets, roster, league };

if (require.main === module) {
	const bots = CLANKERS.map(spec => new Clanker(spec));
	for (const bot of bots) bot.connect();
	// rp-bot/data/clanker-challenge.json { from, to } makes one clanker challenge the other once both are online.
	const TRIGGER = path.join(RP, 'data', 'clanker-challenge.json');
	setInterval(() => {
		const job = readJSON(TRIGGER, null);
		if (!job) return;
		const from = bots.find(b => toID(b.name) === toID(job.from));
		const to = bots.find(b => toID(b.name) === toID(job.to));
		if (!from || !to) { fs.renameSync(TRIGGER, TRIGGER + '.bad'); return; }
		if (!from.ready || !to.ready) return;
		fs.unlinkSync(TRIGGER);
		try { from.challenge(to.name); } catch (e) { from.log('challenge failed:', e.message); }
	}, 5000);
}
