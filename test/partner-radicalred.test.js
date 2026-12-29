'use strict';
/**
 * Pokémon Radical Red's own abilities, moves and Mega Stones (data/velvet/partner-radicalred.js), and its
 * Wishiwashi's schooling, each doing in a battle what its text says.
 *
 *   node test/partner-radicalred.test.js
 */

const kit = require('./partner-kit');
const { TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use } = kit;
const GAME = 'gen9partnerradicalred';
const { STONES, ABILITIES, MOVES } = require('pokemon-showdown/dist/data/velvet/partner-radicalred.js');

/** One with this ability, whatever it is. */
const has = (ability, moves = ['splash'], extra = {}) => mon('Snorlax', '', moves, { ability, ...extra });
const without = moves => has('No Ability', moves);
/** One of these Pokemon with no ability in the way. */
const plain = (species, moves = ['splash'], extra = {}) => mon(species, '', moves, { ...PLAIN, ...extra });

// ---- The stones.
kit.now = 'the stones';
is(Object.keys(STONES).length, 17, '17 of them');
for (const id of Object.keys(STONES)) {
	const { of, name, into = `${of}-Mega` } = STONES[id];
	const mega = dex.species.get(into);
	ok(mega.exists && mega.isMega && mega.battleOnly === of && mega.requiredItem === name, `${of} has a Mega: ${into}`);
	const b = battle(mon(of, name), wall());
	const log = turn(b, 'move 1 mega');
	ok(b.me.species.name === mega.name && b.me.ability === dex.toID(mega.abilities[0]) && log.includes('|-mega|p1a: '), `${name}: ${b.me.species.name}`);
	is(b.me.getTypes(), mega.types, `${mega.name}: its types`);
	is(b.me.baseStoredStats.spd, 2 * mega.baseStats.spd + 31 + 5, `${mega.name}: its stats`);
	const kept = battle(mon(of, name), wall(['knockoff']));
	turn(kept);
	ok(kept.me.item === id || kept.me.fainted, `${name} cannot be knocked off`);
	const legal = (species, item, format) => TeamValidator.get(format).validateTeam([{ ...mon(species, item, ['protect']), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }]);
	for (const format of [GAME, kit.FORMAT]) {
		is(legal(of, name, format), null, `${of} with ${name} in ${format}`);
		is(legal(mega.name, name, format), null, `or named ${mega.name}`);
	}
	ok(legal(mega.name, '', kit.FORMAT), `${mega.name} without it is nothing`);
	ok(legal(of, name, 'gen9nationaldex'), 'and nowhere else');
	if (!dex.species.get(of).game) ok(legal(of, '', GAME), `${of} without it is no Pokemon of Radical Red's`);
}
is(battle(mon('Centiskorch-Sevii', 'Centiskite RR'), wall()).me.canMegaEvo, null, "Centiskorch's stone is not Centiskorch-Sevii's");
is(battle(mon('Centiskorch', 'Centiskite Sevii'), wall()).me.canMegaEvo, null, 'nor the other way round');
is(battle(mon('Machamp', 'Machampite'), wall()).me.canMegaEvo, 'Machamp-Mega-R', "Rejuvenation's Machampite is still its own");
console.log(`  ${Object.keys(STONES).length} stones: each Mega Evolves its Pokemon`);

// ---- The abilities.
const ABILITY_TESTS = {
	oraoraoraora() {
		const { hits, log } = use(has('ORAORAORAORA'), 'thunderpunch');
		ok(hits.length === 2 && log.includes('|-hitcount|p2a: Blissey|2'), 'a punch hits twice');
		near(hits[1].damage / hits[0].damage, 0.5, 'the second for half');
		near(hits[0].damage / use(without(), 'thunderpunch').damage, 1, 'the first for all of it', 0.001);
		is(use(has('ORAORAORAORA'), 'thunderpunch', wall(), { lucky: true }).b.foe.status, 'par', 'with its effect');
		for (const move of ['bodyslam', 'surf']) is(use(has('ORAORAORAORA'), move).hits.length, 1, `${move} once`);
		is(use(has('ORAORAORAORA'), 'surgingstrikes').hits.length, 3, 'nor more of one that hits three times');
	},
	parasiticwaste() {
		const heals = (move, options = {}) => {
			let before;
			const { b, damage } = use(has('Parasitic Waste'), move, wall(), { ...options, before(b) { b.me.sethp(50); before = b.me.hp; } });
			return [b.me.hp - before, damage];
		};
		for (const move of ['sludgebomb', 'poisonfang', 'mortalspin', 'direclaw']) {
			const [healed, damage] = heals(move);
			ok(damage > 0 && healed === Math.round(damage / 2), `${move}: half of ${damage} (${healed})`);
		}
		for (const move of ['venoshock', 'bodyslam', 'toxic']) is(heals(move)[0], 0, `not ${move}`);
		const [healed, damage] = heals('gigadrain');
		is(healed, Math.round(damage / 2), 'a move that drains does it once');
		const ooze = use(has('Parasitic Waste'), 'sludgebomb', wall(['splash'], { ability: 'Liquid Ooze' }));
		ok(ooze.b.me.hp < ooze.b.me.maxhp, 'Liquid Ooze hurts it');
	},
	selfsufficient() {
		const b = battle(has('Self Sufficient'), wall());
		b.me.sethp(100);
		turn(b);
		is(b.me.hp, 100 + Math.floor(b.me.maxhp / 16), 'a sixteenth');
	},
};
kit.run(ABILITY_TESTS, Object.keys(ABILITIES), 'the abilities');

