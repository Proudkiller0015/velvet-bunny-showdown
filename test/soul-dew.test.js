'use strict';
/**
 * Soul Dew in RP: 1.5x Sp. Atk and Sp. Def again, from Ubers up only; the draft keeps the 1.2x one (the owner, 31 Dec 2026).
 *
 *   node test/soul-dew.test.js      (after `npm run setup`)
 */
const assert = require('assert');
const { Battle, Dex, TeamValidator, Teams } = require('pokemon-showdown');
const calc = require('@smogon/calc');
const { BattleAI } = require('../src/ai');

let passed = 0;
const test = (name, run) => { run(); passed++; console.log('  ok   ' + name); };
const EVS = { hp: 0, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 };
const lati = (item, species = 'Latios') => ({ name: species, species, ability: 'Levitate', item, nature: 'Timid', evs: EVS, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, level: 100, moves: ['surf', 'psychic', 'protect', 'recover'] });
/** The highest roll of `move`, Latios into Latias, with these items. */
function hit(format, move, mine, theirs) {
	const b = new Battle({ formatid: format, seed: [1, 2, 3, 4], p1: { name: 'A', team: Teams.pack([lati(mine)]) }, p2: { name: 'B', team: Teams.pack([lati(theirs, 'Latias')]) } });
	if (b.requestState === 'teampreview') b.makeChoices();
	const active = b.dex.getActiveMove(move);
	active.willCrit = false;
	b.setActiveMove(active, b.p1.active[0], b.p2.active[0]);
	b.randomizer = n => n;
	return b.actions.getDamage(b.p1.active[0], b.p2.active[0], active);
}
const close = (a, b) => Math.abs(a - b) < 0.05;

test('legal in RP Ubers and up, banned below, legal in the draft', () => {
	const refused = f => (TeamValidator.get(f).validateSet(lati('Soul Dew'), {}) || []).some(p => /Soul Dew/.test(p));
	for (const f of ['gen9rpag', 'gen9rpubers', 'gen8rpubers', 'gen7rpubers', 'gen9rpdraft']) assert(!refused(f), f);
	for (const f of ['gen9rpuuber', 'gen9rpou', 'gen9rpuu', 'gen8rpou', 'gen7rpou', 'gen6rpou', 'gen5rpou', 'gen4rpou']) assert(refused(f), f); // (Generation 3: the Latis are Uber themselves.)
	assert(!(TeamValidator.get('gen9rpubers').validateSet(lati('Soul Dew'), {}) || []).length);
});
test('1.5x Sp. Atk and Sp. Def in RP Ubers, 1.2x in the draft and outside RP', () => {
	for (const f of ['gen9rpubers', 'gen8rpubers', 'gen7rpubers']) {
		const plain = hit(f, 'surf', '', '');
		assert(close(hit(f, 'surf', 'Soul Dew', '') / plain, 1.5), `${f}: Surf hits harder`);
		assert(close(plain / hit(f, 'surf', '', 'Soul Dew'), 1.5), `${f}: and is taken better`);
		assert(close(hit(f, 'psychic', 'Soul Dew', '') / hit(f, 'psychic', '', ''), 1.5), `${f}: Psychic once, not twice`);
	}
	for (const f of ['gen9rpdraft', 'gen9ou']) {
		assert.strictEqual(hit(f, 'surf', 'Soul Dew', ''), hit(f, 'surf', '', ''), `${f}: Surf as it was`);
		assert(close(hit(f, 'psychic', 'Soul Dew', '') / hit(f, 'psychic', '', ''), 1.2), `${f}: Psychic 1.2x`);
	}
});
test('the bot counts it the same way', () => {
	const gen = calc.Generations.get(9);
	const mon = (species, item) => new calc.Pokemon(gen, species, { item: item || undefined, ability: 'Levitate', nature: 'Timid', evs: EVS });
	for (const f of ['gen9rpubers', 'gen9rpdraft']) {
		const ai = new BattleAI();
		ai.setFormat(f);
		for (const move of ['surf', 'psychic']) {
			for (const [mine, theirs] of [['Soul Dew', ''], ['', 'Soul Dew']]) {
				const name = Dex.moves.get(move).name, field = new calc.Field();
				const bot = ai.damagePct(gen, mon('Latios', mine), mon('Latias', theirs), name, field) / ai.damagePct(gen, mon('Latios'), mon('Latias'), name, field);
				const real = hit(f, move, mine, theirs) / hit(f, move, '', '');
				assert(close(bot, real), `${f} ${move} ${mine || 'none'} into ${theirs || 'none'}: bot ${bot.toFixed(2)}, battle ${real.toFixed(2)}`);
			}
		}
	}
});
test('RP Random Battle does not hand it out', () => {
	for (let i = 0; i < 400; i++) {
		const team = Teams.generate('gen9rprandombattle');
		assert(!team.some(s => s.item === 'Soul Dew'));
	}
});
console.log(`${passed} passed, 0 failed`);
process.exit(0);
