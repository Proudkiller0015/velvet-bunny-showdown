'use strict';
/**
 * Start each rung of the bot ladder at the rating it earned in testing.
 *
 * Everything used to start at 1000 and climb from there, on the theory that the
 * rungs would separate on their own because they meet each other in the queue.
 * They did meet each other - constantly, five games in six - and with four
 * near-identical accounts trading wins the ratings did not separate, they random
 * walked. The server no longer lets bots play each other at all, which fixes the
 * churn but leaves the ratings with nothing to move them except players.
 *
 * So they are seeded from the round robin in test/elo.test.js, which is a real
 * measurement over more than a thousand games rather than a guess. That means a
 * player is matched against a rung near their own strength from the first search,
 * and beating Champion is worth more than beating Easy immediately, instead of
 * after however many games it would take the ladder to work it out.
 *
 * Only missing rows are added. A rating a bot has actually earned against people
 * is worth more than the one it was measured at, and is never overwritten.
 */

const fs = require('fs');
const path = require('path');

// From a 7,480-game marathon (test/marathon.js), refitted after the rating fit
// itself was corrected, then all lifted by the same 226 so the easiest rung
// starts at BOT_FLOOR rather than 777 (below a new player). The gaps between
// rungs are the measurement; the absolute level is a choice.
const MEASURED = {
	easy: 1003,
	normal: 1211,
	hard: 1283,
	champion: 1302,
	stockfish: 1332,
};

/**
 * Each rung's plateau: a bot never drops below the rating it starts at. Bots can
 * climb, but losing to people never drags a rung down to where beating it is
 * worth nothing, so there is always rating to gain from every rung. Enforced in
 * config/showdown-config.js. BOT_FLOOR is the lowest of them.
 */
const BOT_FLOORS = MEASURED;
const BOT_FLOOR = Math.min(...Object.values(MEASURED));

/** Plateaus that belong to one account, not to a rung (the owner, 2 Jan 2027: Super Stockfish never under 1425). */
const ACCOUNT_FLOORS = { superstockfish: 1425 };
const floorFor = (userid, rung) => (Object.hasOwn(ACCOUNT_FLOORS, userid) ? ACCOUNT_FLOORS[userid] : BOT_FLOORS[rung]);

const HEADER = 'Elo\tUsername\tW\tL\tT\tLast update';

/**
 * @param {string} dir       the package's config/ladders directory
 * @param {string} format    formatid, which is also the file name
 * @param {{name: string, difficulty: string}[]} queues
 * @param {(msg: string) => void} [log]
 */
function seedLadder(dir, format, queues, log = () => {}) {
	const file = path.join(dir, `${format}.tsv`);
	let rows = [];
	try {
		const data = fs.readFileSync(file, 'utf8');
		rows = data.split('\n').slice(1)              // drop the header
			.map(line => line.trim())
			.filter(line => line)
			.map(line => line.split('\t'));
	} catch (e) {
		rows = [];                                    // no ladder yet, which is fine
	}

	// A plateau set after the account had played: it starts from there, not after its next game.
	let raised = 0;
	for (const row of rows) {
		const floor = ACCOUNT_FLOORS[String(row[1] || '').toLowerCase().replace(/[^a-z0-9]/g, '')];
		if (floor && Number(row[0]) < floor) { row[0] = String(floor); raised++; }
	}

	const present = new Set(rows.map(r => String(r[1] || '').toLowerCase().replace(/[^a-z0-9]/g, '')));
	let added = 0;
	for (const queue of queues) {
		const id = queue.name.toLowerCase().replace(/[^a-z0-9]/g, '');
		if (present.has(id)) continue;
		const rating = MEASURED[queue.difficulty];
		if (!rating) continue;                        // an unmeasured rung starts where anyone does
		rows.push([String(rating), queue.name, '0', '0', '0', '']);
		added++;
	}
	if (!added && !raised) return 0;

	// Showdown keeps the file in rating order, and so does its own writer.
	rows.sort((a, b) => Number(b[0]) - Number(a[0]));
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(file, `${HEADER}\r\n${rows.map(r => r.join('\t')).join('\r\n')}\r\n`);
	log(`seeded ${added} bot rating(s) on ${format}${raised ? `, raised ${raised} to its plateau` : ''}`);
	return added;
}

module.exports = { seedLadder, MEASURED, BOT_FLOOR, BOT_FLOORS, ACCOUNT_FLOORS, floorFor };
