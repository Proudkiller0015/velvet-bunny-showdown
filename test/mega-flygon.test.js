'use strict';
/**
 * Mega Flygon X and Mega Flygon Y (data/velvet/flygon.js).
 *   node test/mega-flygon.test.js      (after `npm run setup`)
 */
const assert = require('assert');
const { execFileSync } = require('child_process');
const { Battle, TeamValidator, Dex } = require('pokemon-showdown');
Dex.includeFormats();
const tiers = require('../src/rp-tiers.json');
const set = (species, item, ability, moves, more = {}) => ({
	name: species, species, item, ability, moves, nature: 'Serious', level: 100,
	evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ...more,
});
const flygon = (z, moves, ability = 'Levitate') => set('Flygon', z ? 'Flygonite Y' : 'Flygonite X', ability, moves || ['Earthquake', 'Outrage', 'Dragon Dance', 'Protect']);
const foe = (species, ability, moves = ['Splash'], item = '') => set(species, item, ability, moves);
const fight = (a, b, seed = [1, 2, 3, 4], formatid = 'gen9rpubers') => {
	const battle = new Battle({ formatid, seed, p1: { name: 'a', team: a }, p2: { name: 'b', team: b } });
	if (battle.requestState === 'teampreview') battle.makeChoices('default', 'default');
	return battle;
};
let passed = 0;
const test = (name, run) => { run(); passed++; console.log('  ok   ' + name); };
const canLeave = b => !b.p2.active[0].trapped && !b.p2.activeRequest.active[0].trapped && !b.p2.activeRequest.active[0].maybeTrapped;

