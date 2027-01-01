'use strict';
/**
 * Super Stockfish on the ladder (the owner, 1 Jan 2027: "js make it super stockfish").
 *
 * The other rungs run on this host. This one plays from the owner's PC, inside the Discord bot, and it is not always
 * there. While it is, somebody who would get Stockfish in one of its formats gets it instead; when it is not (the PC is
 * off, it has its hands full, or it did not answer), they get Stockfish as before.
 *
 * Who it is: it logs in with `/trn Super Stockfish,0,<token>`, and the token is signed with the key the Discord bot already
 * asks for RP battles with (src/rp-server.js verify), over this connection's own challenge. So nobody else can have the
 * name, with or without a Showdown account of that name, and a token seen once is no use on another connection.
 *
 *   it: /superbot ready        it can take a game (said again every half minute)
 *   it: /superbot away         it can't
 *
 * A second account can come the same way and play under cover (the owner, 1 Jan 2027): its name is in the signed token and
 * nowhere here, it has no bot rank and is not in the bot lists. Only matchmaking knows it (isUndercover): it is not rung
 * for, and never meets somebody who asked for players only. While the server is empty it plays one of the bots now and then.
 */

const SUPER = { name: 'Super Stockfish', id: 'superstockfish', rung: 'stockfish', formats: ['gen9rpou'] };
/** Without a "ready" for this long (its PC is asleep, say) it counts as away. */
const READY_MS = 75 * 1000;
/** Rung, and still no game after this long: the bots take over. */
const COVER_MS = 15 * 1000;
const GRIND_MS = Number(process.env.PS_GRIND_MS || 60 * 1000);
const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

class SuperRung {
	/**
	 * @param {object} options
	 * @param {(body: object) => {payload?: object, error?: string}} options.verify  the signature check
	 * @param {Set<string>} options.botIds         the server's bot accounts: it is in here only while it is logged in
	 * @param {Map<string, string>} options.rungs  bot userid -> rung, the same way
	 * @param {(id: string) => object|null} options.getUser
	 */
	constructor({ verify, botIds = new Set(), rungs = new Map(), getUser = () => null, now = Date.now, random = Math.random, log = () => {} }) {
		Object.assign(this, { verify, botIds, rungs, getUser, now, random, log });
		/** userid -> { connection, readyAt, undercover } */
		this.here = new Map();
		this.plans = new Map();
	}

	/** Whether this could be one of our tokens at all: Showdown's own have ";" and "," in them. */
	static looksSigned(token) { return /^[\w+/=-]+\.[\w+/=-]+$/.test(String(token || '')); }

	/** A login under its name. True: it is the one; the name is its own from here. */
	login(token, connection, userid = SUPER.id) {
		let good = false, undercover = false;
		try {
			const [payload, sig] = String(token || '').split('.');
			const checked = payload && sig ? this.verify({ payload, sig }) : { error: 'none' };
			good = !checked.error && checked.payload.kind === 'superstockfish' && !!connection && !!connection.challenge &&
				checked.payload.challenge === connection.challenge && toID(checked.payload.name || SUPER.name) === userid;
			undercover = good && userid !== SUPER.id;
		} catch (e) { good = false; }
		if (!good) return false;
		// Its last connection may not have been noticed as gone yet. Gone, it gives this one its battles back.
		const old = this.getUser(userid), last = this.here.get(userid);
		if (old && old !== connection.user && old.connected) {
			// Somebody else of that name, who proved it: they keep it.
			if (undercover && !(last && old.connections.includes(last.connection))) return false;
			try { old.disconnectAll(); } catch (e) { /* gone by itself */ }
		}
		this.here.set(userid, { connection, readyAt: 0, undercover });
		if (!undercover) {
			this.botIds.add(userid);
			this.rungs.set(userid, SUPER.rung);
			this.log('Super Stockfish is here');
		}
		return true;
	}

	/** Its user while that connection lasts. */
	user(userid = SUPER.id) {
		const user = this.getUser(userid), its = this.here.get(userid);
		return user && user.connected && its && user.connections.includes(its.connection) ? user : null;
	}

