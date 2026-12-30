'use strict';
/**
 * Fangames (data/velvet/fangame.js): each fan game's own format in its own generation.
 *
 * The same questions to every game: who may play and who may not, whether the generation's rules hold, whether
 * every official Pokemon the game changes is the game's there and nobody else's anywhere else, in a battle
 * too, the bot's teams and a game of the bot against itself, the client's file, and that it all goes from memory again.
 * What only one game has is under CASES.
 *
 *   node test/fangame.test.js [game]
 */

const fs = require('fs');
const path = require('path');
const { Dex, Battle, TeamValidator, Teams, BattleStream, getPlayerStreams } = require('pokemon-showdown');
const fangame = require('pokemon-showdown/dist/data/velvet/fangame.js');
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const kit = require('./partner-kit');
const { ok, is, near } = kit;
const { TeamBuilder } = require('../src/teambuilder');
const { BattleAI } = require('../src/ai');
const { BattleState } = require('../src/battle');
const aiDex = require('../src/ai-dex');
const calcDex = require('../src/calc-dex');

const toID = Dex.toID;
const words = text => (text || '').split(' ').filter(Boolean);
const only = process.argv[2];
const SAMPLE = 25;

/** A team member in a format's own dex, its first ability and no EVs. */
let dex, id, format;
const mon = (species, moves = ['splash'], extra = {}) => ({
	name: '', species, item: '', ability: dex.species.get(species).abilities[0], moves, nature: 'Serious', level: 100, gender: dex.species.get(species).gender || '',
	evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ...extra,
});
const battle = (mine, theirs, options = {}) => kit.battle(mine, theirs, { format: toID(format.name), ...options });
const turn = kit.turn;
/** One use of a move: the battle after it, its log, and the damage it did. */
const use = (mine, theirs, options = {}) => {
	const b = battle(mine, theirs, options);
	if (options.before) options.before(b);
	const log = turn(b, 'move 1', 'move 1');
	return { b, log, damage: b.dealt.filter(hit => hit.by === 'p1').reduce((sum, hit) => sum + hit.damage, 0), hits: b.dealt.filter(hit => hit.by === 'p1') };
};
const NONE = { ability: 'No Ability' };
const LIVE = { evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } };
/** What the format has against a set, or null. */
const refused = set => new TeamValidator(format).validateSet({ ...set, ...LIVE }, {});

