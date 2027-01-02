'use strict';
/** The bot expects the ability a Pokemon is played with, and no Meteor Beam without its Power Herb (the owner, 1 Jan 2027).  node test/bot-reads.test.js */
const assert = require('assert');
const calc = require('@smogon/calc');
const { BattleAI } = require('../src/ai');
const { BattleState } = require('../src/battle');
const RS = require('../src/role-sets');
const { onlySets } = require('../src/staples');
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

// A Mega is built for what it becomes (the owner, on a Mega Meganium with Earthquake: "no weather ball/ep?").
const asMega = (species, item, ability, moves, nature = 'Adamant', evs = { hp: 252, atk: 252, spd: 4 }) => RS.buildForMega(dex, { species, item, ability, moves, nature, evs });
const meganium = asMega('Meganium', 'Meganiumite', 'Overgrow', ['Petal Blizzard', 'Swords Dance', 'Earthquake', 'Knock Off']);
assert(meganium.moves.includes('Solar Nectar') && meganium.moves.includes('Weather Ball') && meganium.moves.length === 4, meganium.moves.join('/'));
assert(meganium.nature === 'Modest' && meganium.evs.spa === 252 && !meganium.evs.atk);
const pidgeot = asMega('Pidgeot', 'Pidgeotite', 'Big Pecks', ['Brave Bird', 'Roost', 'U-turn', 'Double-Edge']);
assert(pidgeot.moves.includes('Hurricane') && pidgeot.nature === 'Timid' && pidgeot.evs.spe === 252, JSON.stringify(pidgeot));
const lopunny = ['Close Combat', 'Fake Out', 'Triple Axel', 'Hustle Up'];
assert.deepStrictEqual(asMega('Lopunny', 'Lopunnite', 'Limber', [...lopunny], 'Jolly').moves, lopunny, 'one that was right stays');
for (const own of onlySets('gen9rpou', 'Meganium')) assert(own.moves.includes('Weather Ball') && own.moves.includes('Earth Power'));
// And the bot counts on its sun when it picks a move.
const sol = ai.foePokemon(gen, { ...foe('Meganium-Mega'), ability: 'Mega Sol' });
const into = (name, move) => ai.damagePct(gen, sol, new calc.Pokemon(gen, name, { evs: { hp: 252 } }), move, new calc.Field());
assert(into('Ferrothorn', 'Weather Ball') > 100 && into('Ferrothorn', 'Weather Ball') > into('Ferrothorn', 'Earth Power'), `Weather Ball ${into('Ferrothorn', 'Weather Ball')}`);
// On the turn it evolves it already thinks as the Mega: Weather Ball into the Ferrothorn of that game, never Earth Power.
{
	const state = new BattleState('t');
	state.myPlayer = 'p1';
	state.gen = 9;
	for (const line of ['player|p1|Bot|1|', 'player|p2|T|1|', 'switch|p1a: Meganium|Meganium|364/364', 'switch|p2a: Ferrothorn|Ferrothorn|100/100', 'turn|1']) state.line(line.split('|'));
	const names = ['Solar Nectar', 'Weather Ball', 'Earth Power', 'Synthesis'];
	const moves = names.map(move => ({ move, id: move.toLowerCase().replace(/ /g, ''), pp: 16, maxpp: 16, target: 'normal', disabled: false }));
	const side = { name: 'Bot', id: 'p1', pokemon: [{ ident: 'p1: Meganium', details: 'Meganium', condition: '364/364', active: true, stats: { atk: 169, def: 236, spa: 291, spd: 237, spe: 196 },
		moves: moves.map(m => m.id), baseAbility: 'overgrow', ability: 'overgrow', item: 'meganiumite', pokeball: 'pokeball' }] };
	const seen = ai.megaOf(side.pokemon[0]);
	assert(seen.name === 'Meganium-Mega' && seen.ability === 'Mega Sol' && seen.stats.spa > 400, JSON.stringify(seen));
	for (let i = 0; i < 5; i++) assert.strictEqual(ai.decide({ active: [{ moves, canMegaEvo: true }], side }, state), 'move 2 mega');
}
// An ability given here is expected, whatever Smogon's numbers say of the official one: Gengar has Levitate in RP (not in OU).
const reads = format => {
	const bot = new BattleAI({ difficulty: 'stockfish' });
	bot.setFormat(format);
	bot.setUsage({ Gengar: { abilities: { 'Cursed Body': 1 } } });
	return bot.damageToFoe(gen, new calc.Pokemon(gen, 'Iron Treads', { evs: { atk: 252 } }), foe('Gengar'), 'Earthquake', new calc.Field());
};
assert(reads('gen9rpou') < 40 && reads('gen9ou') > 100, `Earthquake into Gengar: ${reads('gen9rpou')} / ${reads('gen9ou')}`);
// And the bots' own use it: nearly always where it is plainly better, seldom over a Regenerator.
const share = (name, from, to) => {
	const builder = new TeamBuilder();
	const ctx = { dex, format: { id: 'gen9rpou' } };
	let n = 0;
	for (let i = 0; i < 400; i++) {
		const set = { ability: from };
		builder.considerOurAbilities(ctx, dex.species.get(name), set, rng);
		if (set.ability === to) n++;
	}
	return n / 400;
};
assert(share('Gengar', 'Cursed Body', 'Levitate') > 0.8, 'Gengar with Levitate');
assert(share('Florges', 'Flower Veil', 'Unaware') > 0.8, 'Florges with Unaware');
assert(share('Slowking', 'Regenerator', 'Unaware') < 0.5, 'Slowking keeps Regenerator');

