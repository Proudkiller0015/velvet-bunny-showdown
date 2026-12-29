'use strict';
/**
 * Espionage's Megas, their stones and Raging Boxer (data/velvet/partner-espionage.js): each does in a battle
 * what it says, and the game's own format takes their Pokemon with any item, and nobody else.
 *
 *   node test/partner-espionage.test.js
 */

const kit = require('./partner-kit');
const { Dex, TeamValidator, dex, ok, is, near, mon, wall, battle, turn, use } = kit;
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const { ABILITIES, STONES } = require('pokemon-showdown/dist/data/velvet/partner-espionage.js');
const GAME = partner.formatId('espionage');

const EVS = { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const legal = (species, item, format) => TeamValidator.get(format).validateTeam([{ ...mon(species, item, ['protect']), evs: EVS, gender: dex.species.get(species).gender }]);
const evolves = (species, item) => battle(mon(species, item), wall()).me.canMegaEvo;

// ---- The Megas, by their stones.
kit.now = 'the stones';
is(Object.keys(STONES).length, 32, '32 of them');
is(partner.speciesOf('espionage'), [], 'it has no Pokemon of its own');
for (const id of Object.keys(STONES)) {
	const { of, name, into = `${of}-Mega` } = STONES[id];
	const mega = dex.species.get(into);
	ok(mega.exists && mega.isMega && mega.battleOnly === of && mega.requiredItem === name, `${of} has the Mega`);
	is([mega.num, mega.baseSpecies, mega.gender], [dex.species.get(of).num, dex.species.get(of).baseSpecies, dex.species.get(of).gender], `${mega.name} is a ${mega.baseSpecies}`);
	const b = battle(mon(of, name), wall());
	const log = turn(b, 'move 1 mega');
	ok(b.me.species.name === mega.name && b.me.ability === dex.toID(mega.abilities[0]) && log.includes('|-mega|p1a: '), `${name}: ${b.me.species.name}`);
	if (into !== 'Cinderace-Mega') is(b.me.getTypes(), mega.types, `${mega.name}: its types`); // (whose Libero makes it what it uses)
	is(b.me.baseStoredStats.spd, 2 * mega.baseStats.spd + 31 + 5, `${mega.name}: its stats`);
	const kept = battle(mon(of, name), wall(['knockoff']));
	turn(kept);
	ok(kept.me.item === id || kept.me.fainted, `${name} cannot be knocked off`);
	for (const format of [GAME, kit.FORMAT]) {
		is(legal(of, name, format), null, `${of} with ${name} in ${format}`);
		is(legal(mega.name, name, format), null, `or named ${mega.name}`);
	}
	ok(legal(mega.name, '', kit.FORMAT), `${mega.name} without it is nothing`);
	is([legal(of, '', GAME), legal(of, 'Leftovers', GAME)], [null, null], `${of} may come without it`);
	ok(legal(of, name, 'gen9nationaldex'), 'and nowhere else');
}
console.log(`  ${Object.keys(STONES).length} stones: each Mega Evolves its Pokemon`);

kit.now = 'who a stone is for';
is([evolves('Toxtricity-Low-Key', 'Toxtricitite'), evolves('Alcremie-Ruby-Cream', 'Alcremite')], ['Toxtricity-Mega', 'Alcremie-Mega'], 'every Toxtricity and Alcremie');
is([evolves('Meowth-Alola', 'Meowthite Espionage'), evolves('Meowth-Galar', 'Meowthite Espionage'), evolves('Muk-Alola', 'Mukite'), evolves('Weezing-Galar', 'Weezingite')], [null, null, null, null], 'no regional form');
is([evolves('Urshifu', 'Urshifite R'), evolves('Urshifu-Rapid-Strike', 'Urshifite S')], [null, null], 'each Urshifu has its own');
const why = (species, item = '') => (legal(species, item, GAME) || []).join();
is([legal('Toxtricity-Low-Key', '', GAME), legal('Alcremie-Ruby-Cream', 'Leftovers', GAME), legal('Urshifu-Rapid-Strike', 'Choice Band', GAME)], [null, null, null], 'their other formes play too');
for (const [species, item] of [['Muk-Alola'], ['Muk-Alola', 'Mukite'], ['Meowth-Galar'], ['Weezing-Galar'], ['Garchomp'], ['Duraludon'], ['Raichu'], ['Murkeon']]) {
	ok(why(species, item).includes(`${species} is not from Espionage`), `${species}: ${why(species, item)}`);
}
is(why('Duraludon'), 'Duraludon is not from Espionage: only the official Pokémon that have a Mega there are legal here, with their stone, another item or none. Partner: Everything takes them all.', 'and says what is');
for (const [species, item] of [['Urshifu-Rapid-Strike', 'Urshifite S'], ['Urshifu', 'Urshifite R'], ['Charizard', 'Charizardite X'], ['Pikachu', 'Mukite']]) {
	is(why(species, item), `${species} can't hold ${item} here: the only Mega Stone it can have is its own from Espionage.`, 'of the stones, its own');
	is(legal(species, item, kit.FORMAT), null, 'which Everything does not mind');
}
is(why('Butterfree', 'Butterfreeite'), 'Butterfreeite is not from Espionage. Partner: Everything takes them all.', "nor another game's");
ok(why('Charizard-Mega-X', 'Charizardite X').includes('its own from Espionage'), 'nor by the name of the Mega');
is([evolves('Charizard', 'Charizardite X'), evolves('Gengar', 'Gengarite'), evolves('Venusaur', 'Venusaurite')], ['Charizard-Mega-X', 'Gengar-Mega', 'Venusaur-Mega'], 'the official stones do what they did');
is([evolves('Machamp', 'Machampite'), evolves('Machamp', 'Machampite Espionage')], ['Machamp-Mega-R', 'Machamp-Mega'], "nor is it Rejuvenation's stone");
ok(legal('Charizard', 'Charizardite X', GAME) && legal('Machamp', 'Machampite', GAME), "neither of which is Espionage's");
{
	const b = battle([mon('Charizard', 'Charizardite Z'), mon('Pikachu', 'Pikachite')], wall());
	turn(b, 'move 1 mega');
	ok(!b.p1.pokemon[1].canMegaEvo, 'one Mega Evolves in a battle');
}

// ---- Raging Boxer.
const boxer = { ability: 'Raging Boxer' };
const ABILITY_TESTS = {
	ragingboxer() {
		const hits = (move, extra = boxer, foe = wall(), options) => use(mon('Snorlax', '', [], extra), move, foe, options).hits.map(hit => hit.damage);
		const [first, second, ...more] = hits('drainpunch');
		const [plain] = hits('drainpunch', { ability: 'No Ability' });
		is([first, more], [plain, []], 'a punch hits twice, the first time as ever');
		near(second / first, 0.5, 'the second for half');
		is([hits('bodyslam').length, hits('surf').length], [1, 1], 'nothing but punches');
		is(hits('doubleironbash').length, 2, 'one that hits twice already does not hit more');
		is(use(mon('Snorlax', '', [], boxer), 'poweruppunch').b.me.boosts.atk, 2, 'its effect comes twice');
		const b = battle(mon('Machamp', 'Machampite Espionage', ['icepunch'], { ability: 'Steadfast' }), wall());
		turn(b, 'move 1 mega');
		is(b.dealt.filter(hit => hit.by === 'p1').length, 2, 'and on Mega Machamp');
	},
};
kit.run(ABILITY_TESTS, Object.keys(ABILITIES), 'abilities');

// ---- Their other abilities are official: a few, on the turn they Mega Evolve.
kit.now = 'the abilities';
{
	const after = (species, item, seen, moves = ['splash'], foe = wall()) => {
		const b = battle(mon(species, item, moves), foe);
		turn(b, 'move 1 mega');
		return seen(b);
	};
	is(after('Pikachu', 'Pikachite', b => b.field.terrain), 'electricterrain', 'Electric Surge');
	is(after('Rillaboom', 'Rillaboomite Espionage', b => b.field.terrain), 'grassyterrain', 'Grassy Surge');
	ok(/snow|hail/.test(after('Lapras', 'Laprasite Espionage', b => b.field.weather)), 'Snow Warning');
	is(after('Hatterene', 'Hatterenite', b => b.foe.status, ['splash'], wall(['toxic'])), 'tox', 'Magic Bounce');
	is(after('Weezing', 'Weezingite', b => b.dealt.length, ['splash'], wall(['earthquake'])), 0, 'Levitate');
}

// ---- The server's player: one or two with their stone, the others with ordinary items.
kit.now = 'the player';
{
	const { TeamBuilder } = require('../src/teambuilder');
	const { Teams } = require('pokemon-showdown');
	const builder = new TeamBuilder();
	const seen = new Set();
	const holders = new Set();
	const counts = { 1: 0, 2: 0 };
	for (let i = 1; i <= 40; i++) {
		const team = Teams.unpack(builder.build(GAME, i * 2654435761 >>> 0));
		is(TeamValidator.get(GAME).validateTeam(team), null, `team ${i} is legal`);
		const holding = team.filter(set => dex.items.get(set.item).megaStone);
		ok(team.length === 6 && [1, 2].includes(holding.length), `six, ${holding.length} with a stone`);
		counts[holding.length]++;
		for (const set of holding) holders.add(set.species);
		for (const set of team) {
			ok(set.item, `${set.species} holds something`);
			if (holding.includes(set)) ok(Object.values(STONES).some(stone => stone.name === set.item && dex.toID(stone.of) === dex.toID(set.species)), `${set.species} has its own`);
			ok(set.moves.length >= 3, `${set.species} has its moves`); // (Toxtricity gets three, as Regieleki does in RP)
			seen.add(set.species);
		}
	}
	ok(seen.size > 20 && holders.size > 12, `${seen.size} different ones, ${holders.size} with a stone`);
	ok(counts[1] > 5 && counts[2] > 5, `one stone (${counts[1]}) or two (${counts[2]})`);
	// Everything's teams are not made of stones.
	const other = Teams.unpack(builder.build(kit.FORMAT, 7));
	ok(other.filter(set => Dex.toID(set.item) && dex.items.get(set.item).megaStone).length <= 1, 'Everything keeps to one Mega a team');
	console.log(`  the server's player: 40 legal teams, ${seen.size} different Pokemon, ${holders.size} with their stone`);
}
kit.done('partner-espionage');
process.exit();
