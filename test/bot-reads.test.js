'use strict';
/** The bot expects the ability a Pokemon is played with, and no Meteor Beam without its Power Herb (the owner, 1 Jan 2027).  node test/bot-reads.test.js */
const assert = require('assert');
const calc = require('@smogon/calc');
const { BattleAI } = require('../src/ai');
const { BattleState } = require('../src/battle');
const RS = require('../src/role-sets');
const dex = require('../src/rp-dex')();
const gen = calc.Generations.get(9);

const ai = new BattleAI({ difficulty: 'stockfish' });
ai.setFormat('gen9rpou');
const foe = species => {
	const state = new BattleState('t');
	state.myPlayer = 'p1';
	state.gen = 9;
	for (const line of ['player|p1|Bot|1|', 'player|p2|T|1|', 'switch|p1a: Empoleon|Empoleon, L100|372/372', `switch|p2a: X|${species}, L100|100/100`]) state.line(['', ...line.split('|')].slice(1));
	return Object.values(state.opponent).find(Boolean);
};
// Empoleon in on an unrevealed Cinderace: Libero's High Jump Kick is a knockout.
const cinderace = ai.foePokemon(gen, foe('Cinderace'));
assert.strictEqual(cinderace.ability, 'Libero');
const empoleon = new calc.Pokemon(gen, 'Empoleon', { nature: 'Modest', evs: { hp: 252, spa: 252 } });
assert(ai.damagePct(gen, cinderace, empoleon, 'High Jump Kick', new calc.Field()) >= 100, 'High Jump Kick knocks Empoleon out');
assert(ai.foeAttacks(gen, foe('Cinderace')).includes('High Jump Kick'), 'and it is expected');
// What the battle has shown wins.
assert.strictEqual(ai.foePokemon(gen, { ...foe('Cinderace'), ability: 'Blaze' }).ability, 'Blaze');

// Sets: Meteor Beam comes with the herb, or goes when the item has to stay.
const fixed = (species, item, ability, moves) => RS.repairSet(dex, { species, item, ability, moves, nature: 'Modest', evs: { spa: 252, spe: 252 } }, {});
const moth = ['Meteor Beam', 'Fiery Dance', 'Sludge Wave', 'Energy Ball'];
assert.strictEqual(fixed('Iron Moth', 'Life Orb', 'Quark Drive', [...moth]).item, 'Power Herb');
assert.strictEqual(fixed('Iron Moth', 'Power Herb', 'Quark Drive', [...moth]).item, 'Power Herb');
const mega = fixed('Glimmora', 'Glimmoranite', 'Toxic Debris', ['Meteor Beam', 'Sludge Wave', 'Earth Power', 'Spikes']);
assert(mega.item === 'Glimmoranite' && !mega.moves.includes('Meteor Beam') && mega.moves.length === 4, JSON.stringify(mega));
const minior = fixed('Minior', 'Miniorite', 'Shields Down', ['Meteor Beam', 'Psychic', 'Earth Power', 'Calm Mind']);
assert(minior.item === 'Miniorite' && minior.moves.includes('Meteor Beam'), 'Meteor Storm needs no herb');
let seed = 7;
const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const name of ['Armarouge', 'Glimmora', 'Iron Jugulis', 'Iron Moth', 'Archaludon']) {
	for (const { role } of RS.roleSets(dex, name)) {
		for (const archetype of ['hyper offense', 'stall']) {
			const set = RS.buildSet(dex, name, { role, rng, archetype });
			assert(!set.moves.includes('Meteor Beam') || set.item === 'Power Herb', `${name}: ${JSON.stringify(set)}`);
		}
	}
}

// In play: with the herb it is a hit now, without it is not; rain and sun count.
const later = (move, item, ability = 'Stamina', weather) => ai.landsLater(dex.moves.get(move), { item, ability }, new calc.Field(weather ? { weather } : {}));
assert.strictEqual(later('Meteor Beam', 'Power Herb'), false);
assert.strictEqual(later('Meteor Beam', ''), true);
assert.strictEqual(later('Meteor Beam', '', 'Meteor Storm'), false);
assert.strictEqual(later('Meteor Beam', 'Miniorite', 'Shields Down'), false);
assert.strictEqual(later('Electro Shot', 'Leftovers'), true);
assert.strictEqual(later('Electro Shot', 'Leftovers', 'Stamina', 'Rain'), false);
assert.strictEqual(later('Solar Beam', '', 'Blaze', 'Sun'), false);
assert.strictEqual(later('Flash Cannon', ''), false);