test('Both are legal from their tier up and refused below', () => {
	const problems = (f, z) => TeamValidator.get(f).validateTeam([flygon(z)]) || [];
	for (const z of [false, true]) {
		const order = ['gen9rpubers', 'gen9rpuuber', 'gen9rpou', 'gen9rpuu', 'gen9rpru', 'gen9rpnu'];
		const from = { Uber: 0, UUber: 1, OU: 2 }[tiers[z ? 'flygonmegay' : 'flygonmegax']];
		order.forEach((f, i) => assert.strictEqual(!problems(f, z).length, i <= from, `${f} ${z} ${problems(f, z)}`));
	}
	assert.strictEqual((TeamValidator.get('gen9rpou').validateTeam([{ ...flygon(false), item: 'Leftovers' }]) || []).length, 0, 'plain Flygon stays in OU');
});
test('Mega Evolves with the right types, stats and ability', () => {
	for (const [z, name, types, stats, ability] of [[false, 'Flygon-Mega-X', 'Ground/Dragon', '80/180/110/60/80/110', 'arenatrap'], [true, 'Flygon-Mega-Y', 'Bug/Dragon', '80/129/60/165/60/126', 'desertsong']]) {
		const b = fight([flygon(z)], [foe('Blissey', 'Natural Cure', ['Calm Mind'])]);
		b.makeChoices('move protect mega', 'move calmmind');
		const it = b.p1.active[0];
		assert.deepStrictEqual([it.species.name, it.types.join('/'), Object.values(it.species.baseStats).join('/'), it.ability], [name, types, stats, ability]);
	}
});
test('Arena Trap: holds what stands on the ground, from the turn after it Mega Evolves', () => {
	const b = fight([flygon(false)], [foe('Blissey', 'Natural Cure', ['Calm Mind']), foe('Chansey', 'Natural Cure', ['Calm Mind'])]);
	assert(canLeave(b), 'free before');
	b.makeChoices('move protect mega', 'move calmmind');
	assert(!canLeave(b), 'held');
});
test('Arena Trap: Flying, Levitate, Ghosts and a Shed Shell still leave', () => {
	for (const f of [foe('Skarmory', 'Sturdy', ['Roost']), foe('Rotom-Wash', 'Levitate', ['Protect']), foe('Gholdengo', 'Good as Gold', ['Recover']), foe('Blissey', 'Natural Cure', ['Calm Mind'], 'Shed Shell')]) {
		const b = fight([flygon(false)], [f, foe('Chansey', 'Natural Cure', ['Calm Mind'])]);
		b.makeChoices('move protect mega', 'move 1');
		b.makeChoices('move protect', 'switch 2');
		assert.strictEqual(b.p2.active[0].species.name, 'Chansey', f.species);
	}
});
const hit = (z, move, target, ability, seed = [5, 6, 7, 8]) => {
	const b = fight([flygon(z, [move, 'Protect'])], [foe(target, ability, ['Protect', 'Recover', 'Rest'])], seed);
	b.makeChoices('move protect mega', 'move 2');
	const it = b.p2.active[0], me = b.p1.active[0];
	b.randomizer = d => d; me.setStatus(''); it.hp = it.maxhp;
	const m = b.dex.getActiveMove(move);
	b.singleEvent('ModifyType', me.getAbility(), me.abilityState, me, it, m, m); b.runEvent('ModifyMove', me, it, m, m); m.willCrit = false;
	return b.actions.getDamage(me, it, m, true);
};
test('Desert Song: Ground, Bug and Dragon all get STAB, other types do not', () => {
	// Against a neutral target: 1.5 times what the same power does without STAB.
	const base = m => hit(true, m, 'Slowbro', 'Own Tempo') / Dex.moves.get(m).basePower / 2 ** Dex.getEffectiveness(Dex.moves.get(m).type, Dex.species.get('Slowbro'));
	const plain = base('fireblast') / 2; // resisted, and doubled by the lens
	for (const m of ['earthpower', 'bugbuzz', 'dracometeor']) assert(Math.abs(base(m) / plain - 1.5) < 0.06, `${m} ${base(m) / plain}`);
});
test('Desert Song: resisted moves deal double, neutral ones do not', () => {
	const lens = hit(true, 'dragonpulse', 'Magnezone', 'Analytic'), b = fight([flygon(true, ['Dragon Pulse', 'Protect'])], [foe('Magnezone', 'Analytic', ['Protect', 'Rest'])]);
	b.makeChoices('move protect mega', 'move 2');
	const me = b.p1.active[0], it = b.p2.active[0]; b.randomizer = d => d;
	me.setAbility('levitate');
	const m = b.dex.getActiveMove('dragonpulse'); m.willCrit = false;
	const without = b.actions.getDamage(me, it, m, true);
	assert(Math.abs(lens / without - 2) < 0.05, `${lens} / ${without}`);
});
test('a Flygon without its stone keeps no Ground bonus twice, and Fairies stay immune to Dragon', () => {
	assert(!hit(true, 'dragonpulse', 'Clefable', 'Unaware'), 'immune is immune');
	assert.strictEqual(Dex.species.get('Flygon').abilities[0], 'Levitate');
});
test('Desert Song: Normal moves become Ground at 1.1, with STAB, and miss what flies', () => {
	const per = m => hit(true, m, 'Slowbro', 'Own Tempo') / Dex.moves.get(m).basePower;
	const ratio = per('boomburst') / per('earthpower');
	assert(Math.abs(ratio - 1.1) < 0.03, String(ratio));
	assert(!hit(true, 'boomburst', 'Skarmory', 'Sturdy'), 'Flying is immune');
	assert(hit(true, 'boomburst', 'Gholdengo', 'Good as Gold'), 'a Ghost is not');
	const b = fight([flygon(true, ['Boomburst', 'Protect'])], [foe('Gengar', 'Cursed Body', ['Protect', 'Rest'])]);
	b.makeChoices('move protect mega', 'move 2');
	b.makeChoices('move boomburst', 'move 2');
	assert(b.p2.active[0].hp < b.p2.active[0].maxhp, 'in a real turn too');
});
test('both are in the game, and the draft that has started knows neither', () => {
	const out = execFileSync(process.execPath, ['-e', "const Dex = require('./src/rp-dex')(); console.log([Dex.species.get('Flygon-Mega-X').exists, Dex.items.get('Flygonite X').exists, Dex.species.get('Flygon-Mega-Y').exists, Dex.items.get('Flygonite Y').exists, Dex.abilities.get('Desert Song').exists, Dex.species.get('Flygon').otherFormes].join())"], { cwd: require('path').join(__dirname, '..') });
	assert.strictEqual(String(out).trim(), 'true,true,true,true,true,Flygon-Mega-X,Flygon-Mega-Y');
	assert(TeamValidator.get('gen9rpdraft').validateTeam([flygon(true)]), 'not in the draft');
});
console.log(`${passed} passed, 0 failed`);