/** What only this game has: name -> check. */
const CASES = {
	infinity: {
		'Pelipper brings rain': () => { const b = battle(mon('Pelipper', ['splash'], { ability: 'Drizzle' }), mon('Mew')); is(b.field.weather, 'raindance', 'Drizzle'); },
		'Hail and Snow Warning are snow': () => {
			const { b } = use(mon('Mew', ['hail'], NONE), mon('Snorlax', ['splash'], NONE));
			is([b.field.weather, b.foe.hp], ['snowscape', b.foe.maxhp], 'snow, and nobody is hurt');
			is(battle(mon('Abomasnow', ['splash'], { ability: 'Snow Warning' }), mon('Mew')).field.weather, 'snowscape', 'Snow Warning');
		},
		'Sky Drop is one turn and brings down': () => {
			const { b, damage } = use(mon('Aerodactyl', ['skydrop'], NONE), mon('Skarmory', ['splash'], NONE));
			ok(damage > 0 && b.foe.volatiles.smackdown && b.foe.isGrounded(), 'hit, and on the ground');
		},
		'Strength may raise Attack': () => is(use(mon('Machamp', ['strength'], NONE), mon('Snorlax', ['splash'], NONE), { lucky: true }).b.me.boosts.atk, 1, 'one stage'),
		'Wild Charge may paralyze': () => is(use(mon('Raichu', ['wildcharge'], NONE), mon('Snorlax', ['splash'], NONE), { lucky: true }).b.foe.status, 'par', 'paralysis'),
		'Living Prism': () => {
			const { b } = use(mon('Kecleodon', ['shadowball'], { ability: 'Living Prism' }), mon('Snorlax', ['splash'], NONE));
			is([b.me.getTypes(), b.foe.getTypes()], [['Ghost'], ['Normal']], 'Normal is immune to it: only its own type');
			const { b: c } = use(mon('Kecleodon', ['flamethrower'], { ability: 'Living Prism' }), mon('Snorlax', ['splash'], NONE));
			is([c.me.getTypes(), c.foe.getTypes()], [['Fire'], ['Fire']], 'both');
		},
		'Sizzle Slam': () => {
			const { b } = use(mon('Mew', ['sizzleslam'], NONE), mon('Snorlax', ['splash'], { ...NONE, item: 'Sitrus Berry' }));
			is([b.foe.status, b.foe.item], ['brn', ''], 'burned, and the Berry gone');
		},
		'Omni Howl': () => ok(use(mon('Mew', ['omnihowl'], NONE), mon('Snorlax', ['splash'], NONE)).damage > 0, 'it hits'),
		'Lucky Punch is Chansey-Egho\'s as well': () => {
			const item = dex.items.get('luckypunch');
			is([item.onModifyCritRatio(1, { baseSpecies: { name: 'Chansey-Egho' } }), item.onModifyCritRatio(1, { baseSpecies: { name: 'Mew' } }) || 1], [3, 1], 'two stages');
		},
		'no Mega Stones, every Gem': () => {
			ok(refused(mon('Charizard', ['flamethrower'], { item: 'Charizardite X' })), 'no Charizardite X');
			is(refused(mon('Garchomp', ['stoneedge'], { item: 'Rock Gem' })), null, 'Rock Gem');
		},
	},
	digimon: {
		'the three attributes': () => {
			const at = (one, other) => use(mon(one, ['ironhead'], NONE), mon(other, ['splash'], NONE)).damage;
			const on = (one, other) => use(mon(one, ['ironhead']), mon(other)).damage;
			// Agumon has Vaccine, Betamon Virus, Botamon Data.
			for (const [one, other, times] of [['Agumon', 'Betamon', 1.2], ['Agumon', 'Botamon', 0.8], ['Betamon', 'Botamon', 1.2], ['Betamon', 'Agumon', 0.8], ['Botamon', 'Agumon', 1.2], ['Botamon', 'Betamon', 0.8], ['Agumon', 'Gabumon-X', 0.8], ['Agumon', 'Greymon', 1]]) {
				near(on(one, other) / at(one, other), times, `${one} on ${other}`, 0.06);
			}
			const b = battle(mon('Agumon'), mon('Betamon'));
			ok(/\|-ability\|p2a: Betamon\|Virus/.test(b.log.join('\n')) && /typechange\|Water\/Electric\|\[silent\]/.test(b.log.join('\n')), 'said, and the types with it');
		},
		'a status heals one turn in three': () => {
			const { b } = use(mon('Agumon'), mon('Betamon'), { lucky: true, before: b => b.me.setStatus('par') });
			is(b.me.status, '', 'healed');
		},
		'the X-Antibody': () => {
			const b = battle(mon('Agumon', ['ironhead'], { item: 'X-Antibody' }), mon('Gabumon', ['splash']));
			b.me.sethp(Math.floor(b.me.maxhp / 2) + 1);
			turn(b);
			is(b.me.species.name, 'Agumon', 'above half its HP: not yet');
			const before = b.dealt.filter(hit => hit.by === 'p1')[0].damage;
			b.me.sethp(Math.floor(b.me.maxhp / 2));
			const log = turn(b);
			is([b.me.species.name, b.me.getAbility().name, b.me.item], ['Agumon-X', 'X-Vaccine', 'xantibody'], 'its X form');
			ok(/detailschange\|p1a: Agumon\|Agumon-X/.test(String(log)), 'and everybody is told');
			turn(b);
			near(b.dealt.filter(hit => hit.by === 'p1')[0].damage / before, 1.3, 'with 1.3x power', 0.06);
			const c = battle(mon('Agumon'), mon('Gabumon'));
			c.me.sethp(1);
			turn(c);
			is(c.me.species.name, 'Agumon', 'not without it');
		},
		'Cross Counter': () => {
			const b = battle(mon('Leomon', ['crosscounter'], NONE), mon('Agumon', ['ironhead'], NONE));
			turn(b);
			const [hit, back] = ['p2', 'p1'].map(by => b.dealt.filter(d => d.by === by)[0].damage);
			is(back, hit * 2, 'twice the damage');
			const c = use(mon('Leomon', ['crosscounter'], NONE), mon('Agumon', ['ember'], NONE));
			is(c.damage, 0, 'for a physical attack alone');
		},
		'the teams': () => {
			const seen = new Set();
			for (let seed = 1; seed <= 60; seed++) {
				const team = Teams.getGenerator(format, [seed, 1, 1, 1]).getTeam();
				const again = Teams.getGenerator(format, [seed, 1, 1, 1]).getTeam();
				is(again, team, 'the same seed, the same team');
				is([team.length, new Set(team.map(set => set.species)).size, team.filter(set => set.item).length <= 1], [6, 6, true], 'six, all different, one X-Antibody at most');
				for (const set of team) {
					const s = dex.species.get(set.species);
					seen.add(s.id);
					const [first, second] = set.moves.map(m => dex.moves.get(m));
					ok(s.exists && s.game === 'digimon' && new Set(set.moves).size === 4 && set.moves.every(m => dex.moves.get(m).exists && !dex.moves.get(m).isNonstandard), `${s.name}: four moves`);
					ok(first.category !== 'Status' && s.types.includes(first.type) && second.category !== 'Status', `${s.name}: two attacks, one of its type`);
					ok(set.level >= 50 && set.level <= 100 && (!set.item || dex.species.get(`${s.name}-X`).exists), `${s.name} at level ${set.level}`);
				}
			}
			ok(seen.size > 120, `most of them are drawn (${seen.size})`);
		},
		'the section keeps its own': () => {
			const section = Dex.mod('gen9partner');
			is([dex.species.get('agumon').baseStats.atk, section.species.get('agumon').baseStats.atk, section.species.get('dorumon').exists, Dex.species.get('dorumon').exists], [60, 75, false, false], "Infinity's Agumon there");
		},
	},
	rejuvenationreborn: {
		'the Fields': () => {
			ok(partner.FIELDS_FORMATS.includes(format.id) && !partner.isFormat(format.id), 'one of their formats');
			const b = battle(mon('Garchomp'), mon('Mew'), { preview: b => is([require('pokemon-showdown/dist/data/velvet/partner-fields.js').pick(b, b.p1, 'Volcanic Top')], [true], 'picked') });
			const log = b.log.join('\n');
			ok(/Pick a field/.test(log) && /-fieldstart\|move: Volcanic Top/.test(log) && b.field.pseudoWeather.volcanictop, 'fought on the one that was picked');
			ok(/-fieldstart\|move: /.test(battle(mon('Garchomp'), mon('Mew')).log.join('\n')), 'and on any without a pick');
		},
		'Crests and Megas of these two alone': () => {
			is(refused(mon('Luxray', ['wildcharge'], { item: 'Luxray Crest' })), null, "Luxray's Crest");
			is(refused(mon('Charizard', ['flamethrower'], { item: 'Charizardite X' })), null, 'an official Mega Stone');
			ok(refused(mon('Charizard', ['flamethrower'], { item: 'Charizardite Z' })), 'no other game\'s');
			ok(refused(mon('Sneasler-Aevian', [[...dex.species.getMovePool('sneasleraevian')][0]])), 'Sneasler-Aevian is Uber');
		},
		'who the rules bring back': () => {
			for (const name of ['Roaring Moon', 'Houndstone', 'Blaziken', 'Gholdengo', 'Dragapult', 'Regieleki']) is(refused(mon(name, ['protect'])), null, name);
			ok(refused(mon('Houndstone', ['lastrespects'])) && refused(mon('Mewtwo', ['psychic'])) && refused(mon('Kyogre', ['surf'])), 'and who they do not');
		},
	},
	insurgence: {
		'level 120': () => {
			is([refused(mon('Garchomp', ['earthquake'], { level: 120 })), !!refused(mon('Garchomp', ['earthquake'], { level: 121 }))], [null, true], 'allowed, and no more');
			const set = { ...mon('Garchomp', ['earthquake'], LIVE), level: undefined };
			is([new TeamValidator(format).validateSet(set, {}), set.level], [null, 120], 'and the usual one');
		},
		'its abilities of official Pokemon': () => is(['delibird', 'darkrai', 'zygarde'].map(s => Object.values(dex.species.get(s).abilities).map(toID)).map(a => a.filter(x => /winterjoy|absolution|powerconstruct/.test(x))).flat().length, 3, 'Winter Joy, Absolution, Power Construct'),
		'the Megas the official game has another of now': () => {
			const b = battle(mon('Froslass', ['icebeam'], { item: 'Froslassite' }), mon('Mew', ['splash'], NONE));
			turn(b, 'move 1 mega', 'move 1');
			is([b.me.species.name, b.me.getAbility().name, b.me.species.baseStats.spa], ['Froslass-Mega', 'Fur Coat', 120], 'its Mega Froslass');
			ok(refused(mon('Feraligatr', ['crunch'], { item: 'Feraligite' })), 'and Feraligatr\'s is Uber');
		},
		'Sheer Cold and Ice types': () => {
			const at = foe => use(mon('Articuno', ['sheercold'], NONE), mon(foe, ['splash'], NONE), { lucky: true }).b.foe.hp;
			ok(at('Regice') > 0 && at('Mew') === 0, 'immune, and nobody else');
		},
		'No Guard and one-hit KO moves': () => {
			const miss = move => use(mon('Machamp', [move], { ability: 'No Guard' }), mon('Mew', ['splash'], NONE), { before: b => { b.randomChance = () => false; } }).hits.length;
			is([miss('fissure'), miss('dynamicpunch')], [0, 1], 'only the other moves are certain');
		},
		'Ice Cleats': () => {
			const b = battle(mon('Scyther-Delta', ['splash'], { ability: 'Ice Cleats' }), mon('Mew'), { weather: 'hail' });
			near(b.me.getActionSpeed() / b.me.getStat('spe', true, true), 2, 'twice the Speed in hail');
		},
		'New Moon in the sixth generation': () => {
			const b = battle(mon('Mew', ['newmoon', 'darkpulse'], NONE), mon('Mew', ['splash'], NONE));
			const before = (turn(b, 'move 2'), b.dealt[0].damage);
			b.foe.hp = b.foe.maxhp;
			turn(b, 'move 1');
			turn(b, 'move 2');
			ok(b.field.weather === 'newmoon' && b.dealt[0].damage > before * 1.2, 'Dark moves are stronger');
		},
	},
	uranium: {
		'sleep lasts up to six turns': () => {
			const turns = new Set();
			for (let seed = 1; seed <= 60; seed++) {
				const b = battle(mon('Mew'), mon('Mew'), { seed: [seed, 2, 3, 4] });
				b.foe.setStatus('slp', b.me);
				turns.add(b.foe.statusState.time - 1);
			}
			is([...turns].sort(), [1, 2, 3, 4, 5, 6], 'one to six');
		},
		'Rest is two turns, and again by Sleep Talk': () => {
			const b = battle(mon('Mew', ['rest', 'sleeptalk'], NONE), mon('Mew', ['splash'], NONE));
			b.me.hp = 50;
			turn(b, 'move 1');
			is([b.me.status, b.me.statusState.time, b.me.hp], ['slp', 3, b.me.maxhp], 'asleep and healed');
			b.me.hp = 50;
			turn(b, 'move 2');
			is([b.me.status, b.me.statusState.time, b.me.hp], ['slp', 3, b.me.maxhp], 'and once more');
		},
		'Sleep Talk with a Choice item': () => {
			const b = battle(mon('Mew', ['sleeptalk', 'tackle'], { ...NONE, item: 'Choice Band' }), mon('Mew', ['splash'], NONE));
			b.me.setStatus('slp', b.me);
			b.me.statusState.time = 5;
			turn(b);
			const first = b.dealt.length;
			turn(b);
			is([first, b.dealt.length], [0, 0], 'it fails');
		},
		'Aftermath without fainting': () => {
			const { b } = use(mon('Mew', ['tackle'], NONE), mon('Snorlax', ['splash'], { ability: 'Aftermath' }));
			near((b.me.maxhp - b.me.hp) / b.me.maxhp, 0.25, 'a quarter');
		},
		'Atomizate and Energizate': () => {
			const at = ability => use(mon('Mew', ['swift'], { ability }), mon('Snorlax', ['splash'], NONE)).hits[0];
			is([at('Atomizate').type, at('Energizate').type], ['Nuclear', 'Electric'], 'their types');
			near(at('Energizate').damage / at('No Ability').damage, 1.3, 'and 1.3 times the power');
		},
		'Vaporize': () => is(use(mon('Mew', ['vaporize'], NONE), mon('Blastoise', ['splash'], NONE)).hits[0].mod, 1, 'super effective on Water'),
		'the sea monsters\' moves for one of them only': () => {
			const team = names => use(names.map(name => mon(name, ['oceanswrath'], NONE)), mon('Snorlax', ['splash'], NONE)).b;
			ok(team(['Leviathao']).foe.volatiles.partiallytrapped, 'it traps');
			is(team(['Leviathao', 'Krakanao']).foe.hp, team(['Leviathao', 'Krakanao']).foe.maxhp, 'and fails for two');
		},
		'Glacial Spear': () => {
			const { b, hits } = use(mon('Mew', ['glacialspear'], NONE), mon('Snorlax', ['splash'], NONE), { before: x => x.p2.addSideCondition('reflect', x.foe) });
			ok(hits[0].crit && !b.p2.sideConditions.reflect, 'a critical hit, and the screen is gone');
		},
		'Engulf': () => { const { b } = use(mon('Mew', ['engulf'], NONE), mon('Snorlax', ['splash'], NONE)); is([b.foe.boosts.def, b.foe.boosts.evasion], [-1, -1], 'both one stage lower'); },
		'Colossal Resilience': () => {
			const at = ability => use(mon('Mew', ['surf'], NONE), mon('Snorlax', ['splash'], { ability })).damage;
			near(at('Colossal Resilience') / at('No Ability'), 0.5, 'half');
		},
		'Tentacle Snare': () => is(use(mon('Mew', ['tackle'], { ability: 'Tentacle Snare' }), mon('Snorlax', ['splash'], NONE)).b.foe.boosts.spe, -1, 'Speed one stage lower'),
		'Scale Burst': () => {
			const { b } = use(mon('Mew', ['tackle'], NONE), mon('Snorlax', ['splash'], { ability: 'Scale Burst' }), { before: x => { x.foe.hp = Math.floor(x.foe.maxhp / 3) + 1; } });
			is([b.foe.boosts.atk, b.foe.boosts.spe, b.foe.boosts.def], [1, 1, -1], 'it bursts');
		},
		'no Plates, and Nuclear moves for Nuclear types alone': () => {
			ok(refused(mon('Gyarados', ['waterfall'], { item: 'Splash Plate' })), 'no Splash Plate');
			is(refused(mon('Gyarados', ['waterfall'], { item: 'Flying Gem' })), null, 'a Flying Gem');
			const wrong = dex.species.all().filter(s => !s.isNonstandard && !s.types.includes('Nuclear') && [...dex.species.getMovePool(s.id)].some(m => dex.moves.get(m).type === 'Nuclear' && !(s.prevo && dex.species.get(s.prevo).types.includes('Nuclear'))));
			is(wrong.map(s => s.name), [], 'none has one');
		},
		'the Stick is Barand\'s': () => is([dex.items.get('stick').onModifyCritRatio(1, { baseSpecies: { baseSpecies: 'Barand' } }), dex.items.get('stick').itemUser], [3, ['Barand', 'Barand-Nuclear']], 'two stages'),
	},
	xenoverse: {
		'Fairy and Sound in a fifth generation': () => {
			const on = (type, against) => (dex.getImmunity(type, against) ? dex.getEffectiveness(type, against) : null);
			is([on('Fairy', ['Dragon']), on('Dragon', ['Fairy']), on('Steel', ['Fairy']), on('Fairy', ['Steel'])], [1, null, 1, -1], 'Fairy');
			is([on('Sound', ['Flying']), on('Sound', ['Water']), on('Sound', ['Electric']), on('Electric', ['Sound']), on('Fairy', ['Sound'])], [1, 1, -1, 1, -1], 'Sound');
			is([dex.species.get('Gardevoir').types, dex.moves.get('Hyper Voice').type, dex.moves.get('Moonlight').type], [['Psychic', 'Fairy'], 'Sound', 'Fairy'], 'who and what is of them');
			ok(!Dex.forGen(5).types.get('Fairy').exists || Dex.forGen(5).types.get('Fairy').isNonstandard, 'and not in the generation itself');
		},
		'Titan and Elepunch by the rock': () => {
			const gigas = item => use(mon('Regigigas', ['elepunch'], { ability: 'Titan', item }), mon('Snorlax', ['splash'], NONE));
			for (const [item, type] of [['Heat Rock', 'Fire'], ['Damp Rock', 'Water'], ["King's Rock", 'Rock'], ['Smooth Rock', 'Electric'], ['Icy Rock', 'Ice']]) {
				const { b, hits } = gigas(item);
				is([b.me.getTypes(), hits[0].type], [['Normal', type], type], item);
			}
			is([gigas('').b.me.getTypes(), gigas('').hits[0].type], [['Normal'], 'Normal'], 'without one');
			ok(refused(mon('Regigigas', ['elepunch'], { ability: 'Titan' })), 'banned with Titan');
			is(refused(mon('Regigigas', ['elepunch'], { ability: 'Slow Start' })), null, 'and not with Slow Start');
		},
		'Defog clears both sides': () => {
			const { b } = use(mon('Mew', ['defog'], NONE), mon('Snorlax', ['splash'], NONE), { before: x => { x.p1.addSideCondition('stealthrock', x.foe); x.p1.addSideCondition('velvetscales', x.foe); x.p2.addSideCondition('spikes', x.me); } });
			is([Object.keys(b.p1.sideConditions), Object.keys(b.p2.sideConditions)], [[], []], 'nothing left');
		},
		'weather from an Ability stays': () => {
			const b = battle(mon('Pelipper', ['splash'], { ability: 'Drizzle' }), mon('Mew'));
			for (let i = 0; i < 7; i++) turn(b);
			is(b.field.weather, 'raindance', 'rain');
		},
		'Megas, its own and official ones': () => {
			for (const [name, item, into] of [['Audino', 'Audinite', 'Audino-Mega'], ['Luxray', 'Luxrite', 'Luxray-Mega'], ['Scizor', 'Scizorite', 'Scizor-Mega']]) {
				const b = battle(mon(name, ['splash'], { item }), mon('Mew'));
				turn(b, 'move 1 mega');
				is(b.me.species.name, into, into);
			}
			is([dex.species.get('Audino-Mega').types, dex.species.get('Aggron-Mega').abilities[0]], [['Sound', 'Fairy'], 'Technician'], 'as the game has them');
			ok(refused(mon('Pidgeot', ['fly'], { item: 'Pidgeotite' })), 'none that has no Mega there');
			is(refused(mon('Snorlax', ['bodyslam'], { item: 'Assault Vest', ability: 'Thick Fat' })), null, 'its later items');
		},
	},
	daybreak: {
		'Rock does nothing special to Ice': () => {
			is([dex.getEffectiveness('Rock', ['Ice']), dex.getEffectiveness('Rock', ['Fire']), dex.getEffectiveness('Fighting', ['Ice'])], [0, 1, 1], 'Rock on Ice');
			is(Dex.forGen(7).getEffectiveness('Rock', ['Ice']), 1, 'and not in the generation itself');
		},
		'its two moves': () => {
			ok(use(mon('Charizard', ['skystrike'], NONE), mon('Snorlax', ['splash'], NONE)).damage > 0, 'Sky Strike');
			is([dex.moves.get('Poltervenom').type, refused(mon('Venusaur', ['poltervenom'], { ability: 'Overgrow' })), dex.moves.get('Cut').type], ['Ghost', null, 'Steel'], 'Poltervenom and Cut');
		},
		'official ones as the game has them': () => {
			is([dex.species.get('Vaporeon').baseStats.hp, dex.species.get('Boldore').types, dex.species.get('Volcanion').baseStats.hp], [90, ['Ground', 'Ghost'], 100], 'changed');
			ok(refused(mon('Gigalith', ['earthquake'], { ability: 'Sand Stream' })), 'Gigalith is only there as the Armiran one');
			is(refused(mon('Gigalith-Armira', ['earthpower'], { ability: 'Levitate' })), null, 'who is');
			is(refused(mon('Corviknight', ['bravebird'], { ability: 'Pressure', item: 'Heavy-Duty Boots' })), null, 'a later one, with a later item');
			ok(refused(mon('Rillaboom', ['woodhammer'], { ability: 'Overgrow' })), 'and not one that is not on its lists');
		},
		'Megas, its own and official ones': () => {
			for (const [name, item, into] of [['Heliolisk', 'Heliolite', 'Heliolisk-Mega'], ['Blastoise', 'Blastoisinite X', 'Blastoise-Mega-X'], ['Blastoise', 'Blastoisinite', 'Blastoise-Mega'], ['Garchomp-Armira', 'Garchompite Armira', 'Garchomp-Armira-Mega']]) {
				const b = battle(mon(name, ['splash'], { item }), mon('Mew'));
				turn(b, 'move 1 mega');
				is(b.me.species.name, into, into);
			}
		},
	},
	untamed: {
		'its type chart': () => {
			is([dex.getEffectiveness('Bug', ['Fairy']), dex.getEffectiveness('Water', ['Ice']), dex.getEffectiveness('Ice', ['Water'])], [1, -1, -1], 'Bug on Fairy, Water on Ice');
			is([Dex.forGen(8).getEffectiveness('Bug', ['Fairy']), Dex.forGen(8).getEffectiveness('Water', ['Ice'])], [-1, 0], 'and not in the generation itself');
		},
		'Frostbite for freezing': () => {
			const frozen = Object.values(dex.data.Moves).filter(move => [move, move.secondary, ...(move.secondaries || [])].some(row => row && row.status === 'frz')).map(move => move.name);
			is(frozen, [], 'no move freezes');
			const b = battle(mon('Mew', ['splash'], NONE), mon('Snorlax', ['splash'], NONE));
			b.foe.trySetStatus('frb', b.me);
			const before = b.foe.hp;
			turn(b);
			is([b.foe.status, before - b.foe.hp], ['frb', Math.floor(b.foe.baseMaxhp / 16)], 'a sixteenth');
		},
		'two turns of sleep': () => {
			for (let seed = 1; seed <= 8; seed++) {
				const b = battle(mon('Mew', ['splash'], NONE), mon('Snorlax', ['tackle'], NONE), { seed: [seed, 2, 3, 4] });
				b.foe.trySetStatus('slp', b.me);
				const asleep = [0, 0, 0].map(() => { turn(b); return b.foe.status; });
				is(asleep, ['slp', 'slp', ''], `seed ${seed}`);
			}
		},
		'confusion and flinching': () => {
			const b = battle(mon('Snorlax', ['splash'], NONE), mon('Mew', ['splash'], NONE));
			b.foe.addVolatile('confusion', b.me); b.me.addVolatile('confusion', b.foe);
			is([!!b.foe.volatiles.confusion, !!b.me.volatiles.confusion], [false, true], 'not a Psychic type');
			const c = battle(mon('Snorlax', ['splash'], NONE), mon('Mew', ['splash'], NONE));
			const flinches = (id = 'ironhead') => { const got = c.foe.addVolatile('flinch', c.me, dex.moves.get(id)); c.foe.removeVolatile('flinch'); return !!got; };
			const seen = [flinches()];
			for (let i = 0; i < 3; i++) { turn(c); seen.push(flinches()); }
			is(seen, [false, true, false, true], 'not in the first turn, not twice in a row');
			const d = battle(mon('Mew', ['fakeout'], NONE), mon('Snorlax', ['tackle'], NONE));
			turn(d);
			is(d.me.hp, d.me.maxhp, 'but by Fake Out');
		},
		'Stealth Rock, Spikes and Sticky Web': () => {
			const comes = (hazard, foe, extra = NONE) => {
				const b = battle(mon('Mew', ['splash'], NONE), [mon('Mew', ['splash'], NONE), mon(foe, ['splash'], extra)]);
				b.p2.addSideCondition(hazard, b.me);
				turn(b, 'move 1', 'switch 2');
				const it = b.p2.active[0];
				return Math.round(it.maxhp / (it.maxhp - it.hp || Infinity));
			};
			is([comes('stealthrock', 'Charizard'), comes('stealthrock', 'Snorlax'), comes('stealthrock', 'Snorlax', { ability: 'Overcoat' }), comes('spikes', 'Snorlax', { ability: 'Overcoat' }), comes('spikes', 'Snorlax')], [4, 8, 0, 0, 8], 'by ground');
			const b = battle(mon('Mew', ['splash'], NONE), [mon('Mew', ['splash'], NONE), mon('Snorlax', ['splash'], NONE)]);
			b.p2.addSideCondition('stickyweb', b.me);
			const there = [1, 2, 3].map(() => { turn(b, 'move 1', 'switch 2'); return !!b.p2.sideConditions.stickyweb; });
			is(there, [true, true, false], 'the third takes the web');
		},
		'Rapid Spin, Defog and Tailwind': () => {
			const spin = hazard => { const b = battle(mon('Mew', ['rapidspin'], NONE), mon('Snorlax', ['splash'], NONE)); if (hazard) b.p1.addSideCondition('spikes', b.foe); turn(b); return [b.me.boosts.spe, !!b.p1.sideConditions.spikes]; };
			is([spin(false), spin(true)], [[0, false], [1, false]], 'faster for clearing');
			const b = battle(mon('Mew', ['tailwind', 'defog'], NONE), mon('Snorlax', ['splash'], NONE));
			turn(b);
			const on = [!!b.p1.sideConditions.tailwind];
			turn(b); on.push(!!b.p1.sideConditions.tailwind); turn(b); on.push(!!b.p1.sideConditions.tailwind);
			is(on, [true, true, false], 'three turns');
			turn(b); turn(b, 'move 2');
			ok(!b.p1.sideConditions.tailwind, 'Defog blows it away');
		},
		'Hail and Aurora Veil': () => {
			const at = (foe, hail, veil, screen) => {
				const b = battle(mon('Mew', ['strength'], NONE), mon(foe, ['splash'], NONE));
				if (hail) b.field.setWeather('hail', b.me);
				if (veil) b.p2.addSideCondition('auroraveil', b.foe);
				if (screen) b.p2.addSideCondition('reflect', b.foe);
				turn(b);
				return b.dealt[0].damage;
			};
			near(at('Snorlax', true, true) / at('Snorlax', true), 0.8, 'a fifth less');
			near(at('Snorlax', true, true, true) / at('Snorlax', true, false, true), 0.8, 'with Reflect as well');
			const b = battle(mon('Mew', ['splash'], NONE), mon('Snorlax', ['splash'], NONE));
			b.field.setWeather('hail', b.me); b.p2.addSideCondition('auroraveil', b.foe);
			b.field.clearWeather(); turn(b);
			ok(!b.p2.sideConditions.auroraveil, 'and gone with the Hail');
			const fire = hail => { const c = battle(mon('Mew', ['firepunch'], NONE), mon('Glalie', ['splash'], NONE)); if (hail) c.field.setWeather('hail', c.me); turn(c); return c.dealt[0].damage; };
			if (dex.species.get('Glalie').exists) near(fire(true) / fire(false), 0.75, 'Ice in Hail');
		},
		'Gravity and evasion': () => {
			const at = (gravity, item = '') => { const b = battle(mon('Mew', ['bodyslam'], NONE), mon('Snorlax', ['splash'], { ...NONE, item })); if (gravity) b.field.addPseudoWeather('gravity', b.me); turn(b); return b.dealt[0].damage; };
			near(at(true) / at(false), 4 / 3, 'a third more');
			near(at(true, 'Float Stone') / at(false, 'Float Stone'), 1, 'not with a Float Stone');
			const { b } = use(mon('Mew', ['doubleteam'], NONE), mon('Snorlax', ['splash'], NONE));
			is([b.me.boosts.evasion, b.me.boosts.accuracy, b.me.boosts.spe], [0, 1, 1], 'Double Team');
			is(refused(mon('Mollucotta', ['splash'])) && refused(mon('Mollucotta', ['splash'])).some(line => /Evasion/.test(line)), false, 'nothing about evasion');
		},
		'Curse, Stored Power, Destiny Bond, Miracle Eye': () => {
			const curse = battle(mon('Gengar', ['curse'], NONE), mon('Snorlax', ['splash'], NONE));
			turn(curse);
			is([curse.me.maxhp - curse.me.hp, curse.foe.maxhp - curse.foe.hp], [Math.floor(curse.me.maxhp / 8), Math.floor(curse.foe.maxhp / 16)], 'an eighth for a sixteenth');
			const power = boosts => { const b = battle(mon('Mew', ['storedpower'], NONE), mon('Snorlax', ['splash'], NONE)); b.boost(boosts, b.me); return dex.moves.get('storedpower').basePowerCallback.call(b, b.me); };
			is([power({}), power({ spa: 2 }), power({ spa: 2, atk: -1 }), power({ spa: -2 })], [20, 60, 40, 20], 'Stored Power');
			const bond = hurt => { const b = battle(mon('Gengar', ['destinybond'], NONE), mon('Snorlax', ['splash'], NONE)); if (hurt) b.me.hp--; turn(b); return !!b.me.volatiles.destinybond; };
			is([bond(false), bond(true)], [true, false], 'Destiny Bond');
			const eye = foe => { const b = battle(mon('Snorlax', ['strength'], NONE), mon(foe, ['splash'], NONE)); const n = () => b.foe.runEffectiveness(dex.getActiveMove('strength')); b.foe.addVolatile('miracleeye', b.me); const on = n(); return [on, b.foe.runImmunity(dex.getActiveMove('strength'))]; };
			is(eye('Steelix'), [1, true], 'Miracle Eye');
			is(eye('Gengar'), [1, true], 'on a Ghost');
		},
		'Pepper Spray and Titan\'s Wrath': () => {
			const pepper = use(mon('Mew', ['pepperspray'], NONE), mon('Snorlax', ['splash'], NONE));
			ok(pepper.damage > 0 && pepper.hits[0].type === 'Grass', 'Pepper Spray');
			const wrath = (species, evs) => { const b = battle(mon(species, ['titanswrath'], NONE), mon('Mew', ['splash'], NONE)); turn(b); return b.dealt[0]; };
			ok(wrath('Snorlax').damage > 0 && wrath('Shuckle').damage > 3 * use(mon('Shuckle', ['strength'], NONE), mon('Mew', ['splash'], NONE)).damage, 'by the highest stat');
			is(wrath('Snorlax').type, 'Normal', 'and the first type');
		},
		'its items': () => {
			const at = (item, move = 'strength', hp) => { const b = battle(mon('Mew', [move], NONE), mon('Chansey', ['splash'], { ...NONE, item })); if (hp) b.foe.hp = Math.floor(b.foe.maxhp * hp); turn(b); return b.dealt[0].damage; };
			near(at('Melee Vest') / at(''), 2 / 3, 'Melee Vest', 0.04);
			near(at('Eviolite') / at(''), 2 / 3, 'Eviolite', 0.04);
			near(at('Eviolite', 'strength', 0.45) / at('', 'strength', 0.45), 1 / 1.2, 'and hurt', 0.04);
			const b = battle(mon('Mew', ['splash'], NONE), mon('Snorlax', ['splash'], { ...NONE, item: 'Nylo Berry' }));
			b.foe.hp = Math.floor(b.foe.maxhp / 4);
			turn(b);
			is([b.foe.hp, b.foe.status, b.foe.item], [b.foe.maxhp, 'slp', ''], 'Nylo Berry');
			const heals = item => { const c = battle(mon('Mew', ['recover'], { ...NONE, item }), mon('Snorlax', ['splash'], NONE)); c.me.hp = 1; turn(c); return [c.me.hp - 1, c.me.moveSlots[0].maxpp - c.me.moveSlots[0].pp]; };
			near(heals('Cologne Case')[0] / heals('')[0], 1.3, 'Cologne Case');
			is([heals('Cologne Case')[1], heals('')[1]], [2, 1], 'for double the PP');
		},
		'abilities for the sand, the hail and the sun': () => {
			const at = (ability, weather, move) => { const b = battle(mon('Mew', [move], NONE), mon('Snorlax', ['splash'], { ability })); b.field.setWeather(weather, b.me); turn(b); return b.dealt[0].damage; };
			near(at('Sand Veil', 'sandstorm', 'strength') / at('Overcoat', 'sandstorm', 'strength'), 1 / 1.3, 'Sand Veil', 0.04);
			near(at('Snow Cloak', 'hail', 'surf') / at('Overcoat', 'hail', 'surf'), 1 / 1.3, 'Snow Cloak', 0.04);
			for (const [ability, weather] of [['Rain Dish', 'raindance'], ['Ice Body', 'hail'], ['Healing Sun', 'sunnyday']]) {
				const b = battle(mon('Mew', ['splash'], { ability }), mon('Snorlax', ['splash'], NONE));
				b.me.hp = 100; b.field.setWeather(weather, b.me); turn(b);
				is(b.me.hp - 100, Math.floor(b.me.maxhp / 8), ability);
			}
			const c = battle(mon('Castform', ['splash'], { item: 'Icy Rock' }), mon('Mew', ['splash'], NONE));
			is([c.field.weather, c.me.species.name], ['hail', 'Castform-Snowy'], 'Forecast with a rock');
		},
		'abilities that see through or hold': () => {
			const hits = (mine, theirs, boost) => { const b = battle(mon('Mew', ['strength'], { ability: mine }), mon('Snorlax', ['splash'], { ability: theirs })); b.boost(boost === 'def' ? { def: 2 } : { atk: 2 }, boost === 'def' ? b.foe : b.me); turn(b); return b.dealt[0].damage; };
			near(hits('Hyper Cutter', 'No Ability', 'def') / hits('No Ability', 'No Ability', 'def'), 2, 'Hyper Cutter', 0.04);
			near(hits('No Ability', 'Big Pecks', 'atk') / hits('No Ability', 'No Ability', 'atk'), 0.5, 'Big Pecks', 0.04);
			ok(use(mon('Mew', ['strength'], { ability: 'Normalize' }), mon('Gengar', ['splash'], NONE)).damage > 0, 'Normalize');
			ok(use(mon('Mew', ['sludgebomb'], { ability: 'Corrosion' }), mon('Steelix', ['splash'], NONE)).damage > 0, 'Corrosion');
			const run = battle(mon('Mew', ['splash'], { ability: 'Runaway' }), mon('Wobbuffet', ['splash'], { ability: 'Shadow Tag' }));
			turn(run);
			is(run.me.trapped, false, 'Runaway');
			const stall = battle(mon('Mew', ['splash'], { ability: 'Stall', item: 'Leftovers' }), mon('Snorlax', ['splash'], NONE));
			stall.me.hp = 100; turn(stall); const first = stall.me.hp - 100; turn(stall);
			is([first, stall.me.hp - 100 - first].map(n => n / Math.floor(stall.me.maxhp / 16)), [2, 2], 'Stall');
			const heal = battle(mon('Mew', ['splash'], { ability: 'Healer' }), mon('Snorlax', ['splash'], NONE));
			heal.me.setStatus('par');
			const ill = [1, 2, 3].map(() => { turn(heal); return heal.me.status; });
			is(ill[2], '', 'Healer');
			const moody = battle(mon('Mew', ['splash'], { ability: 'Moody' }), mon('Snorlax', ['splash'], NONE));
			for (let i = 0; i < 4; i++) turn(moody);
			is(Object.values(moody.me.boosts).filter(Boolean), [2], 'Moody: one stat at a time');
		},
		'Dubious and Presage': () => {
			const b = battle([mon('Mew', ['splash'], { ability: 'Dubious' }), mon('Pidgeot', ['tackle'], { ability: 'Keen Eye' })], mon('Snorlax', ['splash'], NONE));
			is([b.me.species.name, b.me.getTypes(), b.me.moveSlots[0].id], ['Pidgeot', ['Normal', 'Flying', 'Dark'], 'tackle'], 'as its ally, and Dark');
			turn(b);
			const c = battle(mon('Mew', ['firepunch', 'strength', 'splash'], { ability: 'Presage' }), mon('Snorlax', ['splash'], NONE));
			c.field.setWeather('raindance', c.foe);
			turn(c);
			const sun = c.dealt[0].damage;
			is(c.field.weather, 'raindance', 'the old weather is back');
			near(sun / use(mon('Mew', ['firepunch'], NONE), mon('Snorlax', ['splash'], NONE)).damage, 1.5, 'and it was Sun');
		},
		'what lasts, and what comes back': () => {
			const b = battle(mon('Snorlax', ['outrage'], { ability: 'Own Tempo' }), mon('Shuckle', ['recover'], NONE));
			for (let i = 0; i < 4; i++) { is(!!b.me.volatiles.lockedmove, i > 0, `Outrage, turn ${i + 1}`); turn(b); }
			ok(!b.me.volatiles.lockedmove, 'four turns of it');
			const loaf = battle(mon('Snorlax', ['recover', 'strength'], { ability: 'Truant' }), mon('Shuckle', ['splash'], NONE));
			loaf.me.hp = 100;
			is([1, 2].map(() => { turn(loaf, 'move 2'); return loaf.dealt.length; }), [1, 0], 'Truant loafs');
			turn(loaf, 'move 2'); turn(loaf, 'move 1');
			ok(loaf.me.hp > 100, 'but may heal');
			const quick = item => { const c = battle(mon('Shuckle', ['strength'], { ...NONE, item }), mon('Mew', ['strength'], NONE), { lucky: true }); turn(c); return [c.dealt[0].by, c.dealt.find(hit => hit.by === 'p1').damage]; };
			is([quick('')[0], quick('Quick Claw')[0]], ['p2', 'p1'], 'Quick Claw');
			near(quick('Quick Claw')[1] / quick('')[1], 1.2, 'and harder', 0.05);
			const party = battle([mon('Mew', ['memento'], { ability: 'Party Popper' }), mon('Snorlax', ['splash'], NONE)], mon('Shuckle', ['splash'], NONE));
			party.p1.pokemon[1].hp = 1;
			turn(party); party.choose('p1', 'switch 2');
			is(party.p1.active[0].hp, 1 + Math.floor(party.p1.active[0].maxhp / 2), 'Party Popper');
			const ring = battle(mon('Mew', ['aquaring', 'trumpcard', 'magnitude'], NONE), mon('Snorlax', ['splash'], NONE));
			ring.me.setStatus('brn'); turn(ring);
			is(ring.me.status, '', 'Aqua Ring');
			is([2, 3].map(n => { turn(ring, `move ${n}`); return ring.dealt.length; }), [1, 1], 'Trump Card and Magnitude');
		},
		'who is in it': () => {
			ok(refused(mon('Garchomp', ['earthquake'], { ability: 'Rough Skin' })), 'nobody who is not in the game');
			is(refused(mon('Hylarmos', [dex.species.getLearnsetData('hylarmos').learnset && Object.keys(dex.species.getLearnsetData('hylarmos').learnset)[0]])), null, 'its strongest are');
		},
	},
	sanctified: {
		'official moves as it has them': () => {
			const moves = 'poisontail:tox:20 dragonclaw:atk:20 direclaw:psn:100 highhorsepower:flinch:10'.split(' ').map(row => row.split(':'));
			for (const [id, what, chance] of moves) {
				const { secondary } = dex.moves.get(id);
				is([secondary.status || secondary.volatileStatus || Object.keys(secondary.boosts)[0], secondary.chance], [what, +chance], id);
			}
			is([dex.moves.get('acid').type, dex.moves.get('bounce').type, dex.moves.get('xscissor').critRatio, dex.moves.get('airslash').accuracy], ['Clean', 'Elastic', 2, 100], 'and in numbers');
			const roar = battle(mon('Mew', ['roaroftime', 'splash'], NONE), mon('Snorlax', ['splash'], NONE));
			turn(roar);
			ok(roar.me.getMoveRequestData().moves[0].disabled && !roar.me.volatiles.mustrecharge, 'Roar of Time not twice, and no rest');
			const wall = move => use(mon('Shuckle', [move], NONE), mon('Snorlax', ['splash'], NONE)).damage;
			ok(wall('behemothbash') > 5 * wall('strength'), 'Behemoth Bash by Defense');
			const b = battle(mon('Mew', ['aeroblast'], NONE), mon('Snorlax', ['splash'], NONE));
			b.p1.addSideCondition('spikes', b.foe); b.p2.addSideCondition('reflect', b.foe); b.field.setTerrain('grassyterrain', b.me);
			turn(b);
			is([Object.keys(b.p1.sideConditions).length, Object.keys(b.p2.sideConditions).length, b.field.terrain, b.foe.boosts.evasion], [0, 0, '', -1], 'Aeroblast sweeps');
			const dew = battle(mon('Mew', ['lifedew'], NONE), mon('Snorlax', ['splash'], NONE));
			dew.me.hp = 1; turn(dew);
			is(dew.me.hp, 1 + Math.round(dew.me.maxhp / 3), 'Life Dew');
		},
		'the moves only official Pokemon have': () => {
			const at = move => use(mon('Mew', [move], NONE), mon('Snorlax', ['splash'], NONE));
			for (const move of ['poisonhorn', 'beastrampage', 'emperorvine']) ok(at(move).damage > 0, move);
			is([at('windchill').b.foe.status, dex.moves.get('windchill').accuracy], ['frz', 75], 'Windchill');
			is([at('buffup').b.me.boosts.atk, at('emperorvine').b.me.boosts.atk, at('emperorvine').b.me.boosts.spa], [3, -1, 1], 'Buff Up and Emperor Vine');
			is(at('forestsvoice').b.field.terrain, 'grassyterrain', "Forest's Voice");
			const shock = battle(mon('Mew', ['lockonshock'], NONE), [mon('Mew', ['splash'], NONE), mon('Snorlax', ['splash'], NONE)]);
			turn(shock, 'move 1', 'switch 2');
			const came = shock.dealt[0].damage;
			turn(shock);
			near(came / shock.dealt[0].damage, 1.5, 'Lock-on Shock');
			const pierce = battle(mon('Mew', ['wavepierce'], NONE), mon('Snorlax', ['protect'], NONE));
			pierce.p2.addSideCondition('lightscreen', pierce.foe); turn(pierce);
			ok(pierce.dealt[0].damage > 0 && !pierce.p2.sideConditions.lightscreen, 'Wave Pierce');
		},
		'its items': () => {
			const at = (mine, move, foe, theirs = '') => use(mon(mine[0], [move], { ...NONE, item: mine[1] || '' }), mon(foe, ['splash'], { ...NONE, item: theirs })).damage;
			near(at(['Persian', 'Amulet Coin'], 'strength', 'Snorlax') / at(['Persian'], 'strength', 'Snorlax'), 1.5, 'Amulet Coin', 0.04);
			is(at(['Mew'], 'darkpulse', 'Grumpig', 'Purity Pearl'), 0, 'Purity Pearl');
			near(at(['Mew'], 'acid', 'Trubbish', 'Cumber Berry') / at(['Mew'], 'acid', 'Trubbish'), dex.getEffectiveness('Clean', dex.species.get('Trubbish')) > 0 ? 0.5 : 1, 'Cumber Berry', 0.05);
			near(at(['Mew'], 'closecombat', 'Mew', 'Belue Berry') / at(['Mew'], 'closecombat', 'Mew'), 0.5, 'Belue Berry against a Tough move', 0.04);
			near(at(['Latios', 'Soul Dew'], 'surf', 'Snorlax') / at(['Latios'], 'surf', 'Snorlax'), 1.5, 'Soul Dew', 0.04);
			const bell = battle(mon('Mew', ['strength'], { ...NONE, item: 'Shell Bell' }), mon('Snorlax', ['splash'], NONE));
			bell.me.hp = 1; turn(bell);
			is(bell.me.hp, 1 + Math.floor(bell.dealt[0].damage / 4), 'Shell Bell');
			const orb = battle(mon('Mew', ['splash'], { ...NONE, item: 'Frost Orb' }), mon('Snorlax', ['splash'], NONE));
			turn(orb);
			is(orb.me.status, 'frb', 'Frost Orb');
		},
		'official ones as it has them, and what is legal': () => {
			is([dex.species.get('Wigglytuff').types, dex.species.get('Luxray').types, dex.species.get('Persian').baseStats.atk, dex.species.get('Glaceon').abilities[0]], [['Elastic', 'Fairy'], ['Electric', 'Dark'], 110, 'Frigid'], 'changed');
			is([dex.species.get('Absol-Mega-Z').abilities[0], dex.species.get('Tatsugiri-Curly-Mega').abilities[0], dex.abilities.get('Special Order').exists], ['Sharpness', 'Special Order', true], 'the later Megas');
			is(refused(mon('Luxray', ['lockonshock'], { ability: 'Intimidate' })), null, 'Luxray and its move');
			is(refused(mon('Wobbuffet', ['counter'], { ability: 'Telepathy', item: 'Fire Gem' })), null, 'Fire Gem');
			ok(refused(mon('Charizard', ['flamethrower'], { ability: 'Blaze', item: 'Firium Z' })), 'no Firium Z');
			is(refused(mon('Kommo-o', ['clangingscales'], { ability: 'Overcoat', item: 'Kommonium Z' })), null, 'but Kommonium Z');
			ok(refused(mon('Milotic-Delta', ['scald'])), 'and no other game\'s');
		},
	},
	espionage: {
		'its Megas, and no other': () => {
			for (const [name, item, into] of [['Machamp', 'Machampite Espionage', 'Machamp-Mega'], ['Hatterene', 'Hatterenite', 'Hatterene-Mega'], ['Gengar', 'Gengarite Y', 'Gengar-Mega-Y']]) {
				is(refused(mon(name, ['protect'], { item })), null, item);
				const b = battle(mon(name, ['splash'], { item }), mon('Mew'));
				turn(b, 'move 1 mega');
				is(b.me.species.name, into, into);
			}
			ok(refused(mon('Gengar', ['protect'], { item: 'Gengarite', ability: 'Cursed Body' })), 'not Gengarite');
		},
		'who is in it, and with what': () => {
			is(refused(mon('Aegislash', ['shadowball'], { ability: 'Stance Change' })), null, 'Aegislash is');
			ok(refused(mon('Beedrill', ['uturn'], { ability: 'Swarm' })), 'Beedrill is not');
			is(refused(mon('Abomasnow', ['lightscreen'], { ability: 'Snow Warning' })), null, 'a move of an older game');
			ok(refused(mon('Abomasnow', ['hiddenpower'], { ability: 'Snow Warning' })), 'and none that is gone');
		},
	},
	radicalred: {
		'its own moves, and those that do something else': () => {
			const at = (move, options) => use(mon('Mew', [move], NONE), mon('Snorlax', ['splash'], NONE), options);
			for (const move of ['aquafang', 'sonicslash', 'soulrobbery', 'prismlaser', 'flash', 'beatup']) ok(at(move).damage > 0, move);
			ok(at('prismlaser').b.me.volatiles.mustrecharge, 'Prism Laser rests');
			const steal = battle(mon('Mew', ['soulrobbery'], NONE), mon('Snorlax', ['splash'], NONE));
			steal.boost({ atk: 2 }, steal.foe); turn(steal);
			is([steal.me.boosts.atk, steal.foe.boosts.atk], [2, 0], 'Soul Robbery');
			is([at('sandattack').b.foe.boosts, at('smokescreen').b.foe.boosts].map(b => [b.atk, b.accuracy]), [[-1, 0], [-1, 0]], 'Attack, not accuracy');
			is(at('blastburn').b.me.volatiles.mustrecharge && true, true, 'Blast Burn rests');
			const last = battle(mon('Mew', ['blastburn'], NONE), [mon('Snorlax', ['splash'], NONE), mon('Mew')]);
			last.foe.hp = 1; turn(last);
			ok(!last.me.volatiles.mustrecharge, 'but not if it was enough');
			is(at('hydrocannon', { lucky: true }).b.foe.status, 'frb', 'Hydro Cannon');
			const roar = battle(mon('Mew', ['roaroftime'], NONE), [mon('Snorlax', ['splash'], NONE), mon('Shuckle')]);
			turn(roar);
			is(roar.p2.active[0].species.name, 'Shuckle', 'Roar of Time');
			const skull = battle(mon('Mew', ['skullbash'], NONE), mon('Snorlax', ['splash'], NONE));
			turn(skull);
			is([skull.me.boosts.atk, skull.me.boosts.def], [1, 1], 'Skull Bash');
			const wave = who => { const b = battle(mon(who, ['splash'], NONE), mon('Snorlax')); const move = dex.getActiveMove('thunderwave'); move.onModifyMove.call(b, move, b.me); return move.accuracy; };
			is([wave('Pikachu'), wave('Mew')], [true, 90], "Thunder Wave can't miss for an Electric type");
		},
		'frostbite for freezing': () => {
			is(Object.values(dex.data.Moves).filter(move => [move, move.secondary, ...(move.secondaries || [])].some(row => row && row.status === 'frz')).map(move => move.name), [], 'no move freezes');
			const b = battle(mon('Mew', ['splash'], NONE), mon('Snorlax', ['splash'], { ability: 'Magma Armor' }));
			is([b.foe.trySetStatus('frb', b.me), b.foe.status], [false, ''], 'Magma Armor');
		},
		'its own abilities': () => {
			const at = (ability, move, foe = 'Snorlax', theirs = 'No Ability') => use(mon('Mew', [move], { ability }), mon(foe, ['splash'], { ability: theirs })).damage;
			near(at('Striker', 'blazekick') / at('No Ability', 'blazekick'), 1.3, 'Striker');
			near(at('Feline Prowess', 'surf') / at('No Ability', 'surf'), 2, 'Feline Prowess');
			near(at('Sage Power', 'surf') / at('No Ability', 'surf'), 1.5, 'Sage Power');
			near(at('Cash Splash', 'surf') / at('No Ability', 'surf'), 2, 'Cash Splash');
			near(at('Bull Rush', 'strength') / at('No Ability', 'strength'), 1.2, 'Bull Rush');
			near(at('Fatal Precision', 'drainpunch') / at('No Ability', 'drainpunch'), 1.2, 'Fatal Precision');
			near(at('No Ability', 'surf', 'Snorlax', 'Blubber Defense') / at('No Ability', 'surf'), 0.5, 'Blubber Defense');
			near(at('Transistor', 'thunderbolt') / at('No Ability', 'thunderbolt'), 1.5, 'Transistor');
			ok(at('Bone Zone', 'bonerush', 'Pidgeot') > 0 && at('No Ability', 'bonerush', 'Pidgeot') === 0, 'Bone Zone');
			is(at('No Ability', 'rockslide', 'Snorlax', 'Mountaineer'), 0, 'Mountaineer');
			const fast = battle(mon('Mew', ['splash'], { ability: 'Quill Rush' }), mon('Snorlax', ['splash'], NONE));
			const before = fast.me.getStat('spe'); turn(fast);
			near(before / fast.me.getStat('spe'), 1.5, 'Quill Rush, once');
			const lock = battle(mon('Mew', ['surf', 'splash'], { ability: 'Sage Power' }), mon('Snorlax', ['splash'], NONE));
			turn(lock);
			ok(lock.me.getMoveRequestData().moves[1].disabled, 'Sage Power holds to a move');
			const bad = battle(mon('Mew', ['overheat', 'doubleedge'], { ability: 'Bad Company' }), mon('Snorlax', ['splash'], NONE));
			turn(bad); turn(bad, 'move 2');
			is([bad.me.boosts.spa, bad.me.hp], [0, bad.me.maxhp], 'Bad Company');
			const rock = battle(mon('Mew', ['splash'], NONE), [mon('Mew'), mon('Snorlax', ['splash'], { ability: 'Frozen Mist' })]);
			rock.p2.addSideCondition('stealthrock', rock.me); turn(rock, 'move 1', 'switch 2');
			is(rock.p2.active[0].hp, rock.p2.active[0].maxhp, 'Frozen Mist');
			const again = battle(mon('Mew', ['strength'], NONE), mon('Snorlax', ['splash'], { ability: 'Phoenix Down' }));
			again.foe.hp = 1; turn(again);
			is(again.foe.hp, Math.floor(again.foe.maxhp / 2) + (again.foe.maxhp % 2 ? 0 : 0), 'Phoenix Down', 1);
			is(battle(mon('Mew', ['splash'], { ability: 'Valiant Shield' }), mon('Snorlax')).me.boosts.def, 1, 'Valiant Shield');
		},
		'official abilities as it has them': () => {
			const protean = battle(mon('Mew', ['surf', 'thunderbolt'], { ability: 'Protean' }), mon('Snorlax', ['splash'], NONE));
			turn(protean); const first = protean.me.getTypes().join(); turn(protean, 'move 2');
			is([first, protean.me.getTypes().join()], ['Water', 'Electric'], 'Protean every time');
			const bond = battle(mon('Greninja', ['surf'], { ability: 'Battle Bond' }), [mon('Snorlax', ['splash'], NONE), mon('Mew')]);
			bond.foe.hp = 1; turn(bond);
			is(bond.me.species.name, 'Greninja-Ash', 'Battle Bond');
			const mimi = battle(mon('Mew', ['shadowball'], NONE), mon('Mimikyu', ['splash'], { ability: 'Disguise' }));
			turn(mimi);
			is([mimi.foe.hp, mimi.foe.species.name], [mimi.foe.maxhp, 'Mimikyu-Busted'], 'Disguise');
			ok(use(mon('Mew', ['sludgebomb'], { ability: 'Corrosion' }), mon('Steelix', ['splash'], NONE)).damage > 0, 'Corrosion');
		},
		'official ones as the game has them, with their stones': () => {
			is([dex.species.get('Luxray').types, dex.species.get('Samurott').types, dex.species.get('Rapidash').abilities[1] || dex.species.get('Rapidash').abilities[0]].flat().slice(0, 4), ['Electric', 'Dark', 'Water', 'Steel'], 'changed');
			for (const [name, item, into] of [['Garchomp', 'Garchompite', 'Garchomp-Mega'], ['Absol', 'Absolite', 'Absol-Mega']]) {
				is(refused(mon(name, ['protect'], { item })), null, item);
				const b = battle(mon(name, ['splash'], { item }), mon('Mew'));
				turn(b, 'move 1 mega');
				is(b.me.species.name, into, into);
			}
			ok(refused(mon('Charizard', ['flamethrower'], { item: 'Firium Z' })), 'no Z-Moves');
		},
	},
	vega: {
		'physical or special by the move, not by its type': () => {
			// Machamp's Attack is twice its Special Attack.
			const at = move => use(mon('Machu', [move], NONE), mon('Chansey', ['splash'], NONE)).damage;
			is(['crunch', 'outrage', 'waterfall', 'shadowclaw', 'sludgebomb', 'hypervoice', 'darkpulse'].map(move => dex.moves.get(move).category), ['Physical', 'Physical', 'Physical', 'Physical', 'Special', 'Special', 'Special'], 'as the game has them');
			ok(at('waterfall') > 3 * at('surf') * 80 / 95, "against Chansey's Defense and not its Special Defense");
			is(Dex.forGen(3).moves.get('crunch').category, 'Special', 'the generation is as it was');
			const power = use(mon('Mew', ['hiddenpowerghost'], { ...NONE, ivs: { hp: 31, atk: 31, def: 30, spa: 31, spd: 30, spe: 31 } }), mon('Mew', ['mirrorcoat'], NONE));
			is([dex.moves.get('hiddenpowerghost').category, power.b.me.hp < power.b.me.maxhp], ['Special', true], 'Hidden Power is special, to Mirror Coat too');
		},
		'its own Pokemon and those of later generations': () => {
			is(['garchomp', 'darkrai', 'heatran', 'gardevoir', 'wobbuffet', 'rayquaza', 'togekiss', 'dialgaorigin'].map(m => dex.species.get(m).tier), ['Uber', 'Uber', 'OU', 'UUBL', 'Illegal', 'Illegal', 'OU', 'Illegal'], 'who is there');
			is(dex.species.get('Togekiss').types, ['Normal', 'Flying'], 'there is no Fairy');
			is(!!refused(mon('Syleafid', ['fly'], { item: 'Choice Band' })), false, 'one of its own');
			ok(refused(mon('Syleafid', ['fly'], { item: 'Choice Scarf' })), 'without the items of later ones');
			ok(refused(mon('Togekiss', ['dizzywhirl'])) && refused(mon('Skarmory', ['stealthrock'])), 'and no Dizzy Whirl or Stealth Rock');
		},
		'Magma Rush': () => {
			const { b, damage } = use(mon('Heatran', ['magmarush'], NONE), mon('Blissey', ['splash'], NONE), { lucky: true });
			ok(damage > 0 && !refused(mon('Heatran', ['magmarush'])) && refused(mon('Entei', ['magmarush'])), "Heatran's alone");
			is(b.me.boosts.spe, 2, 'raises Speed');
		},
		'Typhoon and Nova Inferno': () => {
			const { b } = use(mon('Mew', ['typhoon'], NONE), mon('Blissey', ['splash'], NONE), { lucky: true });
			is([b.me.boosts.def, b.me.boosts.spa, b.me.boosts.spd, b.me.boosts.spe, b.me.boosts.accuracy, b.foe.boosts.accuracy], [2, -2, 1, -1, -2, 0], 'all five of its effects');
			ok(use(mon('Mew', ['novainferno'], NONE), mon('Blissey', ['protect'], NONE)).damage > 0, 'through Protect');
			is(use(mon('Mew', ['iceboltwave'], NONE), mon('Blissey', ['protect'], NONE)).damage, 0, 'as nothing else goes');
		},
		'what else is not as the generation or the section has it': () => {
			const to = (move, lucky = true, theirs = 'Snorlax') => use(mon('Mew', [move], NONE), mon(theirs, ['splash'], NONE), { lucky }).b;
			is([to('crunch').foe.boosts.def, to('crunch').foe.boosts.spd, to('acid').foe.boosts.spd, to('iciclepunch').foe.boosts.evasion], [-1, 0, -1, -1], 'Crunch, Acid and Icicle Punch');
			for (const move of ['doubleedge', 'woodhammer', 'bravebird', 'volttackle']) { const { b, damage } = use(mon('Mew', [move], NONE), mon('Snorlax', ['splash'], NONE)); near((b.me.maxhp - b.me.hp) / damage, 0.25, `${move}'s recoil`, 0.05); }
			const drained = use(mon('Mew', ['lifedrain'], NONE), mon('Mew', ['splash'], NONE), { before: b => { b.me.hp = 50; b.foe.hp = 5; } }).b;
			is([drained.me.hp, drained.foe.hp], [50, 1], 'Life Drain leaves 1 HP and heals nothing');
			const hit = lucky => use(mon('Mew', ['sharpshoot'], NONE), mon('Snorlax', ['splash'], NONE), { lucky }).damage;
			near(hit(true) / hit(false), 3, "Sharpshoot's critical hits", 0.06);
			is(['sunnyday', 'raindance', 'sandstorm', 'hail'].map(weather => use(mon('Mew', ['raid'], NONE), mon('Snorlax', ['splash'], NONE), { lucky: true, weather }).log.match(/-status\|p2a: \w+\|(\w+)/)[1]), ['brn', 'par', 'psn', 'frz'], 'Raid by the weather');
		},
		'Future Sight and Doom Desire': () => {
			const later = move => {
				const b = battle(mon('Mew', [move, 'splash'], NONE), mon('Snorlax', ['splash'], NONE));
				turn(b);
				is(b.foe.hp, b.foe.maxhp, 'not yet');
				turn(b, 'move 2'); turn(b, 'move 2');
				return b.foe.maxhp - b.foe.hp;
			};
			const [sight, doom] = [later('futuresight'), later('doomdesire')];
			near(doom / sight, 1.4, '140 and 100 power, both special and without a type');
		},
		'Terubim': () => { const b = battle(mon('Terubim', ['raindance']), mon('Mew')); turn(b); is([b.me.species.name, b.me.getTypes()], ['Terubim-Rainy', ['Water']], 'changes with the weather'); },
	},
	worldscollide: {
		'ten games and the National Dex': () => {
			const in_ = ['syleafid', 'angemon', 'orchynx', 'venusaurdelta', 'garchomp', 'mewtwoxeno', 'parasaevian', 'torterradawn', 'charizardmegaz'].map(m => dex.species.get(m)).map(s => s.exists && s.tier !== 'Illegal');
			is(in_.slice(3), [true, true, false, false, false, false], 'who is in it and who is not');
			for (const set of [mon('Torterra-Dawn'), mon('Parasect-Aevian')]) ok(refused(set), `${set.species} is not`);
			const games = new Set(words(fangame.data(id).customs).map(m => dex.species.get(m).game));
			is([...games].sort(), [...fangame.GAMES[id].from].sort(), 'the ten games');
		},
		'its bans': () => {
			for (const [m, move] of [['Breloom', 'spore'], ['Zygarde-10%', 'thousandarrows'], ['Smeargle', 'sketch']]) ok(refused(mon(m, [move])), move);
			ok(refused(mon('Garchomp', ['earthquake'], { item: 'Quick Claw' })), 'Quick Claw');
			ok(!refused(mon('Garchomp', ['earthquake'], { ability: 'Rough Skin' })), 'and nothing against a Garchomp');
		},
		"official Megas as Insurgence and Untamed have them": () => {
			is([dex.species.get('Meganium-Mega').abilities[0], dex.species.get('Golurk-Mega').types, Dex.species.get('Meganium-Mega').abilities[0] === 'Magic Bounce'], ['Magic Bounce', ['Ground', 'Flying'], false], 'here, and nowhere else');
		},
	},
	blazingemerald: {
		'its own abilities for a kind of move': () => {
			const at = (ability, move, foe = 'Snorlax') => use(mon('Mew', [move], { ability }), mon(foe, ['splash'], NONE)).damage;
			for (const [ability, move, other] of [['Insatiable', 'gigadrain', 'energyball'], ['Laser Focus', 'icebeam', 'thunderbolt'], ['Specialist', 'surf', 'scald']]) {
				near(at(ability, move) / at('No Ability', move), 1.5, `${ability}: ${move}`);
				near(at(ability, other) / at('No Ability', other), 1, `${ability}: not ${other}`);
			}
			const solar = ability => { const b = battle(mon('Mew', ['solarbeam'], { ability }), mon('Snorlax', ['splash'], NONE)); turn(b); turn(b); return b.dealt[0].damage; };
			near(solar('Composed') / solar('No Ability'), 1.5, 'Composed: solarbeam');
			for (const [ability, type] of [['Pixilate', 'Fairy'], ['Refrigerate', 'Ice'], ['Aerilate', 'Flying'], ['Galvanize', 'Electric']]) {
				near(at(ability, 'swift') / at('No Ability', 'swift'), 1.2, ability);
				is(use(mon('Mew', ['swift'], { ability }), mon('Snorlax', ['splash'], NONE)).hits[0].type, type, `${ability}: its type`);
			}
		},
		'Lithe': () => {
			const at = (ability, status) => { const b = battle(mon('Mew', ['splash'], { ability }), mon('Mew')); if (status) b.me.setStatus(status, b.foe); return b.me.getActionSpeed(); };
			is([at('Lithe') === at('No Ability'), at('Lithe', 'psn') === 2 * at('No Ability'), at('Lithe', 'par') === 2 * at('No Ability')], [true, true, true], 'double, paralysed or not');
		},
		'Tenacious, Lucky Star and Foul Shroud': () => {
			const at = ability => use(mon('Mew', ['strength'], NONE), mon('Snorlax', ['splash'], { ability })).damage;
			near(at('Tenacious') / at('No Ability'), 0.5, 'double Defense');
			const b = battle(mon('Mew', ['splash'], { ability: 'Lucky Star' }), mon('Mew', ['splash'], { ability: 'Foul Shroud' }));
			const sure = () => b.runEvent('ModifyAccuracy', b.foe, b.me, dex.getActiveMove('firepunch'), 70);
			is(sure(), 91, '1.3 times the accuracy');
			b.field.setWeather('eclipse', b.me);
			near(sure() / 91, 0.8, 'and 0.8 against the Shroud in an Eclipse', 0.02);
		},
		'Prowler': () => {
			const at = ability => { const b = battle(mon('Mew', ['mirrormove'], { ability }), mon('Snorlax', ['strength'], NONE)); turn(b); const n = b.dealt.length; turn(b); return b.dealt.slice(n).concat(b.dealt).find(hit => hit.by === 'p1').damage; };
			near(at('Prowler') / at('No Ability'), 2, 'a copied move twice as strong');
		},
		'Sturdy, Rough Skin and Truant': () => {
			const weak = mon('Shuckle', ['splash'], { ability: 'Sturdy', level: 1 });
			is(use(mon('Mew', ['strength'], NONE), weak).b.foe.hp, 0, 'Sturdy survives nothing');
			is(use(mon('Mew', ['strength'], NONE), { ...weak, ability: 'Resolute' }).b.foe.hp, 1, 'Resolute does');
			const { b } = use(mon('Mew', ['tackle'], NONE), mon('Snorlax', ['splash'], { ability: 'Rough Skin' }));
			near((b.me.maxhp - b.me.hp) / b.me.maxhp, 1 / 16, 'a sixteenth');
			const c = battle(mon('Slaking', ['splash']), mon('Mew'));
			c.me.hp = 50;
			turn(c);
			const before = c.me.hp;
			turn(c);
			is([before, c.me.hp], [50, 50 + Math.floor(c.me.maxhp / 8)], 'an eighth for loafing');
		},
		'Forecast': () => {
			const seen = new Set();
			for (let seed = 1; seed <= 30; seed++) {
				const b = battle(mon('Castform'), mon('Mew'), { seed: [seed, 2, 3, 4] });
				seen.add(`${b.field.weather} ${b.me.species.name}`);
			}
			is([...seen].sort(), ['hail Castform-Snowy', 'raindance Castform-Rainy', 'sunnyday Castform-Sunny'], 'a weather of its own');
		},
		'its own moves': () => {
			const beguile = before => use(mon('Mew', ['beguile'], NONE), mon('Snorlax', ['splash'], NONE), { before }).b.foe.hp;
			ok(beguile() > 0, 'Beguile hits');
			is(beguile(b => { b.foe.volatiles.attract = { id: 'attract', source: b.me, target: b.foe }; }), 0, 'and faints an infatuated target');
			ok(use(mon('Mew', ['starstormbe'], NONE), mon('Snorlax', ['protect'], NONE)).damage > 0, 'Starstorm through Protect');
			const b = battle(mon('Mew', ['audacity'], NONE), mon('Snorlax', ['splash'], NONE));
			turn(b);
			is([b.me.boosts.atk, b.me.boosts.spe, b.me.boosts.evasion], [2, 2, 6], 'Audacity');
			for (let i = 0; i < 3; i++) if (b.me.hp) turn(b);
			is(b.me.hp, 0, 'and its price');
			const { b: c } = use(mon('Mew', ['twirlenade'], NONE), mon('Snorlax', ['splash'], NONE));
			ok(c.me.boosts.spe === 2 && c.me.boosts.evasion === 1 && c.me.volatiles.confusion, 'Twirlenade');
			const d = battle(mon('Unown', ['replicate']), mon('Jolteon', ['growl'], NONE));
			turn(d);
			is(d.me.moves, ['growl'], 'Replicate');
			is([dex.moves.get('taiga').critRatio, dex.moves.get('pummel').secondary.self.boosts.atk], [2, 1], 'Taiga and Pummel');
		},
		'its changes in official moves': () => {
			const after = (move, before, foe = 'Snorlax') => use(mon('Mew', [move], NONE), mon(foe, ['splash'], NONE), { before }).b;
			is(after('flash').foe.boosts.accuracy, -1, 'Flash lowers accuracy');
			ok(after('flash').foe.hp < after('flash').foe.maxhp, 'and hurts');
			is(after('rocksmash').foe.boosts.def, -1, 'Rock Smash');
			ok(!after('gust', b => b.p1.addSideCondition('spikes', b.foe)).p1.sideConditions.spikes, 'Gust blows Spikes away');
			const wave = after('psywave', b => { b.me.boosts.atk = 2; b.foe.boosts.spd = 3; });
			is([wave.me.boosts.atk, wave.foe.boosts.spd], [0, 0], 'Psywave resets');
			is(use(mon('Mew', ['bonerush'], NONE), mon('Snorlax', ['splash'], NONE)).hits.length, 1, 'Bone Rush hits once');
			is([dex.moves.get('heatwave').secondary.chance, dex.moves.get('triattack').secondaries.length, dex.moves.get('twister').priority], [50, 3, 1], 'Heat Wave, Tri Attack, Twister');
			is([dex.moves.get('boltblitz').category, dex.moves.get('ragingwaves').category, dex.moves.get('crystalize').type, dex.moves.get('wickedlash').basePower], ['Special', 'Special', 'Rock', 110], 'and those Dawn has otherwise');
			const b = battle([mon('Mew', ['beatup'], NONE), mon('Mew'), mon('Mew')], mon('Snorlax', ['splash'], NONE));
			turn(b);
			is(b.dealt.filter(hit => hit.by === 'p1').length, 3, 'Beat Up, one each');
			const vow = battle([mon('Mew', ['knightsvow'], NONE), mon('Mew')], mon('Snorlax', ['splash'], NONE));
			vow.p1.pokemon[1].status = 'brn';
			turn(vow);
			is([vow.p1.pokemon[1].status, vow.me.boosts.def], ['', 1], "Knight's Vow for the whole party");
		},
		'no evasion, no Shadow Tag, no Megas': () => {
			ok(refused(mon('Spinda', ['twirlenade'])) && refused(mon('Hitmontop', ['audacity'])), 'the moves');
			ok(refused(mon('Xatu', ['psychic'], { ability: 'Shadow Tag' })), 'the ability');
			ok(refused(mon('Charizard', ['flamethrower'], { item: 'Charizardite X' })) && refused(mon('Pidgeot', ['fly'])), 'nobody who is not there');
			is([dex.species.get('Clefable').baseStats.spa, dex.species.get('Goomy').tier], [100, 'Uber'], 'its stats, and its Goomy');
		},
	},
};