// A Choice item and a boost: only with Trick, never clicked while it holds the item, and a set the bots may run.
const plot = ['Shadow Ball', 'Focus Blast', 'Sludge Wave', 'Nasty Plot'];
const noTrick = fixed('Gengar', 'Choice Scarf', 'Levitate', [...plot]);
assert(!(RS.CHOICE_ITEMS.includes(dex.items.get(noTrick.item).id) && noTrick.moves.includes('Nasty Plot')), JSON.stringify(noTrick));
const withTrick = fixed('Gengar', 'Choice Scarf', 'Levitate', ['Shadow Ball', 'Focus Blast', 'Trick', 'Nasty Plot']);
assert(withTrick.item === 'Choice Scarf' && withTrick.moves.includes('Nasty Plot'), JSON.stringify(withTrick));
const pairs = new Set();
for (let i = 0; i < 60; i++) {
	const made = { species: 'Gengar', item: 'Choice Scarf', ability: 'Levitate', moves: ['Shadow Ball', 'Focus Blast', 'Sludge Wave', 'Trick'] };
	assert(RS.trickBoost(dex, made, { rng }) && made.moves.slice(2).join() === 'Trick,Nasty Plot', JSON.stringify(made));
	pairs.add(made.moves.slice(0, 2).join());
}
assert(pairs.has('Shadow Ball,Focus Blast'), [...pairs].join(' / '));
const band = { species: 'Weavile', item: 'Choice Band', ability: 'Pickpocket', moves: ['Triple Axel', 'Knock Off', 'Ice Shard', 'Low Kick'] };
assert(!RS.trickBoost(dex, band, { rng }) && band.moves.length === 4, 'no Trick, no change');

