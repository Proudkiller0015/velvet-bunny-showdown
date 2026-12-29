'use strict';
/**
 * The bot in the Fields formats: it brings a legal team, and every choice it makes is one the battle takes,
 * with two on a side and with four players too.  node test/partner-fields-bot.test.js [battles of each]
 */

const assert = require('assert');
const { BattleStream, getPlayerStreams, TeamValidator, Teams, Dex } = require('pokemon-showdown');
const { TeamBuilder } = require('../src/teambuilder');
const { BattleState } = require('../src/battle');
const { BattleAI } = require('../src/ai');
const { FIELDS_FORMATS } = require('pokemon-showdown/dist/data/velvet/partner.js');

const GAMES = +process.argv[2] || 2;
let n = 0;
const is = (a, b, what) => { assert.deepStrictEqual(a, b, what); n++; };

async function game(format, builder, seed) {
	const { gameType, team } = Dex.formats.get(format);
	const players = gameType === 'freeforall' ? ['p1', 'p2', 'p3', 'p4'] : ['p1', 'p2'];
	const streams = getPlayerStreams(new BattleStream());
	let start = `>start ${JSON.stringify({ formatid: format, seed: [seed, 2, 3, 4] })}\n`;
	for (const id of players) {
		const packed = team ? undefined : builder.build(format);
		if (packed) is(TeamValidator.get(format).validateTeam(Teams.unpack(packed)), null, `${format}: a legal team`);
		start += `>player ${id} ${JSON.stringify({ name: id.toUpperCase(), team: packed })}\n`;
	}
	const errors = [];
	const aims = new Set();
	let turns = 0;
	let over = '';
	const play = async who => {
		const state = new BattleState(`battle-${format}-1`);
		const ai = new BattleAI({ difficulty: 'hard' });
		ai.setFormat(format);
		let chose = '';
		let request;
		for await (const chunk of streams[who]) {
			for (const line of chunk.split('\n')) {
				if (!line.startsWith('|')) continue;
				const parts = line.slice(1).split('|');
				if (parts[0] === 'player' && parts[2] === who.toUpperCase()) state.myPlayer = parts[1];
				if (parts[0] === 'turn') turns = +parts[1];
				if (parts[0] === 'win' || parts[0] === 'tie') over = parts[0];
				if (parts[0] === 'error') {
					errors.push(`${who}: ${chose}: ${parts[1]} ${JSON.stringify(request.active && request.active.map(a => a.moves))}`);
					void streams[who].write('default');
				} else if (parts[0] === 'request' && parts[1]) {
					request = JSON.parse(parts.slice(1).join('|'));
					// (All players' lines of the turn come before the next request is answered.)
					const own = request;
					setImmediate(() => {
						chose = turns > 150 ? 'forfeit' : ai.decide(own, state);
						const aim = /^move \d (-?\d)/.exec(chose || '');
						if (aim) aims.add(`${who} ${aim[1]}`);
						if (chose === 'forfeit') void streams.omniscient.write(`>forcetie\n`);
						else if (chose) void streams[who].write(chose);
					});
				} else {
					state.line(parts);
				}
			}
		}
		return state;
	};
	void streams.omniscient.write(start);
	const [states] = await Promise.all([Promise.all(players.map(play)), (async () => { for await (const chunk of streams.omniscient) void chunk; })()]);
	return { errors, turns, over, aims, states };
}

(async () => {
	const builder = new TeamBuilder();
	for (const format of FIELDS_FORMATS) {
		let turns = 0;
		const errors = [];
		const aims = new Set();
		for (let i = 0; i < GAMES; i++) {
			const r = await game(format, builder, i + 1);
			errors.push(...r.errors);
			for (const aim of r.aims) aims.add(aim);
			turns += r.turns;
			assert.ok(r.over, `${format}: it ends`);
			if (r.states.length === 4) for (const state of r.states) assert.ok(Object.keys(state.opponent).every(slot => 'abc'.includes(slot)) && Object.keys(state.mine).length === 1, 'three foes, one of its own');
		}
		if (errors.length) console.log(errors.slice(0, 10).join('\n').slice(0, 3000));
		is(errors.length, 0, `${format}: only choices the battle takes`);
		console.log(`  ${format}: ${GAMES} battles, ${turns} turns${aims.size ? `, aimed at ${[...aims].sort().join(', ')}` : ''}`);
	}
	console.log(`partner fields bot: ${n} checks passed`);
})().catch(e => { console.error(`FAIL: ${e.stack}`); process.exitCode = 1; });
