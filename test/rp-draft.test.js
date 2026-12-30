'use strict';

/*
 * [Gen 9] RP Draft: the Season 2 pool only, singles, no Baton Pass.
 */

const { Dex, TeamValidator, Battle, Teams } = require('pokemon-showdown');

let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) pass++; else { fail++; console.log('FAIL', what); } };

const format = Dex.formats.get('gen9rpdraft');
ok(format.exists && format.gameType === 'singles', 'RP Draft exists and is singles');
ok(format.ruleset.includes('Terastal Clause') && format.ruleset.includes('Z-Move Clause'), 'no Tera, no Z-Moves');

const v = TeamValidator.get('gen9rpdraft');
const check = (set) => v.validateTeam([{ level: 100, evs: { hp: 4 }, nature: 'Adamant', ...set }]);
ok(/banned/.test(String(check({ species: 'Metagross', item: 'Metagrossite', ability: 'Clear Body', moves: ['Meteor Mash'] }))), 'Mega Metagross banned');
ok(!check({ species: 'Metagross', item: 'Leftovers', ability: 'Clear Body', moves: ['Meteor Mash'] }), 'plain Metagross is fine');
ok(!check({ species: 'Gardevoir', item: 'Gardevoirite', ability: 'Trace', moves: ['Moonblast'] }), 'Mega Gardevoir (pool entry) is legal');
ok(/banned/.test(String(check({ species: 'Zamazenta', item: 'Leftovers', ability: 'Dauntless Shield', moves: ['Body Press'] }))), 'Zamazenta banned');
ok(/banned/.test(String(check({ species: 'Magearna', item: 'Leftovers', ability: 'Soul-Heart', moves: ['Flash Cannon'] }))), 'Magearna banned');
ok(/banned/.test(String(check({ species: 'Lucario', item: 'Lucarionite', ability: 'Justified', moves: ['Close Combat'] }))), 'Mega Lucario banned');
ok(!check({ species: 'Lucario', item: 'Life Orb', ability: 'Justified', moves: ['Close Combat'] }), 'plain Lucario is fine');
ok(/not in the Season 2/.test(String(check({ species: 'Arceus', item: 'Leftovers', ability: 'Multitype', moves: ['Judgment'] }))), 'Arceus is not in the pool');
// Season 2's new bans (the owner, 27 Dec 2026), each by its pool id, and the Hourglass.
for (const name of ['Slaking', 'Glaceon', 'Leafeon', 'Tapu Koko', 'Tapu Lele', 'Tapu Bulu', 'Tapu Fini', 'Urshifu', 'Urshifu-Rapid-Strike', 'Gouging Fire',
	'Roaring Moon', 'Melmetal', 'Zygarde', 'Dragonite', 'Kingambit', 'Gholdengo', 'Landorus', 'Sneasler', 'Darmanitan-Galar', 'Guzzlord', 'Annihilape', 'Spectrier', 'Espathra', 'Wobbuffet', 'Kyurem', 'Volcarona', 'Palafin']) {
	const s = Dex.forFormat(format).species.get(name);
	ok(/banned in the draft/.test(String(check({ species: name, item: 'Leftovers', ability: s.abilities[0], moves: ['Protect'] }))), `${name} banned`);
}
for (const name of ['Dragonite-Mega', 'Golisopod-Mega', 'Kangaskhan-Mega', 'Heatran-Mega', 'Raichu-Mega-Y', 'Zeraora-Mega', 'Greninja-Mega']) {
	const mega = Dex.forFormat(format).species.get(name), base = Dex.forFormat(format).species.get(mega.baseSpecies);
	ok(/banned in the draft/.test(String(check({ species: base.name, item: mega.requiredItem, ability: base.abilities[0], moves: ['Protect'] }))), `${name} banned`);
}
ok(/Warped Hourglass/.test(String(check({ species: 'Dusknoir', item: 'Warped Hourglass', ability: 'Pressure', moves: ['Trick Room'] }))), 'Warped Hourglass banned');
ok(/Broken Pact/.test(String(check({ species: 'Nuzleaf', item: 'Broken Pact', ability: 'Early Bird', moves: ['Fake Out'] }))), 'Broken Pact banned');
ok(!check({ species: 'Nuzleaf', item: 'Eviolite', ability: 'Early Bird', moves: ['Fake Out'] }), 'Nuzleaf itself is legal');
ok(!check({ species: 'Dusknoir', item: 'Leftovers', ability: 'Pressure', moves: ['Trick Room', 'Twilight Exit'] }), 'Trick Room and Twilight Exit stay legal');
ok(!check({ species: 'Landorus-Therian', item: 'Leftovers', ability: 'Intimidate', moves: ['Earthquake'] }), 'Landorus-Therian is fine');
ok(!check({ species: 'Gothitelle', item: 'Leftovers', ability: 'Shadow Tag', moves: ['Psychic'] }), 'Shadow Tag is legal');
for (const name of ['Dugtrio', 'Diglett', 'Trapinch']) ok(!check({ species: name, item: 'Leftovers', ability: 'Arena Trap', moves: ['Earthquake'] }), `Arena Trap ${name} is legal`);
for (const name of ['Meowstic', 'Meowstic-F']) ok(!check({ species: name, item: 'Meowsticite', ability: 'Infiltrator', moves: ['Expanding Force'] }), `Mega Meowstic is legal: ${name}`);
ok(require('../data/velvet-draft-s2/draft-s2.json').pokemon.filter(p => /^meowstic.*mega$/.test(p.id)).map(p => p.name).join() === 'Meowstic-Mega', 'and one pick for both');
ok(!check({ species: 'Chandelure', item: 'Chandelurite', ability: 'Shadow Tag', moves: ['Shadow Ball'] }), 'Mega Chandelure is legal');
ok(format.mod === 'gen9drafts2rp', "plays on Season 2's frozen data");
ok(!check({ species: 'Leavanny', item: 'Leftovers', ability: 'Swarm', moves: ['Fiery Sting'] }), 'a move added after the freeze is legal');
ok(/Baton Pass/.test(String(check({ species: 'Scolipede', item: 'Focus Sash', ability: 'Speed Boost', moves: ['Baton Pass', 'Swords Dance'] }))), 'Baton Pass banned');
ok(!check({ species: 'Scolipede', item: 'Focus Sash', ability: 'Speed Boost', moves: ['Megahorn', 'Swords Dance'] }), 'Scolipede is fine without it');
ok(!check({ species: 'Pansage', item: 'Eviolite', ability: 'Gluttony', moves: ['Seed Bomb'] }), 'Pansage legal');