/** What the generation itself asks for, and a later one would not. */
function mechanics() {
	const { gen } = dex;
	const effective = (type, on) => (dex.getImmunity(type, on) ? dex.getEffectiveness(type, on) : null);
	is([effective('Dark', ['Steel']), effective('Ghost', ['Steel'])], gen >= 6 || id === 'xenoverse' ? [0, 0] : [-1, -1], 'Steel against Dark and Ghost');
	if (gen >= 6) is([effective('Dragon', ['Fairy']), effective('Fairy', ['Dragon'])], [null, 1], 'Fairy');
	// A critical hit is 1.5 times the damage since the sixth, and paralysis halves Speed since the seventh.
	const crit = lucky => use(mon('Mew', ['swift'], NONE), mon('Mew', ['splash'], NONE), { lucky }).damage;
	near(crit(true) / crit(false), fangame.GAMES[id].crit || (gen >= 6 ? 1.5 : 2), 'a critical hit');
	const b = battle(mon('Mew', ['splash'], NONE), mon('Mew', ['splash'], NONE));
	const before = b.me.getStat('spe');
	b.me.setStatus('par');
	near(b.me.getActionSpeed() / before, gen >= 7 ? 0.5 : 0.25, 'paralysis');
	// Burn takes a sixteenth since the seventh, an eighth before.
	const c = battle(mon('Mew', ['splash'], NONE), mon('Mew', ['splash'], NONE));
	c.foe.setStatus('brn', c.me);
	turn(c);
	near((c.foe.maxhp - c.foe.hp) / c.foe.maxhp, gen >= 7 ? 1 / 16 : 1 / 8, 'a burn', 0.05);
	for (const table of ['abilities', 'moves']) is(dex[table].all().filter(row => row.exists && !row.isNonstandard && !row.name).map(row => row.id), [], `${table} without code`);
	const { p1 } = b;
	is([!!p1.active[0].canTerastallize, !!p1.canDynamaxNow()], [['espionage', 'rejuvenationreborn'].includes(id), false], 'no Terastallizing (but in two) or Dynamaxing');
}

