'use strict';
/**
 * V2 OU (data/velvet/ruleset-v2.js): every line of v.2's list, in the data or in a battle; and that RP and the official
 * formats have none of it.
 *
 *   npm run setup && node test/partner-v2.test.js
 */
const kit = require('./partner-kit');
const { Dex, TeamValidator, ok, is, near, battle, turn } = kit;
const v2 = require('pokemon-showdown/dist/data/velvet/ruleset-v2.js');
const format = 'gen9v2ou';
const dex = Dex.mod('gen9v2'), rp = Dex.mod('gen9rp'), plain = Dex.mod('gen9');
const mon = (species, ability, item, moves, extra) => kit.mon(species, item || '', moves || ['splash'], { ability: ability || 'No Ability', ...extra });
const wall = (moves, ability) => mon('Blissey', ability, '', moves, { evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 } });
const fight = (mine, theirs = wall(), options = {}) => battle(mine, theirs, { format, ...options });
const validator = new TeamValidator(format);
const problems = (species, ability, item, moves, extra = {}) => validator.validateSet({ ...mon(species, ability, item, moves, { evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, nature: 'Hardy', ...extra }), name: species }, {}) || [];
const legal = (...args) => is(problems(...args), [], `${args[0]} may play with ${args.slice(1).flat().join(', ')}`);
const refused = (...args) => ok(problems(...args).length, `${args[0]} may not play with ${args.slice(1).flat().join(', ')}`);
const abilitiesOf = name => Object.values(dex.species.get(name).abilities);

