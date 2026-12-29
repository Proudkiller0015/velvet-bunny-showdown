'use strict';
/**
 * Pokémon Daybreak's own moves and Mega Stones (data/velvet/partner-daybreak.js), each doing in a battle what
 * its text says, and its Pokemon as the game has them.
 *
 *   node test/partner-daybreak.test.js
 */

const kit = require('./partner-kit');
const { TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use } = kit;
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const { ABILITIES, MOVES, STONES } = require('pokemon-showdown/dist/data/velvet/partner-daybreak.js');
const GAME = partner.formatId('daybreak');

const EVS = { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const legal = (species, item, format, moves = ['protect'], extra = {}) => TeamValidator.get(format).validateTeam([{ ...mon(species, item, moves), evs: EVS, ...extra }]);
/** One with nothing in the way. */
const plain = (species, moves = ['splash'], extra = {}) => mon(species, '', moves, { ...PLAIN, ...extra });

// ---- Who is here.
kit.now = 'the Pokemon';
{
	const members = partner.speciesOf('daybreak').map(id => dex.species.get(id));
	is(members.length, 39, '39 to pick, and seven Megas');
	const EON = { Water: 'Vaporeon', Electric: 'Jolteon', Fire: 'Flareon', Psychic: 'Espeon', Dark: 'Umbreon', Grass: 'Leafeon', Ice: 'Glaceon', Fairy: 'Sylveon' };
	const dualeons = members.filter(s => Object.values(EON).includes(s.prevo));
	is(dualeons.length, 28, '28 Dualeons');
	is(new Set(dualeons.map(s => s.types.slice().sort().join())).size, 28, 'one for each two of the eight types');
	is(new Set(dualeons.map(s => s.num)).size, 28, 'each with a number of its own');
	for (const s of dualeons) {
		is(s.bst, s.name === 'Eclipseon' ? 530 : 525, `${s.name} has the stats of an Eeveelution`); // (Eclipseon five more, in the game too)
		ok(s.types.some(type => EON[type] === s.prevo), `${s.name} evolves from one of its types`);
		is(legal(s.name, '', GAME, ['protect', 'tackle'].filter(m => dex.species.getLearnsetData(s.id).learnset[m]), { ability: Object.values(s.abilities).find(a => a !== 'Snow Cloak') }), null, `${s.name} is legal`);
	}
	// By the game's wiki: slips of the data that were put right.
	const learns = (id, move) => !!dex.species.getLearnsetData(id).learnset[move];
	ok(learns('pulseon', 'reflect') && learns('noctiveon', 'aerialace') && !learns('aromeon', 'vanish'), 'moves spelled wrongly');
	is(dex.species.get('blaneon').abilities, { 0: 'Flash Fire', 1: 'Snow Cloak', H: 'Sheer Force' }, "Blaneon's abilities");
	const armira = dex.species.get('Sandridger-Armira');
	is([armira.baseSpecies, armira.forme, armira.num, armira.prevo], ['Sandridger', 'Armira', dex.species.get('sandridger').num, 'Sandslash-Alola'], 'Sandridger-Armira is a form of Sandridger');
	ok(TeamValidator.get(GAME).validateTeam(['Sandridger', 'Sandridger-Armira'].map(name => ({ ...mon(name, '', ['protect']), evs: EVS }))).some(p => /Species Clause/.test(p)), 'and one Pokemon with it');
}

// ---- The stones.
kit.now = 'the stones';
is(Object.keys(STONES).length, 7, '7 of them');
for (const id of Object.keys(STONES)) {
	const { of, name, into = `${of}-Mega` } = STONES[id];
	const mega = dex.species.get(into);
	ok(mega.exists && mega.isMega && mega.battleOnly === of && mega.requiredItem === name, `${of} has the Mega`);
	const b = battle(mon(of, name), wall());
	const log = turn(b, 'move 1 mega');
	ok(b.me.species.name === mega.name && b.me.ability === dex.toID(mega.abilities[0]) && log.includes('|-mega|p1a: '), `${name}: ${b.me.species.name}`);
	is(b.me.getTypes(), mega.types, `${mega.name}: its types`);
	is(b.me.baseStoredStats.spd, 2 * mega.baseStats.spd + 31 + 5, `${mega.name}: its stats`);
	const kept = battle(mon(of, name), wall(['knockoff']));
	turn(kept);
	ok(kept.me.item === id || kept.me.fainted, `${name} cannot be knocked off`);
	for (const format of [GAME, kit.FORMAT]) {
		is(legal(of, name, format), null, `${of} with ${name} in ${format}`);
		is(legal(mega.name, name, format), null, `or named ${mega.name}`);
	}
	ok(legal(mega.name, '', kit.FORMAT), `${mega.name} without it is nothing`);
	ok(legal(of, name, 'gen9nationaldex'), 'and nowhere else');
	if (!dex.species.get(of).game) ok(legal(of, '', GAME), `${of} without it is no Pokemon of Daybreak's`);
}
is(battle(mon('Tyranitar', 'Tyranitarite Armira'), wall()).me.canMegaEvo, null, "Tyranitar has no use for Tyranitar-Armira's stone");
is(battle(mon('Tyranitar-Armira', 'Tyranitarite'), wall()).me.canMegaEvo, null, 'nor the other way round');
is(battle(mon('Venusaur', 'Venusaurite'), wall()).me.canMegaEvo, 'Venusaur-Mega', "and Venusaur's own still works");
{
	const b = battle(mon('Tyranitar-Armira', 'Tyranitarite Armira', ['splash'], PLAIN), wall());
	turn(b, 'move 1 mega');
	is(b.field.weather, 'sunnyday', 'Drought sets off on Mega Evolving');
	const c = battle(mon('Sceptile-Armira', 'Sceptilite Armira'), wall());
	turn(c, 'move 1 mega');
	is(c.field.terrain, 'electricterrain', 'and Electric Surge');
}
console.log(`  ${Object.keys(STONES).length} stones: each Mega Evolves its Pokemon`);

// ---- The moves.
/** p1's hit with a move that has a chance of something: with luck and without. */
const chance = (move, seen) => [true, false].map(lucky => seen(use(plain('Mew'), move, wall(), { lucky }).b.foe));
/** That a secondary has this chance, and that Shield Dust stops it. */
const secondary = (move, of) => is(dex.moves.get(move).secondaries.map(s => s.chance), [of], `${of}%`);
const flinch = move => {
	secondary(move, 20);
	const { b, log } = use(plain('Electrode'), move, wall(['tackle']), { lucky: true });
	ok(log.includes('|cant|p2a: Blissey|flinch') && b.me.hp === b.me.maxhp, 'the target flinches');
	ok(!use(plain('Electrode'), move, wall(['tackle'])).log.includes('flinch'), 'not every time');
	const helmet = use(plain('Electrode'), move, wall(['splash'], { item: 'Rocky Helmet' })).b.me;
	ok(helmet.hp < helmet.maxhp, 'it makes contact');
};
const MOVE_TESTS = {
	taserstrike() {
		const hit = ability => use(plain('Mew'), 'taserstrike', mon('Snorlax', '', ['splash'], { ability })).damage;
		ok(hit('No Ability') > 0, 'it hits');
		is([hit('Volt Absorb'), hit('Lightning Rod')], [hit('No Ability'), hit('No Ability')], 'and an ability is no help');
		is(use(plain('Mew'), 'thunderpunch', mon('Snorlax', '', ['splash'], { ability: 'Volt Absorb' })).damage, 0, 'as it is against another');
		is(use(plain('Mew'), 'taserstrike', plain('Golem')).damage, 0, 'the type still counts');
	},
	fairyrush() {
		flinch('fairyrush');
		is([dex.moves.get('fairyrush').basePower, dex.moves.get('fairyrush').accuracy], [100, 75], '100 power, 75%');
		is(use(plain('Mew'), 'fairyrush', plain('Dragonite')).hits[0].mod, 1, 'Fairy');
	},
	frostrush() {
		flinch('frostrush');
		is(use(plain('Mew'), 'frostrush', plain('Dragonite')).hits[0].mod, 2, 'Ice');
	},
	blazingshuriken() {
		const counts = new Set();
		for (let i = 1; i < 40; i++) counts.add(use(plain('Mew'), 'blazingshuriken', wall(), { seed: [i, 2, 3, 4] }).hits.length);
		is([...counts].sort(), [2, 3, 4, 5], 'two to five times');
		is(use(plain('Mew', [], { ability: 'Skill Link' }), 'blazingshuriken').hits.length, 5, 'five with Skill Link, which Greninja-Armira has');
		near(use(plain('Mew'), 'blazingshuriken').hits[0].damage, use(plain('Mew'), 'flamecharge').damage * 30 / 50, '30 power each', 0.05);
		const helmet = use(plain('Mew'), 'blazingshuriken', wall(['splash'], { item: 'Rocky Helmet' })).b.me;
		is(helmet.hp, helmet.maxhp, 'no contact');
	},
	bulletswing() {
		const speeds = [[99, 40], [100, 60], [199, 60], [200, 80], [300, 120], [400, 150], [900, 150]];
		for (const [speed, power] of speeds) {
			const b = battle(plain('Mew', ['bulletswing']), wall());
			b.me.storedStats.spe = speed;
			b.foe.storedStats.spe = 100;
			const move = b.dex.getActiveMove('bulletswing');
			is(move.basePowerCallback.call(b, b.me, b.foe, move), power, `${speed} against 100`);
		}
		const b = battle(plain('Mew', ['bulletswing']), wall());
		b.me.storedStats.spe = 200;
		b.foe.storedStats.spe = 100;
		b.me.setBoost({ spe: 2 });
		turn(b);
		const steel = use(plain('Mew'), 'irontail');
		near(b.dealt[0].damage, steel.damage * 1.5, 'stages count: 150 power, Steel');
	},
	freezingwater() {
		is(chance('freezingwater', foe => foe.boosts.atk), [-1, -1], 'one stage of Attack, always');
		is(use(plain('Mew'), 'freezingwater', wall(['splash'], { item: 'Covert Cloak' })).b.foe.boosts.atk, 0, 'a secondary effect');
		near(use(plain('Mew'), 'freezingwater', plain('Snorlax')).damage, use(plain('Mew'), 'scald', plain('Snorlax')).damage * 70 / 80, '70 power, special', 0.04);
		const helmet = use(plain('Mew'), 'freezingwater', wall(['splash'], { item: 'Rocky Helmet' })).b.me;
		ok(helmet.hp < helmet.maxhp, 'it makes contact');
	},
	turbodrive() {
		secondary('turbodrive', 30);
		is(chance('turbodrive', foe => foe.status), ['par', ''], 'paralysis, with luck');
		near(use(plain('Mew'), 'turbodrive').damage, use(plain('Mew'), 'thunderpunch').damage * 85 / 75, '85 power', 0.04);
	},
};
kit.run(MOVE_TESTS, Object.keys(MOVES), 'moves');

// ---- Cryo Shell, Mega Lapras's own.
kit.run({
	cryoshell() {
		const healed = (weather, item = '') => {
			const { b } = use(mon('Lapras', item, [], { ability: 'Cryo Shell' }), 'splash', wall(), { weather, before(b) { b.me.sethp(100); } });
			return (b.me.hp - 100) / Math.floor(b.me.baseMaxhp / 16);
		};
		is(['raindance', 'primordialsea', 'snowscape', 'hail', 'sunnyday', undefined].map(weather => healed(weather)), [1, 1, 1, 1, 0, 0], 'a sixteenth in rain and snow');
		is(healed('raindance', 'Utility Umbrella'), 0, 'not under an umbrella');
		is(healed('snowscape', 'Utility Umbrella'), 0, 'in snow neither');
	},
}, Object.keys(ABILITIES), 'abilities');

// ---- The other abilities are official ones: a few on their own Pokemon.
kit.now = 'the abilities';
{
	const start = (species, ability, seen) => seen(battle(mon(species, '', ['splash'], { ability }), wall()));
	is(start('Dynameon', 'Psychic Surge', b => b.field.terrain), 'psychicterrain', 'Dynameon');
	is(start('Aromeon', 'Grassy Surge', b => b.field.terrain), 'grassyterrain', 'Aromeon');
	is(start('Misteon', 'Misty Surge', b => b.field.terrain), 'mistyterrain', 'Misteon');
	is(start('Pospheon', 'Electric Surge', b => b.field.terrain), 'electricterrain', 'Pospheon');
	ok(/snow|hail/.test(start('Blizzeon', 'Snow Warning', b => b.field.weather)), 'Blizzeon');
	is(use(mon('Eclipseon', '', ['splash'], { ability: 'Magic Bounce' }), 'splash', wall(['toxic'])).b.foe.status, 'tox', 'Eclipseon turns Toxic back');
	is(use(mon('Sandridger-Armira', '', ['splash'], { ability: 'Earth Eater' }), 'splash', wall(['earthquake'])).b.dealt.length, 0, 'Sandridger-Armira eats Earthquake');
	is(use(mon('Gigalith-Armira', '', ['splash']), 'splash', wall(['earthquake'])).b.dealt.length, 0, 'Gigalith-Armira floats');
	ok(use(plain('Hazeon', [], { ability: 'Triage' }), 'drainingkiss', wall(['splash'], { evs: { ...EVS, spe: 252 }, nature: 'Jolly' })).log.indexOf('|move|p1a') < 30, 'Hazeon is first with Draining Kiss');
}

// ---- The Eeveelutions that evolve here are not fully evolved, so Eviolite works on them. Jolteon does not, and elsewhere none does.
kit.now = 'Eviolite';
for (const name of ['Vaporeon', 'Flareon', 'Espeon', 'Umbreon', 'Leafeon', 'Glaceon', 'Sylveon', 'Jolteon']) {
	const evolves = name !== 'Jolteon';
	is([dex.species.get(name).nfe, kit.Dex.species.get(name).nfe, kit.Dex.mod('gen9rp').species.get(name).nfe], [evolves, false, false], `${name}: nfe`);
	const taken = item => use(plain('Mew'), 'bodyslam', mon(name, item, ['splash'], PLAIN)).damage;
	near(taken('') / taken('Eviolite'), evolves ? 1.5 : 1, `${name} takes less`);
}

// ---- The server's player reckons with their moves, Bullet Swing by the two's Speed.
kit.now = 'the player';
{
	const { BattleAI } = require('../src/ai');
	const ai = new BattleAI({ difficulty: 'champion' });
	ai.setFormat('[Gen 9] Partner: Daybreak');
	const calc = require('@smogon/calc');
	const gen = new (require('@pkmn/data').Generations)(require('@pkmn/dex').Dex).get(9);
	const one = name => new calc.Pokemon(gen, name, { level: 100, nature: 'Serious', ability: 'No Ability', evs: {} });
	const thinks = (from, move, to) => ai.damagePct(gen, one(from), one(to), move, new calc.Field()) * one(to).maxHP() / 100;
	const rolled = (from, move, to) => use(plain(from), move, plain(to)).damage * 0.925;
	for (const [from, move, to] of [['Sandridger-Armira', 'Bullet Swing', 'Gigalith-Armira'], ['Sandridger-Armira', 'Bullet Swing', 'Hazeon'], ['Sandridger-Armira', 'Bullet Swing', 'Sceptile-Armira'],
		['Sceptile-Armira', 'Taser Strike', 'Murkeon'], ['Garchomp-Armira', 'Fairy Rush', 'Luneon'], ['Frosteon', 'Freezing Water', 'Misteon'], ['Radeon', 'Turbo Drive', 'Hazeon']]) {
		near(thinks(from, move, to), rolled(from, dex.toID(move), to), `${from}'s ${move} on ${to}`, 0.06);
	}
}
kit.done('partner-daybreak');
process.exit();