/** A sure drop of accuracy is not for who traps (the third generation's Accuracy Trap Clause). */
const blinds = move => !!(move.boosts && move.boosts.accuracy < 0) || (move.secondaries || []).some(({ chance, boosts }) => chance === 100 && boosts && boosts.accuracy < 0);
/** Who is in and who is not. */
function legality(data, rest) {
	const v = new TeamValidator(format);
	const { ruleTable } = v;
	const customs = new Set(words(data.customs));
	const members = [...customs, ...words(data.dex)].map(m => dex.species.get(m));
	const wrong = [];
	let legal = 0, banned = 0;
	for (const s of members) {
		if (!s.exists || s.isNonstandard) { wrong.push(`${s.name} is not there`); continue; }
		if (s.battleOnly || s.isMega || s.isPrimal || s.requiredItem || s.requiredMove) continue;
		const move = [...dex.species.getMovePool(s.id, fangame.natdex(id))].find(m => !dex.moves.get(m).isNonstandard && !ruleTable.isBanned(`move:${m}`) && !blinds(dex.moves.get(m)));
		if (!move) { wrong.push(`${s.name} has no moves`); continue; }
		const ability = Object.values(s.abilities).find(a => !dex.abilities.get(a).isNonstandard && !ruleTable.isBanned(`ability:${toID(a)}`));
		const out = ruleTable.isBannedSpecies(s);
		let problems = v.validateSet(mon(s.name, [move], { ability, ...LIVE }), {});
		// (Refused for that move, an old event's or the National Dex's Light of Ruin: any other it learns.)
		if (problems && !out) for (const other of dex.species.getMovePool(s.id, fangame.natdex(id))) if (!(problems = v.validateSet(mon(s.name, [other], { ability, ...LIVE }), {}))) break;
		if (out ? !problems : problems) wrong.push(`${s.name} (${s.tier}): ${problems || 'allowed'}`);
		if (out) banned++; else legal++;
	}
	is(wrong.slice(0, 8), [], `${wrong.length} are wrong`);
	const stoneless = members.filter(s => s.isMega && s.requiredItem && !ruleTable.isBannedSpecies(s))
		.filter(s => /does not exist/.test(v.validateSet(mon(s.changesFrom || s.baseSpecies, ['splash'], { ...LIVE, item: s.requiredItem }), {}) || '')).map(s => s.name);
	is(stoneless, [], 'each Mega has its stone');
	const there = new Set(members.map(s => s.id));
	const outside = Dex.mod('gen9partner').species.all().filter(s => (s.exists && (s.game || s.num > 0)) && !s.isCosmeticForme && !there.has(s.id) && !there.has(toID(s.baseSpecies)) && !s.battleOnly);
	const step = Math.max(1, Math.floor(outside.length / 150));
	const let_in = outside.filter((_, i) => i % step === 0).filter(s => !v.validateSet(mon(s.name, ['protect']), {})).map(s => s.name);
	is(let_in, [], 'who is not in the game is refused');
	rest.push(`${legal} legal, ${banned} banned, ${outside.length} others not in it`);
	return customs;
}