// ---- The moves.
const MOVE_TESTS = {
	darkhole() {
		is([use(plain('Mew'), 'darkhole', wall(), { lucky: true }).b.foe.status, use(plain('Mew'), 'darkhole').b.foe.status], ['slp', ''], 'sleep, by chance');
		const b = battle(plain('Mew', ['darkhole']), wall(['substitute', 'splash'], { ability: 'No Ability' }));
		turn(b, 'move 1', 'move 1');
		const hp = b.foe.hp;
		turn(b, 'move 1', 'move 2');
		ok(b.foe.hp < hp && b.foe.volatiles.substitute, 'through a substitute');
	},
	dracobarrage() {
		const category = (species, before) => use(plain(species), 'dracobarrage', wall(), { before }).b.me.lastMove.category;
		is([category('Rampardos'), category('Alakazam')], ['Physical', 'Special'], 'by the higher stat');
		is(category('Mew', b => b.me.setBoost({ atk: 1 })), 'Physical', 'with its stages');
		const { b, damage } = use(plain('Mew'), 'dracobarrage');
		is(b.me.maxhp - b.me.hp, Math.round(damage / 3), 'a third as recoil');
		const fairy = use(plain('Mew'), 'dracobarrage', plain('Clefable'));
		ok(fairy.damage > 0 && fairy.hits[0].mod === 0, 'it hits a Fairy type, neither weak nor strong');
		is(use(plain('Mew'), 'dragonpulse', plain('Clefable')).damage, 0, 'Dragon Pulse does not');
	},
};
kit.now = 'Mountaineer';
{
	const b = battle([has('No Ability'), mon('Coalossal', '', ['splash'], { ability: 'Mountaineer' })], wall(['stealthrock', 'rockslide']));
	turn(b, 'move 1', 'move 1');
	const log = turn(b, 'switch 2', 'move 2');
	const [coalossal] = b.p1.active;
	ok(coalossal.hp === coalossal.maxhp && log.includes('[from] ability: Mountaineer'), 'no Stealth Rock, nor a Rock move as it comes in');
	turn(b, 'move 1', 'move 2');
	ok(coalossal.hp < coalossal.maxhp, 'a Rock move later');
}
kit.run(MOVE_TESTS, Object.keys(MOVES), 'the moves');

// ---- Wishiwashi-Sevii.
kit.now = 'Schooling';
{
	const b = battle(mon('Wishiwashi-Sevii', '', ['splash', 'shadowball']), wall(['splash', 'nightshade']));
	ok(b.me.species.name === 'Wishiwashi-Sevii-School' && b.log.some(l => l.startsWith('|-formechange|p1a: ') && l.includes('Wishiwashi-Sevii-School')), 'schools up as it comes in');
	is(b.me.getTypes(), ['Ghost', 'Dragon'], 'Ghost and Dragon');
	b.me.sethp(Math.floor(b.me.maxhp / 4));
	turn(b);
	is(b.me.species.name, 'Wishiwashi-Sevii', 'and falls apart at a quarter');
	b.me.sethp(b.me.maxhp);
	turn(b);
	is(b.me.species.name, 'Wishiwashi-Sevii-School', 'and back');
	is(battle(mon('Wishiwashi-Sevii', '', ['splash'], { level: 19 }), wall()).me.species.name, 'Wishiwashi-Sevii', 'from level 20');
	is(battle(mon('Wishiwashi'), wall()).me.species.name, 'Wishiwashi-School', 'the official one as ever');
}

// ---- Chillet, the one Pokemon of its own.
kit.now = 'Chillet';
{
	const chillet = dex.species.get('Chillet');
	is([chillet.num, chillet.types, chillet.baseSpecies, chillet.game], [-9014, ['Ice', 'Dragon'], 'Chillet', 'radicalred'], 'a Pokemon of its own');
	is(use(mon('Chillet'), 'return').hits[0].type, 'Ice', 'Refrigerate');
}

kit.done('Radical Red');
