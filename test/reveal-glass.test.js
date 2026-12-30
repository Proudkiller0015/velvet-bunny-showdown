'use strict';
/**
 * The Reveal Glass brings Meloetta in as its Pirouette Forme (data/velvet/reveal-glass.js).
 *   node test/reveal-glass.test.js      (after `npm run setup`)
 */
const assert = require('assert');
const { Battle, TeamValidator, Dex } = require('pokemon-showdown');
Dex.includeFormats();
const set = (species, item, moves, ability = 'Serene Grace') => ({
	name: species, species, item, ability, moves, nature: 'Jolly', level: 100,
	evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 4, spe: 252 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
});
const check = (format, s) => {
	const team = [JSON.parse(JSON.stringify(s))];
	return { problems: TeamValidator.get(format).validateTeam(team) || [], species: team[0].species };
};
let passed = 0;
const test = (name, run) => { run(); passed++; console.log('  ok   ' + name); };

const formats = ['gen9rpnu', 'gen9rpru', 'gen9rpou', 'gen9rpubers', 'gen9rpdraft', 'gen8rpou'];
test('legal in the RP tiers and the draft, picked either way', () => {
	for (const f of formats) for (const s of ['Meloetta', 'Meloetta-Pirouette']) {
		const got = check(f, set(s, 'Reveal Glass', ['Close Combat']));
		assert.deepStrictEqual(got, { problems: [], species: 'Meloetta-Pirouette' }, `${f} ${s}: ${got.problems}`);
	}
});
test('the forme needs its item, and Meloetta without it is untouched', () => {
	for (const f of formats) {
		assert(check(f, set('Meloetta-Pirouette', 'Leftovers', ['Close Combat'])).problems.length, f);
		assert.deepStrictEqual(check(f, set('Meloetta', 'Leftovers', ['Relic Song'])), { problems: [], species: 'Meloetta' }, f);
	}
});
test('official formats never heard of it', () => {
	for (const f of ['gen9nationaldex', 'gen9nationaldexubers']) {
		assert(check(f, set('Meloetta', 'Reveal Glass', ['Close Combat'])).problems.length, f);
		assert.strictEqual(Dex.forFormat(f).species.get('Meloetta-Pirouette').battleOnly, 'Meloetta', f);
	}
});

const foe = set('Snorlax', 'Leftovers', ['Splash', 'Knock Off', 'Trick'], 'Thick Fat');
const fight = (mon, formatid = 'gen9rpou') => {
	const b = new Battle({ formatid, seed: [1, 2, 3, 4], p1: { name: 'a', team: [mon, set('Snorlax', '', ['Splash'], 'Thick Fat')] }, p2: { name: 'b', team: [foe] } });
	if (b.requestState === 'teampreview') b.makeChoices('team 12', 'team 1');
	return b;
};
for (const [format, species] of [['gen9rpou', 'Meloetta-Pirouette'], ['gen9rpbattle', 'Meloetta']]) {
	test(`${format}: Pirouette from the start, Relic Song changes it and back, and the item stays`, () => {
		const b = fight(set(species, 'Reveal Glass', ['Relic Song', 'Psychic']), format), it = b.p1.pokemon[0];
		const still = when => { assert.strictEqual(it.species.id, 'meloettapirouette', when); assert.strictEqual(it.item, 'revealglass', when); };
		still('start');
		b.makeChoices('move 1', 'move 1'); assert.strictEqual(it.species.id, 'meloetta', 'Relic Song');
		b.makeChoices('switch 2', 'move 1');
		b.makeChoices('switch 2', 'move 1'); still('back in after Aria');
		b.makeChoices('move 1', 'move 1'); assert.strictEqual(it.species.id, 'meloetta', 'Relic Song');
		b.makeChoices('move 1', 'move 1'); still('Relic Song twice');
		b.makeChoices('move 2', 'move 2'); still('Knock Off');
		b.makeChoices('move 2', 'move 3'); still('Trick');
		b.makeChoices('switch 2', 'move 1');
		b.makeChoices('switch 2', 'move 1'); still('back in');
	});
}
test('Relic Song still changes it both ways without the item', () => {
	const b = fight(set('Meloetta', 'Leftovers', ['Relic Song']));
	b.makeChoices('move 1', 'move 1'); assert.strictEqual(b.p1.active[0].species.id, 'meloettapirouette');
	b.makeChoices('move 1', 'move 1'); assert.strictEqual(b.p1.active[0].species.id, 'meloetta');
});
test('1.2x on the moves of its own types, in either forme', () => {
	const damage = (item, move, aria) => {
		const b = fight(set('Meloetta-Pirouette', item, [move]));
		b.randomizer = x => x; b.randomChance = () => false;
		if (aria) b.p1.active[0].formeChange('Meloetta');
		return b.actions.getDamage(b.p1.active[0], b.p2.active[0], b.dex.getActiveMove(move), true);
	};
	for (const [move, times, aria] of [['Close Combat', 1.2], ['Relic Song', 1.2], ['Psychic', 1], ['Psychic', 1.2, true], ['Relic Song', 1.2, true], ['Close Combat', 1, true]]) {
		const got = damage('Reveal Glass', move, aria) / damage('', move, aria);
		assert(Math.abs(got - times) < 0.03, `${move}: ${got}`);
	}
});
console.log(`${passed} passed, 0 failed`);