/** The official Pokemon, moves, abilities and items it changes: here, and only here. */
function changes(data, customs, rest) {
	const plain = Dex.forGen(dex.gen);
	const officials = Object.entries(data.species || {}).filter(([m]) => !customs.has(m));
	const FIELDS = ['types', 'baseStats', 'abilities', 'weightkg'];
	const changed = officials.filter(([m, row]) => FIELDS.some(f => row[f] && JSON.stringify(row[f]) !== JSON.stringify(plain.species.get(m)[f])));
	for (const [m, row] of officials) for (const f of FIELDS) if (row[f]) is({ ...dex.species.get(m)[f] }, { ...row[f] }, `${m}'s ${f}`);
	// A sample in a battle: its stats, types and ability there are the game's.
	const every = Math.max(1, Math.floor(changed.length / SAMPLE));
	const fought = changed.filter(([m], i) => i % every === 0 && !dex.species.get(m).battleOnly && !dex.species.get(m).requiredItem);
	for (const [m, row] of fought) {
		const s = dex.species.get(m);
		const ability = Object.values(row.abilities || s.abilities).filter(name => name !== 'Imposter').pop();
		const b = battle(mon(s.name, ['splash'], { ability }), mon('Magikarp', ['splash'], NONE));
		is(b.me.species.name, s.name, 'itself');
		if (row.types && !/Forecast|Multitype|RKS|Protean|Mimicry/.test(ability)) is(b.me.getTypes(), [...row.types], `${m}'s types in battle`);
		if (row.baseStats) is(['atk', 'def', 'spa', 'spd', 'spe'].map(k => b.me.baseStoredStats[k]), ['atk', 'def', 'spa', 'spd', 'spe'].map(k => Math.floor((2 * row.baseStats[k] + 31) * b.me.level / 100) + 5), `${m}'s stats in battle`);
		is(toID(b.me.baseAbility), toID(ability), `${m}'s ability in battle`);
	}
	// Its new moves are learned, and those the game took are not.
	let learned = 0;
	for (const [m, [came, went]] of Object.entries(data.learnsets || {})) {
		if (customs.has(m) || learned > 400) continue;
		const { learnset } = dex.species.getLearnsetData(m);
		ok(words(came).every(move => learnset[move]) && words(went).every(move => !learnset[move]), `${m}'s moves`);
		learned++;
	}
	for (const [move, row] of Object.entries(data.moves || {})) for (const f of ['basePower', 'accuracy', 'pp', 'type', 'category']) if (f in row) is(dex.moves.get(move)[f], row[f], `${move}'s ${f}`);
	rest.push(`${changed.length} official Pokemon changed (${fought.length} of them fought), ${Object.keys(data.learnsets || {}).filter(m => !customs.has(m)).length} movepools`);
}