	isUndercover(userid) { return !!(this.here.get(userid) || {}).undercover; }
	/** The one under cover that can take a game of this format now, or null. */
	undercoverFor(formatid) {
		for (const [userid, its] of this.here) if (its.undercover && this.takes(formatid, userid)) return userid;
		return null;
	}

	/** It can be sent to a player of this format now. */
	takes(formatid, userid = SUPER.id) {
		const its = this.here.get(userid);
		return SUPER.formats.includes(formatid) && !!its && this.now() - its.readyAt < READY_MS && !!this.user(userid);
	}

	/**
	 * For somebody waiting: 'ring' (call the one under cover now), 'wait' (it is on its way, or about to be), or null (the
	 * bots as usual). `cover` is who could come, or null. Decided once for each search; given up on after COVER_MS.
	 */
	plan(search, cover, wantsPlayers, chance = wantsPlayers ? 0.7 : 0.4) {
		const at = this.now();
		let it = this.plans.get(search.userid);
		if (!it || it.time !== search.time) {
			// Somebody holding out for a person has to wait a little, as they would for one.
			it = { time: search.time, yes: !!cover && this.random() < chance, at: at + (wantsPlayers ? 3000 + this.random() * 9000 : 0), rung: 0 };
			this.plans.set(search.userid, it);
		}
		if (!it.yes) return null;
		if (!cover && !it.rung) { if (at < it.at) return wantsPlayers ? null : 'wait'; it.yes = false; return null; }
		if (it.rung) { if (at - it.rung < COVER_MS) return 'wait'; it.yes = false; return null; }
		if (at < it.at) return wantsPlayers ? null : 'wait';
		it.rung = at;
		return 'ring';
	}

	/** Whether it was rung for this player, so the two may be matched. */
	meets(userid) { const it = this.plans.get(userid); return !!(it && it.yes && it.rung); }

	/**
	 * A game against one of the bots: { cover, bot }, both to be rung, or null. One after the other (the owner:
	 * "he will queue over and over"), a minute after the last battle on the server ended, and only while `quiet()`: nobody else
	 * is playing and there is memory to spare. The bots free theirs in that minute.
	 */
	grind(formatid, bots, quiet) {
		const at = this.now(), cover = this.undercoverFor(formatid);
		if (!cover) return null;
		if (!this.grindAt || !quiet()) { this.grindAt = at + GRIND_MS; return null; }
		if (at < this.grindAt || !bots.length) return null;
		this.grindAt = at + GRIND_MS;
		this.against = { bot: bots[Math.floor(this.random() * bots.length)], at };
		return { cover, bot: this.against.bot };
	}

	/** Whether it was sent against this bot just now (or any, without one). */
	grinds(bot) { return !!this.against && this.now() - this.against.at < 45 * 1000 && (!bot || this.against.bot === bot); }

	/** Its games against the bots: round the clock, so their replays are not kept (each would be a commit, every few turns). */
	justBots(battle) {
		const ids = ((battle && battle.players) || []).map(player => player && player.id);
		return ids.some(id => this.isUndercover(id)) && ids.every(id => this.isUndercover(id) || this.botIds.has(id));
	}

	/** Forgets whoever stopped searching. */
	prune(searching) { for (const userid of this.plans.keys()) if (!searching(userid)) this.plans.delete(userid); }

	/** `/superbot`. Returns an error to show, or null. */
	command(target, connection) {
		const word = String(target || '').trim();
		const [userid, its] = [...this.here].find(([, one]) => one.connection === connection) || [];
		if (!its || !this.user(userid)) return 'That command is only for Super Stockfish.';
		if (word !== 'ready' && word !== 'away') return 'ready or away.';
		its.readyAt = word === 'ready' ? this.now() : 0;
		return null;
	}

	/** Out of the bot lists once it is gone. */
	check() {
		for (const [userid, its] of this.here) {
			if (this.user(userid)) continue;
			this.here.delete(userid);
			if (its.undercover) continue;
			this.botIds.delete(userid);
			this.rungs.delete(userid);
			this.log('Super Stockfish left');
		}
	}
}

module.exports = { SuperRung, SUPER, READY_MS, COVER_MS };
