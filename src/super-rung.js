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
 */

const SUPER = { name: 'Super Stockfish', id: 'superstockfish', rung: 'stockfish', formats: ['gen9rpou'] };
/** Without a "ready" for this long (its PC is asleep, say) it counts as away. */
const READY_MS = 75 * 1000;

class SuperRung {
	/**
	 * @param {object} options
	 * @param {(body: object) => {payload?: object, error?: string}} options.verify  the signature check
	 * @param {Set<string>} options.botIds         the server's bot accounts: it is in here only while it is logged in
	 * @param {Map<string, string>} options.rungs  bot userid -> rung, the same way
	 * @param {(id: string) => object|null} options.getUser
	 */
	constructor({ verify, botIds = new Set(), rungs = new Map(), getUser = () => null, now = Date.now, log = () => {} }) {
		Object.assign(this, { verify, botIds, rungs, getUser, now, log });
		this.connection = null;
		this.readyAt = 0;
	}

	/** A login under its name. True: it is the one; the name is its own from here. */
	login(token, connection) {
		let good = false;
		try {
			const [payload, sig] = String(token || '').split('.');
			const checked = payload && sig ? this.verify({ payload, sig }) : { error: 'none' };
			good = !checked.error && checked.payload.kind === 'superstockfish' && !!connection && !!connection.challenge &&
				checked.payload.challenge === connection.challenge;
		} catch (e) { good = false; }
		if (!good) return false;
		// Its last connection may not have been noticed as gone yet. Gone, it gives this one its battles back.
		const old = this.getUser(SUPER.id);
		if (old && old !== connection.user && old.connected) { try { old.disconnectAll(); } catch (e) { /* gone by itself */ } }
		this.connection = connection;
		this.readyAt = 0;
		this.botIds.add(SUPER.id);
		this.rungs.set(SUPER.id, SUPER.rung);
		this.log('Super Stockfish is here');
		return true;
	}

	/** Its user while that connection lasts. */
	user() {
		const user = this.getUser(SUPER.id);
		return user && user.connected && this.connection && user.connections.includes(this.connection) ? user : null;
	}

	/** It can be sent to a player of this format now. */
	takes(formatid) {
		return SUPER.formats.includes(formatid) && this.now() - this.readyAt < READY_MS && !!this.user();
	}

	/** `/superbot`. Returns an error to show, or null. */
	command(target, connection) {
		const word = String(target || '').trim();
		if (!this.user() || connection !== this.connection) return 'That command is only for Super Stockfish.';
		if (word !== 'ready' && word !== 'away') return 'ready or away.';
		this.readyAt = word === 'ready' ? this.now() : 0;
		return null;
	}

	/** Out of the bot lists once it is gone. */
	check() {
		if (!this.connection || this.user()) return;
		this.connection = null;
		this.readyAt = 0;
		this.botIds.delete(SUPER.id);
		this.rungs.delete(SUPER.id);
		this.log('Super Stockfish left');
	}
}

module.exports = { SuperRung, SUPER, READY_MS };