/** The client's file says the same (scripts/build-fangame.js). */
function client(data, customs) {
	const file = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'client', 'partner', `fangame-${id}.json`), 'utf8'));
	const head = {};
	new Function('window', fs.readFileSync(path.join(__dirname, '..', 'client', 'js', 'velvet-partner-data.js'), 'utf8'))(head);
	is([head.VelvetPartner.fan[toID(format.name)].mod, file.tiers], [fangame.modOf(id), Object.entries(data.tiers)], 'the client has its format and tiers');
	for (const [m, row] of Object.entries(data.species || {})) for (const f of ['types', 'baseStats', 'abilities']) if (row[f] && file.species[m] && file.species[m][f]) is(file.species[m][f], row[f], `the client's ${m}`);
	const known = new Set([...Object.keys(file.species), ...Object.keys(file.own.species)]);
	is([...customs].filter(m => !known.has(m)), [], 'every custom Pokemon has its row');
	const ids = file.moveIds.split(' ');
	const pool = text => (text.match(/../g) || []).map(two => ids[parseInt(two, 36)]);
	for (const m of Object.keys(file.learnsets).filter((_, i) => i % 40 === 0)) {
		const { ruleTable } = new TeamValidator(format);
		is(pool(file.learnsets[m]), [...dex.species.getMovePool(m, fangame.natdex(id))].filter(move => (!dex.moves.get(move).isNonstandard || fangame.natdex(id)) && !ruleTable.isBanned(`move:${move}`)).sort(), `the client's movepool of ${m}`);
	}
}