const gengar = new calc.Pokemon(gen, 'Gengar', { item: 'Choice Scarf', nature: 'Timid', evs: { spa: 252, spe: 252 } });
const trick = (species, { incoming = 20, first = true, moves = [] } = {}) => {
	const them = foe(species);
	for (const m of moves) them.moves.add(m);
	return ai.statusScore(gen, 'Trick', gengar, ai.foePokemon(gen, them), { turn: 3, hazards: {}, foes: () => [them], foeTeam: () => [them] }, incoming,
		{ foes: [them], field: new calc.Field(), entry: { item: 'Choice Scarf' }, movesFirst: first });
};
assert(trick('Blissey') >= 58, `a wall: ${trick('Blissey')}`);
assert(trick('Infernape', { moves: ['Close Combat', 'U-turn', 'Flare Blitz', 'Mach Punch'] }) <= -20, 'no gift to an attacker');
assert(trick('Dragonite', { moves: ['Dragon Dance'] }) >= 50, 'into a Dragon Dance');
assert(trick('Dragonite', { moves: ['Dragon Dance'], first: false }) < 0, 'not when it dances first');
for (const [item, wanted] of [['Choice Scarf', false], ['Leftovers', true]]) {
	const bot = new BattleAI({ difficulty: 'stockfish' });
	bot.setFormat('gen9rpou');
	bot.statusScore = (g, name) => (/Nasty Plot/.test(name) ? 500 : -100);
	const state = new BattleState('t');
	state.myPlayer = 'p1';
	state.gen = 9;
	for (const line of ['player|p1|Bot|1|', 'player|p2|T|1|', 'switch|p1a: Gengar|Gengar, L100|261/261', 'switch|p2a: X|Blissey, L100|100/100']) state.line(['', ...line.split('|')].slice(1));
	const list = ['Shadow Ball', 'Focus Blast', 'Trick', 'Nasty Plot'].map(m => ({ move: m, id: dex.moves.get(m).id, pp: 8, maxpp: 8, target: 'normal', disabled: false }));
	const entry = { ident: 'p1: Gengar', details: 'Gengar, L100', condition: '261/261', active: true, stats: { atk: 121, def: 156, spa: 359, spd: 187, spe: 350 }, moves: list.map(m => m.id), item: dex.items.get(item).id, ability: 'levitate', baseAbility: 'levitate' };
	const choice = bot.decide({ active: [{ moves: list }], side: { id: 'p1', name: 'Bot', pokemon: [entry] } }, state);
	assert.strictEqual(/^move 4/.test(choice), wanted, `${item}: ${choice}`);
}
// Ceaseless Edge lays Spikes with the hit: the click while there is a layer to lay, unless something else knocks out.
const samurottUses = (species, { spikes = 0, hp = 100 } = {}) => {
	const bot = new BattleAI({ difficulty: 'stockfish' });
	bot.setFormat('gen9rpou');
	const state = new BattleState('t');
	state.myPlayer = 'p1';
	state.gen = 9;
	for (const line of ['player|p1|Bot|1|', 'player|p2|T|1|', 'poke|p2|Garchomp, L100|', 'poke|p2|Blissey, L100|', 'poke|p2|Heatran, L100|', 'poke|p2|Zapdos, L100|', `poke|p2|${species}, L100|`,
		'switch|p1a: S|Samurott-Hisui, L100|321/321', `switch|p2a: X|${species}, L100|${hp}/100`, 'turn|3']) state.line(['', ...line.split('|')].slice(1));
	if (spikes) state.hazards.p2 = { Spikes: spikes };
	const list = ['Razor Shell', 'Knock Off', 'Ceaseless Edge', 'Aqua Jet'].map(m => ({ move: m, id: dex.moves.get(m).id, pp: 8, maxpp: 8, target: 'normal', disabled: false }));
	const entry = { ident: 'p1: S', details: 'Samurott-Hisui, L100', condition: '321/321', active: true, stats: { atk: 315, def: 196, spa: 212, spd: 166, spe: 295 }, moves: list.map(m => m.id), item: 'lifeorb', ability: 'sharpness', baseAbility: 'sharpness' };
	return list[+bot.decide({ active: [{ moves: list }], side: { id: 'p1', name: 'Bot', pokemon: [entry] } }, state).match(/^move (\d)/)[1] - 1].move;
};
for (const species of ['Corviknight', 'Rotom-Wash', 'Volcanion']) assert.strictEqual(samurottUses(species), 'Ceaseless Edge', species);
assert.strictEqual(samurottUses('Heatran'), 'Razor Shell', 'the knockout first');
assert.strictEqual(samurottUses('Corviknight', { spikes: 3 }), 'Razor Shell', 'nothing left to lay');
assert.strictEqual(samurottUses('Clefable'), 'Razor Shell', 'not a resisted hit over more than twice the damage');
// A bounced or copied move is not one of its four (Mega Clefable, 2 Jan 2027); its own moves still are.
const clefable = new BattleState('t');
clefable.myPlayer = 'p1';
clefable.gen = 9;
for (const line of ['player|p1|Bot|1|', 'player|p2|T|1|', 'switch|p1a: R|Rotom-Wash, L100|304/304', 'switch|p2a: C|Clefable, L100|100/100', 'turn|1',
	'move|p2a: C|Stealth Rock||[from] ability: Magic Bounce', 'move|p2a: C|Defog|p1a: R|[from] ability: Magic Bounce', 'move|p2a: C|Will-O-Wisp|p1a: R|[from] move: Copycat',
	'move|p2a: C|Moonblast|p1a: R', 'move|p2a: C|Outrage|p1a: R|[from] lockedmove']) clefable.line(['', ...line.split('|')].slice(1));