const TESTS = {
	'shared moves'() {
		for (const [who, ability, move] of [['Luxray', 'Intimidate', 'voltaiclance'], ['Golem', 'Sturdy', 'craghammer'], ['Scyther', 'Technician', 'hivefrenzy'], ['Leavanny', 'Sharpness', 'silkslice'],
			['Dusclops', 'Pressure', 'chillingmist'], ['Raichu', 'Static', 'sparkscamper'], ['Slowking', 'Regenerator', 'velvetpress'], ['Crobat', 'Infiltrator', 'venomslip'], ['Nidoking', 'Sheer Force', 'oxidize'], ['Nidoking', 'Sheer Force', 'tremorshot']]) legal(who, ability, '', [move]);
		// Nobody has another move of RP's own, but those v.2 named.
		const learned = new Set(Object.values(v2.data().learnsets).flatMap(([list]) => list.split(' ')).filter(move => !plain.moves.get(move).exists));
		is([...learned].sort(), [...v2.SHARED, ...v2.OF_THE_KEPT].sort(), 'the moves of its own are those somebody learns');
		refused('Gengar', 'Levitate', '', ['twilightexit']);
		refused('Weavile', 'Pressure', '', ['rimecleaver']);
		for (const who of ['banette', 'sableye']) ok(dex.species.getLearnsetData(who).learnset.twilightexit, `${who} has Twilight Exit`);
		is(dex.species.all().filter(s => s.exists && !s.isNonstandard && (dex.species.getLearnsetData(s.id).learnset || {}).twilightexit).map(s => s.id).sort(), ['banette', 'sableye'], 'and nobody else');
	},
	'Velvet Press is Psychic'() {
		const b = fight(mon('Slowking', '', '', ['velvetpress']), mon('Machamp'));
		turn(b);
		is([b.dealt[0].type, b.dealt[0].mod], ['Psychic', 1], 'and hits a Fighting type hard');
		is(rp.moves.get('velvetpress').type, 'Fairy', 'in RP it stays Fairy');
	},
	'Twilight Exit'() {
		const b = fight([mon('Sableye', '', '', ['twilightexit']), mon('Snorlax')], mon('Slowbro', '', '', ['splash']));
		b.choose('p1', 'move 1'); b.choose('p2', 'move 1');
		const log = b.log.join('\n');
		ok(log.indexOf('|Splash|') < log.indexOf('|Twilight Exit|'), 'last, though Sableye is the faster one');
		ok(b.field.pseudoWeather.trickroom && b.requestState === 'switch', 'Trick Room, and out');
		is([dex.moves.get('twilightexit').priority, rp.moves.get('twilightexit').priority], [-7, 0], 'priority -7, in RP 0');
	},
	'move buffs'() {
		for (const move of ['dragonpulse', 'mountaingale', 'firstimpression', 'hyperdrill', 'rockslide', 'recover', 'twister']) {
			const [now, there] = [dex.moves.get(move), rp.moves.get(move)];
			is([now.basePower, now.accuracy, now.pp], [there.basePower, there.accuracy, there.pp], `${move} as in RP`);
		}
		is(dex.moves.get('dragonpulse').basePower, 100, 'Dragon Pulse 100');
		for (const move of v2.AS_IN_THE_GAMES) {
			const [now, games] = [dex.moves.get(move), plain.moves.get(move)];
			is([now.basePower, JSON.stringify(now.self), !!now.onBasePower, !!now.onAfterMoveSecondarySelf], [games.basePower, JSON.stringify(games.self), !!games.onBasePower, !!games.onAfterMoveSecondarySelf], `${move} as in the games`);
		}
		const b = fight(mon('Mew', '', '', ['hyperbeam']));
		turn(b);
		ok(b.me.volatiles.mustrecharge, 'Hyper Beam makes its user rest');
	},
	'kept as in RP'() {
		for (const who of [...v2.KEPT, ...v2.ABILITY].filter(who => who !== 'leavanny' && !['jolteon', 'flareon', 'sylveon'].includes(who))) is(dex.species.get(who).abilities, rp.species.get(who).abilities, `${who}'s abilities`);
		for (const who of ['seviper', 'ampharos', 'snorlax']) is(dex.species.get(who).baseStats, rp.species.get(who).baseStats, `${who}'s stats`);
		legal('Ampharos', 'Static', 'Ampharosite', ['tailglow', 'thunderclap', 'slackoff', 'velvetpress']);
		legal('Seviper', 'Deadly Venom', '', ['viperstrike', 'carrionfeast', 'venomslip', 'auraresonance']);
		legal('Swampert', 'Regenerator', '', ['wavecharge', 'anvildrop', 'wavecrash', 'earthquake']);
		legal('Gengar', 'Levitate', '', ['chillingmist', 'shadowball', 'sludgebomb', 'focusblast']);
		legal('Snorlax', 'Unaware', '', ['slackoff', 'bodyslam', 'earthquake', 'curse']);
		legal('Dodrio', 'Reckless', '', ['bravebird', 'hustleup', 'uturn', 'suckerpunch']);
		for (const [who, stone] of [['Gallade', 'Galladite'], ['Flygon', 'Flygonite Y'], ['Minior', 'Miniorite'], ['Meowstic', 'Meowsticite']]) legal(who, dex.species.get(who).abilities[0], stone, ['protect']);
		const b = fight(mon('Jolteon', 'Static Needles'), mon('Zapdos', '', '', ['thunderbolt']));
		turn(b);
		is(b.me.boosts.spe, 1, 'Static Needles takes an Electric move');
	},
	'Meloetta starts as Pirouette'() {
		const b = fight(mon('Meloetta', 'Serene Grace', 'Reveal Glass'));
		is(b.me.species.name, 'Meloetta-Pirouette', 'with the Reveal Glass');
	},
	'Eeveelutions'() {
		for (const [who, ability] of [['Vaporeon', 'Regenerator'], ['Jolteon', 'Volt Absorb'], ['Flareon', 'Kindled Fury'], ['Espeon', 'Prescience'], ['Umbreon', 'Poison Heal'], ['Leafeon', 'Drought'], ['Glaceon', 'Snow Warning'], ['Sylveon', 'Ribbon Hymn']]) legal(who, ability, '', ['knockoff', 'recover']);
		for (const [who, ability] of [['Vaporeon', 'Liquid Body'], ['Umbreon', 'Moonlit Venom'], ['Leafeon', 'Solstice'], ['Glaceon', 'Diamond Dust']]) ok(!abilitiesOf(who).includes(ability), `${who} no longer has ${ability}`);
		is(dex.species.get('Vaporeon').abilities.H, 'Regenerator', 'as its Hidden Ability');
		const b = fight([mon('Espeon', 'Prescience'), mon('Snorlax')], mon('Blissey', '', '', ['toxic', 'seismictoss']));
		turn(b, 'move 1', 'move 1');
		is([b.me.status, b.foe.status], ['', 'tox'], 'Prescience bounces Toxic');
		turn(b, 'move 1', 'move 2');
		const hurt = b.me.hp;
		turn(b, 'switch 2', 'move 1');
		is(b.p1.pokemon.find(p => p.species.id === 'espeon').hp, hurt, 'and heals nothing on the way out');
		for (const [who, ability, weather] of [['Leafeon', 'Drought', 'sunnyday'], ['Glaceon', 'Snow Warning', 'snowscape']]) is(fight(mon(who, ability)).field.weather, weather, `${who}'s weather`);
	},
	'Mega Flygon X'() {
		const s = dex.species.get('Flygon-Mega-X');
		is([s.baseStats.atk, s.baseStats.spa, s.abilities], [160, 80, { 0: 'Sand Rush' }], '20 points from Attack to Sp. Atk, Sand Rush');
		is(rp.species.get('Flygon-Mega-X').abilities[0], 'Arena Trap', 'RP has its own');
		legal('Flygon', 'Levitate', 'Flygonite X', ['earthquake']);
		const b = fight(mon('Flygon', 'Levitate', 'Flygonite X', ['sandstorm', 'splash']));
		turn(b, 'move 1 mega');
		is([b.me.species.name, b.me.getStat('spe')], ['Flygon-Mega-X', b.me.storedStats.spe * 2], 'twice as fast in sand');
	},
	'Meteor Storm and Gravity'() {
		const b = fight(mon('Minior', 'Shields Down', 'Miniorite', ['meteorbeam', 'cosmicpower']), mon('Registeel', '', '', ['celebrate']));
		turn(b, 'move 1 mega');
		ok(b.dealt.some(hit => hit.id === 'meteorbeam'), 'Meteor Beam in one turn');
		is([b.me.boosts.spa, b.field.pseudoWeather.gravity.duration], [1, 4], 'with its Sp. Atk boost, in the first of five turns of Gravity');
		for (let i = 0; i < 4; i++) turn(b, 'move 2');
		ok(!b.field.pseudoWeather.gravity, 'and then Gravity ends, Mega Minior there or not');
		const c = fight(mon('Lunatone', '', 'Power Herb', ['gravity', 'meteorbeam']));
		turn(c, 'move 1'); turn(c, 'move 2');
		ok(c.dealt.some(hit => hit.id === 'meteorbeam') && c.me.item === 'powerherb', 'Gravity, the move, does it too, and keeps the Power Herb');
		const d = fight(mon('Lunatone', '', '', ['meteorbeam']));
		turn(d);
		ok(!d.dealt.length, 'without it, it charges');
	},
	'Leavanny'() {
		is(dex.species.get('Leavanny').baseStats, plain.species.get('Leavanny').baseStats, 'its stats are those of the games');
		legal('Leavanny', 'Sharpness', '', ['silkslice', 'leafblade', 'hivefrenzy', 'knockoff']);
	},
	'new buffs'() {
		legal('Aerodactyl', 'Rock Head', '', ['headsmash', 'bravebird']);
		legal('Linoone', 'Guts', '', ['bellydrum', 'extremespeed']);
		ok(!abilitiesOf('Linoone').includes('Pickup'), 'Guts instead of Pickup');
		const b = fight(mon('Skarmory', 'Sturdy', 'Skarmorite'), mon('Blissey', '', '', ['thunderwave']));
		turn(b, 'move 1 mega');
		is([b.me.getAbility().id, b.me.status], ['goodasgold', ''], 'Mega Skarmory takes no status move');
	},
	'Chilling Mist'() {
		const b = fight(mon('Weavile', '', '', ['chillingmist']));
		turn(b);
		is(b.foe.status, 'frb', 'frostbite');
		const c = fight(mon('Weavile', '', '', ['chillingmist']), mon('Lapras'));
		turn(c);
		is(c.foe.status, '', 'not on an Ice type');
	},
	'the rules'() {
		is(Object.keys(v2.data().tiers), ['AG', 'Uber', 'OU', 'UUBL', 'UU', 'RUBL', 'RU', 'NFE', 'LC'], 'the tiers go from the top down in the builder');
		for (const who of ['Kyogre', 'Mewtwo']) refused(who, dex.species.get(who).abilities[0], '', ['protect']);
		for (const who of ['Samantha', 'Makuro', 'Remilia Scarlet', 'Eternamax']) refused(who, 'Pressure', '', ['protect']);
		refused('Chandelure', 'Flash Fire', 'Chandelurite', ['protect'].concat('samanthasword'));
		refused('Blissey', 'Natural Cure', '', ['batonpass']);
		for (const mod of ['gen9', 'gen9rp']) {
			const there = Dex.mod(mod);
			is([there.species.get('Linoone').abilities[0], there.moves.get('gravity').condition.onChargeMove, there.species.get('Leafeon').abilities[1] === 'Drought'], ['Pickup', undefined, false], `${mod} knows nothing of V2`);
		}
	},
};
kit.run(TESTS, Object.keys(TESTS), 'V2 OU');
void near;
kit.done('V2');
