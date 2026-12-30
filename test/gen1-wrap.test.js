'use strict';
/**
 * Wrap as in the first generation (the owner, 30 Dec 2026): the target can't move for 2-5 turns, but may switch,
 * in RP and its draft only (data/velvet/gen1-wrap.js).
 *
 *   node test/gen1-wrap.test.js
 */

const { Battle, Dex } = require('pokemon-showdown');

let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const mon = (species, moves, more) => ({ name: species, species, ability: 'No Ability', item: '', moves, level: 100, evs: {}, ivs: {}, nature: 'Hardy', ...more });

/** A battle in which Wrap lasts `turns` and hits. */
function fight(mine, theirs, turns = 3, format = 'gen9rpcustomgame') {
	const b = new Battle({ formatid: format, seed: [1, 2, 3, 4] });
	b.setPlayer('p1', { team: [].concat(mine) });
	b.setPlayer('p2', { team: [].concat(theirs) });
	if (b.requestState === 'teampreview') b.makeChoices('default', 'default');
	b.sample = list => (list.length === 8 && list[7] === 5 ? turns : list[0]);
	b.randomChance = (a, of) => a / of > 0.5;
	return b;
}
const said = (b, text) => b.log.filter(line => line.startsWith(text)).length;
const FAST = () => mon('Serperior', ['wrap', 'splash'], { evs: { spe: 252 } });
const SLOW = () => mon('Shuckle', ['wrap', 'splash']);

{
	const b = fight(FAST(), mon('Snorlax', ['tackle']));
	for (let i = 0; i < 3; i++) b.makeChoices('default', 'move 1');
	check(said(b, '|move|p1a: Serperior|Wrap') === 3 && said(b, '|move|p2a') === 0 && said(b, '|cant|p2a: Snorlax|partiallytrapped') === 3, 'from somebody faster: three hits, and Snorlax never moves');
	check(b.p1.active[0].moveSlots[0].pp === b.p1.active[0].moveSlots[0].maxpp - 1, 'for one PP');
	check(!b.p1.active[0].volatiles.wraplock && !b.p2.active[0].volatiles.wraphold, 'then both are free');
	b.makeChoices('move 2', 'move 1');
	check(said(b, '|move|p2a: Snorlax|Tackle') === 1, 'and it moves again');
}
{
	const b = fight(SLOW(), mon('Mew', ['tackle']), 2);
	b.makeChoices('move 1', 'move 1');
	check(b.p1.activeRequest.active[0].moves.length === 1 && b.p1.activeRequest.active[0].trapped, 'the user is locked into it');
	b.makeChoices('default', 'move 1');
	check(said(b, '|move|p2a: Mew') === 1 && said(b, '|cant|p2a: Mew') === 1, 'from somebody slower: held from the next turn on');
	b.makeChoices('move 2', 'move 1');
	check(said(b, '|move|p2a: Mew') === 2, 'and free after the second');
}
{
	const b = fight(FAST(), [mon('Snorlax', ['tackle']), mon('Mew', ['tackle']), mon('Gengar', ['tackle'])], 5);
	b.makeChoices('move 1', 'move 1');
	check(!b.p2.activeRequest.active[0].trapped, 'the target may switch');
	b.makeChoices('default', 'switch 2');
	check(!!b.p2.active[0].volatiles.wraphold && said(b, '|move|p1a: Serperior|Wrap') === 2, 'whoever comes in is held instead');
	b.makeChoices('default', 'switch 3');
	check(!b.p1.active[0].volatiles.wraplock && !b.p2.active[0].volatiles.wraphold, 'a Ghost ends it');
	b.makeChoices('move 2', 'move 1');
	check(said(b, '|move|p2a: Gengar') === 1, 'and moves');
}
{
	const b = fight(FAST(), mon('Snorlax', ['protect', 'tackle']), 5);
	b.makeChoices('move 1', 'move 1');
	check(!b.p1.active[0].volatiles.wraplock, 'Protect: nobody is held');
	const c = fight(FAST(), mon('Snorlax', ['tackle']), 5);
	c.makeChoices('move 1', 'move 1');
	c.p1.active[0].addVolatile('flinch');
	c.makeChoices('default', 'move 1');
	check(!c.p1.active[0].volatiles.wraplock && said(c, '|move|p2a: Snorlax') === 1, 'a user that flinches lets go');
	const d = fight([FAST(), mon('Mew', ['splash'])], mon('Snorlax', ['tackle']), 5);
	d.makeChoices('move 1', 'move 1');
	d.p1.active[0].faint();
	d.faintMessages();
	d.requestState === 'switch' ? d.choose('p1', 'switch 2') : d.makeChoices('move 1', 'move 1');
	if (d.requestState === 'move') d.makeChoices('move 1', 'move 1');
	check(said(d, '|move|p2a: Snorlax') >= 1, 'and so does one that faints');
}
{
	const lengths = {};
	for (let i = 1; i <= 400; i++) {
		const b = new Battle({ formatid: 'gen9rpcustomgame', seed: [i, 2, 3, 4] });
		b.setPlayer('p1', { team: [FAST()] });
		b.setPlayer('p2', { team: [mon('Snorlax', ['splash'])] });
		if (b.requestState === 'teampreview') b.makeChoices('default', 'default');
		b.makeChoices('move 1', 'move 1');
		const lock = b.p1.active[0].volatiles.wraplock;
		const turns = lock ? lock.duration + 1 : 0;
		lengths[turns] = (lengths[turns] || 0) + 1;
	}
	check(lengths[0] > 30 && lengths[0] < 95 && [2, 3, 4, 5].every(n => lengths[n] > 20) && Object.keys(lengths).length === 5, `two to five turns, and some miss (${JSON.stringify(lengths)})`);
}
// Where it is, and what is left alone.
const row = (mod, id) => { const m = Dex.mod(mod).moves.get(id); return [m.volatileStatus, m.accuracy, m.basePower].join(); };
check(row('gen9rp', 'wrap') === 'wraphold,85,15', 'RP has it');
check(row(Dex.formats.get('gen9rpdraft').mod, 'wrap') === 'wraphold,85,15', 'so has the draft');
check(row('gen9', 'wrap') === 'partiallytrapped,90,15', 'the official games keep theirs');
check(['bind', 'clamp', 'firespin', 'whirlpool', 'infestation', 'sandtomb'].every(id => row('gen9rp', id) === row('gen9', id)), 'Fire Spin and the others are as they were');
check(row('gen1rp', 'wrap') === row('gen1', 'wrap'), "Gen 1's own is its own");

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