// Steel Roller fails with no terrain up (the owner, 1 Jan 2027: "bot gave registeel STEELROLLER"): in no set, and not clicked.
const roller = fixed('Registeel', 'Leftovers', 'Clear Body', ['Steel Roller', 'Stealth Rock', 'Toxic', 'Rest']);
assert(roller.moves.length === 4 && !roller.moves.includes('Steel Roller'), JSON.stringify(roller));
const { Teams, Dex } = require('pokemon-showdown');
const wall = require('../src/stall-builder').profile(Dex.forFormat('gen9rpou'), Dex.forFormat('gen9rpou').species.get('Registeel'));
assert(wall.attacks.length && !wall.attacks.some(([m]) => m.id === 'steelroller'), 'nor on a stall team');
const random = Teams.getGenerator('gen9rprandombattle', [1, 2, 3, 4]);
for (let i = 0; i < 250; i++) for (const set of random.getTeam()) assert(!set.moves.some(m => /^steel ?roller$/i.test(m)), `RP Random Battle: ${set.species}`);

// Air Balloon "can be neat but it has logic": one a team, on somebody Ground hurts, never on a wall or a Flying type.
const { TeamBuilder } = require('../src/teambuilder');
const builder = new TeamBuilder();
const ctx = builder.context('gen9rpou');
const held = (...sets) => builder.balloons(ctx, sets.map(([species, ability, ...moves]) => ({ name: species, species, ability, item: 'Air Balloon', moves, nature: 'Jolly', evs: {} })))
	.filter(set => set.item === 'Air Balloon').map(set => set.species);
const tinkaton = ['Tinkaton', 'Mold Breaker', 'Gigaton Hammer', 'Stealth Rock', 'Knock Off', 'Encore'];
const ceruledge = ['Ceruledge', 'Flash Fire', 'Swords Dance', 'Bitter Blade', 'Shadow Sneak', 'Close Combat'];
const pecharunt = ['Pecharunt', 'Poison Puppeteer', 'Malignant Chain', 'Shadow Ball', 'Parting Shot', 'Recover'];
assert.deepStrictEqual(held(tinkaton, pecharunt, ceruledge), ['Ceruledge'], 'the three of 1 January');
assert.deepStrictEqual(held(tinkaton), ['Tinkaton']);
assert.deepStrictEqual(held(pecharunt), [], 'a wall');
assert.deepStrictEqual(held(ceruledge, ['Heatran', 'Flash Fire', 'Magma Storm', 'Earth Power', 'Flash Cannon', 'Taunt']), ['Heatran'], '4x first');
assert.deepStrictEqual(held(['Corviknight', 'Pressure', 'Brave Bird', 'U-turn', 'Body Press', 'Defog'], ['Weavile', 'Pressure', 'Knock Off', 'Ice Shard', 'Triple Axel', 'Swords Dance']), [], 'not weak to Ground');
// In play it is immune while the balloon is there, and the bot counts on it.
const quake = item => ai.damagePct(gen, new calc.Pokemon(gen, 'Garchomp'), new calc.Pokemon(gen, 'Heatran', { item }), 'Earthquake', new calc.Field());
assert(quake('Air Balloon') === 0 && quake('Leftovers') > 100, 'Earthquake into a balloon');

// Moves are judged with the ability, every hit and the job they do (the owner: "the bot always click super power on samurott hisui").
const power = (name, ability) => RS.hitPower(dex.moves.get(name), ability) * RS.abilityPower(dex.moves.get(name), ability);
assert(power('Sacred Sword', 'Sharpness') > power('Superpower', 'Sharpness') && power('Triple Axel') === 120 && power('Dragon Darts') === 100);
const samurott = ctx.dex.species.get('Samurott-Hisui');
for (let i = 0; i < 60; i++) {
	const set = builder.dressSet(ctx, samurott, { moves: ['Razor Shell', 'Ceaseless Edge', 'Sucker Punch', 'Knock Off'], item: 'Assault Vest', ability: 'Sharpness', nature: 'Adamant', evs: { atk: 252 } }, Math.random, {});
	assert(set.moves.includes('Ceaseless Edge') && !set.moves.includes('Superpower'), set.moves.join('/'));
	const weavile = builder.dressSet(ctx, ctx.dex.species.get('Weavile'), { moves: ['Triple Axel', 'Knock Off', 'Ice Shard', 'Pursuit'], item: 'Choice Band', ability: 'Pressure', nature: 'Adamant', evs: { atk: 252 } }, Math.random, {});
	assert(weavile.moves.includes('Triple Axel') && weavile.moves.includes('Pursuit'), weavile.moves.join('/'));
}
// A Z-Crystal with its move, or the crystal of a move it has.
assert.strictEqual(fixed('Cinderace', 'Fightinium Z', 'Libero', ['Swords Dance', 'Pyro Ball', 'Double-Edge', 'Sucker Punch']).item, 'Firium Z');
assert.strictEqual(fixed('Cinderace', 'Fightinium Z', 'Libero', ['Swords Dance', 'Pyro Ball', 'High Jump Kick', 'Sucker Punch']).item, 'Fightinium Z');
console.log('bot reads: all checks passed');