// Battle Bond comes with Greninja and is gen 9's: +1 Attack, Sp. Atk and Speed once, no Ash-Greninja (the owner, 27 Dec 2026).
{
	const bond = { species: 'Greninja-Bond', item: 'Life Orb', ability: 'Battle Bond', moves: ['Dark Pulse'], evs: { spa: 252, spe: 252 }, level: 100 };
	ok(!check(bond), 'Battle Bond Greninja is legal');
	const plain = { ...bond, name: '', species: 'Greninja' };
	new TeamValidator(format).validateSet(plain, {});
	ok(plain.species === 'Greninja-Bond', 'plain Greninja with Battle Bond becomes it by itself');
	const ash = { ...bond, name: '', species: 'Greninja-Ash' };
	new TeamValidator(format).validateSet(ash, {});
	ok(ash.species !== 'Greninja-Ash', 'nobody starts as Ash-Greninja');
	const karp = { species: 'Magikarp', item: '', ability: 'Swift Swim', moves: ['Splash'], level: 5 };
	const battle = new Battle({ formatid: 'gen9rpdraft', seed: [1, 2, 3, 4], p1: { name: 'A', team: Teams.pack([bond]) }, p2: { name: 'B', team: Teams.pack([karp, { ...karp, species: 'Blissey', ability: 'Natural Cure', level: 100 }]) } });
	battle.makeChoices('team 1', 'team 12');
	battle.makeChoices('move 1', 'move 1');
	const g = battle.p1.active[0];
	ok(g.boosts.atk === 1 && g.boosts.spa === 1 && g.boosts.spe === 1, 'a KO gives +1 Attack, Sp. Atk and Speed');
	ok(g.species.id === 'greninjabond', 'and it stays Greninja');
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