assert.deepStrictEqual([...Object.values(clefable.opponent).find(Boolean).moves], ['Moonblast', 'Outrage']);
// Poltergeist hits whatever holds an item: one not seen yet counts, and so does a Mega Stone; a bare target doesn't (2 Jan 2027).
{
	const calc = require('@smogon/calc');
	const bot = new BattleAI({ difficulty: 'stockfish' });
	bot.setFormat('gen9rpou');
	const gen = bot.gen(9);
	const foe = (species, more) => bot.foePokemon(gen, { species, hp: 100, maxhp: 100, moves: new Set(), boosts: {}, ...more });
	const mine = (species, item) => bot.myPokemon(gen, { details: species, condition: '343/343', stats: { atk: 394, def: 317, spa: 149, spd: 236, spe: 186 }, item, ability: 'technician' }, null);
	const hit = target => bot.damagePct(gen, foe('Gourgeist-Super'), target, 'Poltergeist', new calc.Field({}));
	assert(hit(mine('Scizor-Mega', 'scizorite')) > 15, 'a Mega Stone is an item');
	assert.strictEqual(hit(mine('Scizor', '')), 0, 'nothing held');
	assert(hit(foe('Cresselia')) > 15, 'an item not seen yet');
	assert.strictEqual(hit(foe('Cresselia', { itemGone: true })), 0, 'its item is gone');
}
// Types changed or added in battle count: two Close Combats went into a Florges a Gourgeist had made part Ghost (2 Jan 2027).
{
	const calc = require('@smogon/calc');
	const bot = new BattleAI({ difficulty: 'stockfish' });
	bot.setFormat('gen9rpou');
	const gen = bot.gen(9);
	const after = (species, ...more) => {
		const state = new BattleState('battle-gen9rpou-1');
		state.myPlayer = 'p1';
		state.gen = 9;
		for (const line of ['player|p1|Bot|1|', 'player|p2|T|1|', 'switch|p1a: Z|Zamazenta, L100|325/325', `switch|p2a: X|${species}, L100|100/100`, ...more]) state.line(['', ...line.split('|')].slice(1));
		return state;
	};
	const hit = (move, species, ...more) => bot.damagePct(gen, new calc.Pokemon(gen, 'Zamazenta'), bot.foePokemon(gen, Object.values(after(species, ...more).opponent).find(Boolean)), move, new calc.Field({}));
	const near = (a, b) => assert(Math.abs(a - b) < Math.max(1, b * 0.03), `${a} is not ${b}`);
	const ghost = '-start|p2a: X|typeadd|Ghost|[from] ability: Harvest Lantern|[of] p1a: G';
	assert(hit('Close Combat', 'Florges') > 15);
	assert.strictEqual(hit('Close Combat', 'Florges', ghost), 0, 'one type and Ghost');
	assert.strictEqual(hit('Close Combat', 'Ferrothorn', ghost), 0, 'two types and Ghost');
	near(hit('Crunch', 'Ferrothorn', ghost), 2 * hit('Crunch', 'Ferrothorn'));
	near(hit('Iron Head', 'Ferrothorn', ghost), hit('Iron Head', 'Ferrothorn'));
	near(hit('Close Combat', 'Ferrothorn', ghost, 'switch|p2a: X|Ferrothorn, L100|100/100'), hit('Close Combat', 'Ferrothorn'));
	near(hit('Crunch', 'Kingambit', '-start|p2a: X|typechange|Steel'), 2 * hit('Crunch', 'Kingambit'));
	assert.strictEqual(hit('Earthquake', 'Ferrothorn', '-start|p2a: X|typechange|Flying'), 0);
	near(hit('Close Combat', 'Florges', '-start|p2a: X|typechange|[from] move: Reflect Type|[of] p1a: Z'), hit('Close Combat', 'Florges', '-start|p2a: X|typechange|Fighting'));
	// And it is not the move it picks.
	for (const [line, no] of [[null, 'Crunch'], [ghost, 'Close Combat']]) {
		const list = ['Close Combat', 'Crunch', 'Iron Defense', 'Roar'].map(m => ({ move: m, id: dex.moves.get(m).id, pp: 8, maxpp: 8, target: 'normal', disabled: false }));
		const entry = { ident: 'p1: Z', details: 'Zamazenta, L100', condition: '325/325', active: true, stats: { atk: 339, def: 359, spa: 128, spd: 266, spe: 412 }, moves: list.map(m => m.id), item: 'leftovers', ability: 'dauntlessshield', baseAbility: 'dauntlessshield' };
		const state = after('Blissey', ...(line ? [line] : []), 'turn|3');
		const choice = bot.decide({ active: [{ moves: list }], side: { id: 'p1', name: 'Bot', pokemon: [entry] } }, state);
		assert.notStrictEqual(list[+choice.match(/^move (\d)/)[1] - 1].move, no, `${line}: ${choice}`);
	}
}
// A set that names no ability gets the one players run: a Flame Orb Ursaluna had Unnerve (2 Jan 2027).
{
	const { TeamBuilder } = require('../src/teambuilder');
	const builder = new TeamBuilder();
	builder.usage.set('gen9rpou', { Ursaluna: { abilities: { Guts: 0.98, Bulletproof: 0.02 } }, Excadrill: { abilities: { 'Sand Rush': 0.75, 'Mold Breaker': 0.25 } } });
	const ctx = builder.context('gen9rpou');
	const gets = (name, item) => {
		const species = ctx.dex.species.get(name);
		return [...new Set(Array.from({ length: 300 }, () => builder.likelyAbility(ctx, species, Object.values(species.abilities), Math.random, item)))].sort().join();
	};
	assert.strictEqual(gets('Ursaluna'), 'Guts');
	assert.strictEqual(gets('Excadrill'), 'Mold Breaker,Sand Rush');
	assert.strictEqual(gets('Gliscor', 'Toxic Orb'), 'Poison Heal', 'no usage: what the orb is for');
	assert(ctx.dex.species.get('Snorlax') && gets('Snorlax').split(',').length > 1, 'nothing known: any of its own');
}
console.log('bot reads: all checks passed');
