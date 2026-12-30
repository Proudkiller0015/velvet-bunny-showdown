'use strict';
/**
 * Mega Minior and Meteor Storm (data/velvet/minior.js).
 *   node test/mega-minior.test.js      (after `npm run setup`)
 */
const assert = require('assert');
const { Battle, TeamValidator, Dex } = require('pokemon-showdown');
Dex.includeFormats();
const set = (species, item, ability, moves, more = {}) => ({
	name: species, species, item, ability, moves, nature: 'Timid', level: 100,
	evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ...more,
});
const minior = (species = 'Minior', moves = ['Meteor Beam', 'Psychic', 'Earth Power', 'Protect']) => set(species, 'Miniorite', 'Shields Down', moves);
const wall = moves => set('Blissey', 'Leftovers', 'Natural Cure', moves || ['Calm Mind', 'Gravity', 'Skill Swap', 'Solar Beam'], { evs: { hp: 252, def: 4, spd: 252, atk: 0, spa: 0, spe: 0 } });
const fight = (a, b, seed = [1, 2, 3, 4]) => {
	const battle = new Battle({ formatid: 'gen9rpubers', seed, p1: { name: 'a', team: a }, p2: { name: 'b', team: b } });
	if (battle.requestState === 'teampreview') battle.makeChoices('default', 'default');
	return battle;
};
const gravity = b => !!b.field.pseudoWeather.gravity;
let passed = 0;
const test = (name, run) => { run(); passed++; console.log('  ok   ' + name); };

test('legal from UUBL up, in every core colour, and refused below', () => {
	const problems = (f, s) => TeamValidator.get(f).validateTeam([minior(s)]) || [];
	for (const s of ['Minior', 'Minior-Orange', 'Minior-Violet']) for (const f of ['gen9rpou', 'gen9rpuuber', 'gen9rpubers']) assert.deepStrictEqual(problems(f, s), [], `${f} ${s}`);
	for (const f of ['gen9rpuu', 'gen9rpnu', 'gen9nationaldex']) assert(problems(f, 'Minior').length, f);
});
test('Mega Evolves in its Meteor Forme and in any colour, with the right stats', () => {
	for (const s of ['Minior', 'Minior-Blue']) {
		const b = fight([minior(s)], [wall()]);
		b.makeChoices('move protect mega', 'move calmmind');
		const it = b.p1.active[0];
		assert.strictEqual(it.species.name, 'Minior-Mega');
		assert.deepStrictEqual([it.types.join('/'), it.ability, Object.values(it.species.baseStats).join('/')], ['Rock/Psychic', 'meteorstorm', '60/90/80/155/80/135']);
		assert(gravity(b));
	}
});
test('Meteor Beam goes off at once, for anyone, and keeps a Power Herb', () => {
	const b = fight([minior()], [set('Blissey', 'Power Herb', 'Natural Cure', ['Meteor Beam', 'Calm Mind'], { evs: { hp: 252, def: 0, spd: 252, atk: 0, spa: 0, spe: 0 } })]);
	const mine = b.p1.active[0], foe = b.p2.active[0];
	b.makeChoices('move meteorbeam mega', 'move meteorbeam');
	assert(foe.hp < foe.maxhp && mine.hp < mine.maxhp, 'both hit on the first turn');
	assert.strictEqual(mine.boosts.spa, 1);
	assert.strictEqual(foe.item, 'powerherb');
});
test('other charge moves still charge', () => {
	const b = fight([minior()], [wall(['Solar Beam', 'Calm Mind'])]);
	b.makeChoices('move protect mega', 'move solarbeam');
	assert(b.p2.active[0].volatiles.twoturnmove);
});
test('Gravity never runs out, and ends when it leaves', () => {
	const b = fight([minior(), wall()], [wall(['Calm Mind', 'Gravity'])]);
	b.makeChoices('move protect mega', 'move calmmind');
	for (let i = 0; i < 9; i++) b.makeChoices('move protect', i % 2 ? 'move gravity' : 'move calmmind');
	assert(gravity(b), 'still up after 10 turns');
	b.makeChoices('switch 2', 'move calmmind');
	assert(!gravity(b), 'gone with it');
	b.makeChoices('switch 2', 'move calmmind');
	assert(gravity(b), 'back with it');
});
test('it ends when it faints or loses the ability, and two of them share it', () => {
	let b = fight([minior(), wall()], [wall()]);
	b.makeChoices('move protect mega', 'move calmmind');
	b.p1.active[0].faint(); b.faintMessages();
	assert(!gravity(b), 'fainted');
	b = fight([minior()], [wall(['Calm Mind', 'Gastro Acid'])]);
	b.makeChoices('move psychic mega', 'move gastroacid');
	assert(!gravity(b), 'suppressed');
	b = fight([minior(), wall()], [minior()]);
	b.makeChoices('move protect mega', 'move protect mega');
	b.makeChoices('switch 2', 'move protect');
	assert(gravity(b), 'the other one holds it');
});
test("a Gravity set by the move before it came is taken over", () => {
	const b = fight([minior(), wall()], [wall(['Calm Mind', 'Gravity'])]);
	b.makeChoices('move protect', 'move gravity');
	b.makeChoices('move protect mega', 'move calmmind');
	for (let i = 0; i < 7; i++) b.makeChoices('move protect', 'move calmmind');
	assert(gravity(b));
});
console.log(`${passed} passed, 0 failed`);