/** The bot: teams, a dex to think with, and a game against itself. */
async function bot(customs, rest) {
	const builder = new TeamBuilder();
	const v = new TeamValidator(format);
	const seen = new Set();
	const megas = new Set();
	const teams = [];
	for (let seed = 1; seed <= 8; seed++) {
		// (Where teams are drawn the server does it, and whom it draws is under CASES.)
		const packed = format.team ? Teams.pack(Teams.getGenerator(format, [seed, 2, 3, 4]).getTeam()) : builder.build(format.id, seed * 7919);
		if (!format.team) is(v.validateTeam(Teams.unpack(packed)), null, `team ${seed} is legal`);
		for (const set of Teams.unpack(packed)) {
			seen.add(toID(set.species));
			const { megaStone } = dex.items.get(set.item);
			if (megaStone && customs.has(toID(Object.values(megaStone)[0]))) megas.add(toID(set.species));
		}
		teams.push(packed);
	}
	const own = [...seen].filter(s => megas.has(s) || customs.has(s) || customs.has(toID(dex.species.get(s).baseSpecies))).length;
	ok(format.team ? own === seen.size : own >= 4 && seen.size - own >= 4, `both kinds are in its teams (${own} of ${seen.size} custom)`);

	aiDex.use(format.id);
	const gen = calcDex.GENS.get(dex.gen);
	is([aiDex().currentMod, calcDex.Dex.forGen(9).currentMod, gen.num], [dex.currentMod, dex.currentMod, dex.gen], 'the AI thinks with its dex');
	for (const s of seen) is([...gen.species.get(s).types, ...Object.values(gen.species.get(s).baseStats)], [...dex.species.get(s).types, ...Object.values(dex.species.get(s).baseStats)], `${s} to the calculator`);
	aiDex.use('');
	ok(aiDex().currentMod !== dex.currentMod, 'and with the usual one again');

	const streams = getPlayerStreams(new BattleStream());
	const errors = [];
	let turns = 0, over = '';
	const play = async who => {
		const state = new BattleState(`battle-${format.id}-1`);
		state.myPlayer = who;
		const ai = new BattleAI({ difficulty: 'hard' });
		ai.setFormat(format.id);
		for await (const chunk of streams[who]) for (const line of chunk.split('\n')) {
			const parts = line.slice(1).split('|');
			if (parts[0] === 'error') errors.push(line);
			if (parts[0] === 'turn') turns = +parts[1];
			if (parts[0] === 'win' || parts[0] === 'tie') over = line;
			if (parts[0] !== 'request') { if (line.startsWith('|')) state.line(parts); continue; }
			const request = JSON.parse(parts.slice(1).join('|') || 'null');
			const choice = request && ai.decide(request, state);
			if (choice) void streams[who].write(choice);
		}
	};
	void streams.omniscient.write(`>start ${JSON.stringify({ formatid: format.id, seed: [1, 2, 3, 4] })}\n>player p1 ${JSON.stringify({ name: 'One', team: teams[0] })}\n>player p2 ${JSON.stringify({ name: 'Two', team: teams[1] })}`);
	await Promise.all([play('p1'), play('p2')]);
	is(errors, [], 'no choice of its is refused');
	ok(over, 'the game ends');
	rest.push(`8 teams of the bot, ${own} of ${seen.size} Pokemon custom; its game took ${turns} turns`);
	return builder;
}

