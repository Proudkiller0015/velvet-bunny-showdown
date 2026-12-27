'use strict';

/*
 * [Gen 9] RP Draft: the Season 2 pool only, singles, no Baton Pass.
 */

const { Dex, TeamValidator } = require('pokemon-showdown');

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
	'Roaring Moon', 'Melmetal', 'Zygarde', 'Dragonite', 'Kingambit', 'Gholdengo', 'Landorus', 'Sneasler', 'Darmanitan-Galar', 'Nuzleaf', 'Annihilape', 'Spectrier', 'Espathra', 'Wobbuffet', 'Kyurem', 'Volcarona', 'Palafin']) {
	const s = Dex.forFormat(format).species.get(name);
	ok(/banned in the draft/.test(String(check({ species: name, item: 'Leftovers', ability: s.abilities[0], moves: ['Protect'] }))), `${name} banned`);
}
for (const name of ['Dragonite-Mega', 'Golisopod-Mega', 'Kangaskhan-Mega', 'Heatran-Mega', 'Raichu-Mega-Y', 'Zeraora-Mega']) {
	const mega = Dex.forFormat(format).species.get(name), base = Dex.forFormat(format).species.get(mega.baseSpecies);
	ok(/banned in the draft/.test(String(check({ species: base.name, item: mega.requiredItem, ability: base.abilities[0], moves: ['Protect'] }))), `${name} banned`);
}
ok(/Warped Hourglass/.test(String(check({ species: 'Dusknoir', item: 'Warped Hourglass', ability: 'Pressure', moves: ['Trick Room'] }))), 'Warped Hourglass banned');
ok(!check({ species: 'Dusknoir', item: 'Leftovers', ability: 'Pressure', moves: ['Trick Room', 'Twilight Exit'] }), 'Trick Room and Twilight Exit stay legal');
ok(!check({ species: 'Landorus-Therian', item: 'Leftovers', ability: 'Intimidate', moves: ['Earthquake'] }), 'Landorus-Therian is fine');
ok(!check({ species: 'Gothitelle', item: 'Leftovers', ability: 'Shadow Tag', moves: ['Psychic'] }), 'Shadow Tag is legal');
for (const name of ['Dugtrio', 'Diglett', 'Trapinch']) ok(!check({ species: name, item: 'Leftovers', ability: 'Arena Trap', moves: ['Earthquake'] }), `Arena Trap ${name} is legal`);
ok(!check({ species: 'Chandelure', item: 'Chandelurite', ability: 'Shadow Tag', moves: ['Shadow Ball'] }), 'Mega Chandelure is legal');
ok(format.mod === 'gen9rp', 'plays on live RP data, not the Season 1 freeze');
ok(!check({ species: 'Leavanny', item: 'Leftovers', ability: 'Swarm', moves: ['Fiery Sting'] }), 'a move added after the freeze is legal');
ok(/Baton Pass/.test(String(check({ species: 'Scolipede', item: 'Focus Sash', ability: 'Speed Boost', moves: ['Baton Pass', 'Swords Dance'] }))), 'Baton Pass banned');
ok(!check({ species: 'Scolipede', item: 'Focus Sash', ability: 'Speed Boost', moves: ['Megahorn', 'Swords Dance'] }), 'Scolipede is fine without it');
ok(!check({ species: 'Pansage', item: 'Eviolite', ability: 'Gluttony', moves: ['Seed Bomb'] }), 'Pansage legal');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