(async () => {
	const games = Object.keys(fangame.GAMES).filter(game => !only || game === only);
	ok(games.length > 0, `no game ${only}`);
	const names = Dex.formats.all().map(f => f.name);
	for (id of games) {
		kit.now = id;
		format = Dex.formats.get(fangame.nameOf(id));
		is([format.exists, format.section, format.mod, !!format.rated, format.ladder !== false, !!format.challengeShow, !!format.searchShow], [true, 'Fangames', fangame.modOf(id), true, true, true, true], 'its format, by challenge and on the ladder');
		is(names[names.indexOf(format.name) + 1], `[Gen 9] ${id === 'worldscollide' ? 'All Fangames' : partner.GAMES[id].name}`, "directly above its game's own format");
		ok(!/partner/i.test(format.name + format.desc) && fangame.isFormat(`${format.id}@@@!Species Clause`) && aiDex.isPartner(format.id) && !partner.isFormat(format.id), 'a name of its own, custom rules or not');
		const plainBefore = JSON.stringify(['garchomp', 'pelipper', 'luxray', 'butterfree'].map(s => Dex.forGen(fangame.GAMES[id].gen).species.get(s)));
		const older = () => Object.keys(Dex.dexes).filter(mod => /^gen[1-8](?!\d)/.test(mod) && Dex.dexes[mod].dataCache);
		const there = older();
		dex = Dex.forFormat(format);
		is([dex.currentMod, dex.gen], [fangame.modOf(id), fangame.GAMES[id].gen], 'its mod and generation');
		const data = fangame.data(id);
		const rest = [];
		const customs = legality(data, rest);
		mechanics();
		changes(data, customs, rest);
		for (const [what, check] of Object.entries(CASES[id] || {})) { kit.now = `${id}: ${what}`; check(); }
		kit.now = id;
		client(data, customs);
		const builder = await bot(customs, rest);
		is(JSON.stringify(['garchomp', 'pelipper', 'luxray', 'butterfree'].map(s => Dex.forGen(fangame.GAMES[id].gen).species.get(s))), plainBefore, 'the generation itself is as it was');
		ok(fangame.loaded().includes(id) && aiDex.knowsPartner(), 'in memory');
		aiDex.forgetPartner(builder);
		ok(!fangame.loaded().includes(id), 'and let go of');
		is(older().filter(mod => !there.includes(mod)), [], 'with the older generations it brought');
		console.log(`  ${format.name}: ${rest.join('; ')}`);
	}
	// An official forme the game's own list doesn't name: the tier of its generation, not its Pokemon's. And who is Lugia or Mewtwo is Uber too.
	for (const [game, tiers] of Object.entries({
		xenoverse: { 'Kyurem-White': 'Uber', 'Kyurem-Black': 'OU', 'Shaymin-Sky': 'Uber', 'Tornadus-Therian': 'Uber', 'Landorus-Therian': 'OU', 'Thundurus-Therian': 'OU', 'Rotom-Wash': 'OU' },
		blazingemerald: { 'Shaymin-Sky': 'Uber', 'Lugia-Shadow': 'banned', 'Mewtwo-Armor': 'banned' }, insurgence: { 'Shaymin-Sky': 'Uber' },
	})) {
		if (only && only !== game) continue;
		const its = Dex.formats.all().find(f => f.mod && f.mod.endsWith(game) && / OU$/.test(f.name));
		const there = Dex.forFormat(its);
		for (const [name, tier] of Object.entries(tiers)) {
			const species = there.species.get(name);
			if (tier !== 'banned') is(species.tier, tier, `${name} in ${its.name}`);
			const said = (TeamValidator.get(its.id).validateSet({ name: '', species: name, item: '', ability: species.abilities[0], moves: ['psychic'], level: 100, evs: { hp: 4 }, ivs: {} }, {}) || []).join(' ');
			is(/banned/.test(said), tier !== 'OU', `${name} in ${its.name}: ${said}`);
		}
	}
	console.log(`fangame: ${kit.n} checks passed`);
	process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
