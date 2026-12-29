'use strict';
/**
 * Pokémon Insurgence's Pokemon (data/velvet/partner-insurgence.js): every stone, every ability, every move,
 * the armors and the Crystal Pieces doing in a battle what their text says, and what New Moon does to
 * official moves. Their data and who may bring them are in partner.test.js.
 *
 *   node test/partner-insurgence.test.js
 */

const kit = require('./partner-kit');
const { TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use } = kit;
const GAME = 'gen9partnerinsurgence';
const { STONES, ABILITIES, MOVES } = require('pokemon-showdown/dist/data/velvet/partner-insurgence.js');
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');

/** One with this ability, whatever it is. */
const has = (ability, moves = ['splash'], extra = {}) => mon('Snorlax', '', moves, { ability, ...extra });
const without = (moves, extra) => has('No Ability', moves, extra);
const plain = (species, moves = ['splash'], extra = {}) => mon(species, '', moves, { ...PLAIN, ...extra });
const part = (pokemon, of) => Math.floor(pokemon.maxhp / of);
/** What an ability makes of a move's damage. */
const times = (ability, move, options = {}, foe = wall()) => use(has(ability), move, foe, options).damage / use(without(), move, foe, options).damage;
const lost = (b, pokemon, ...choices) => { const { hp } = pokemon; turn(b, ...choices); return hp - pokemon.hp; };
/** One of its Abilities that no clause bans. */
const able = species => Object.values(dex.species.get(species).abilities).find(name => !['Sand Veil', 'Snow Cloak'].includes(name));
const legal = (species, item, format, extra = {}) => {
	const move = [...dex.species.getMovePool(dex.toID(species), true)].find(m => !dex.moves.get(m).ohko && !['doubleteam', 'minimize', 'acupressure'].includes(m));
	return TeamValidator.get(format).validateTeam([{ ...mon(species, item, [move]), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, gender: dex.species.get(species).gender || '', ability: able(species), ...extra }]);
};

// ---- The stones.
kit.now = 'the stones';
is(Object.keys(STONES).length, 54, '54 of them');
for (const [id, { of, into = `${of}-Mega`, name }] of Object.entries(STONES)) {
	const mega = dex.species.get(into);
	const base = dex.species.get(of);
	ok(base.exists && mega.exists && mega.isMega && mega.game === 'insurgence', `${of} into ${into}`);
	const b = battle(mon(of, name), wall());
	const log = turn(b, 'move 1 mega');
	ok(b.me.species.name === into && b.me.ability === dex.toID(mega.abilities[0]) && log.includes('|-mega|p1a: '), `${name}: ${b.me.species.name} with ${b.me.ability}`);
	if (into !== 'Sudowoodo-Mega') is(b.me.getTypes(), mega.types, `${into}: its types`);
	is(b.me.baseStoredStats.spe, 2 * mega.baseStats.spe + 31 + 5, `${into}: its stats`);
	const kept = battle(mon(of, name), wall(['knockoff']));
	turn(kept);
	ok(kept.me.item === id || kept.me.fainted, `${name} cannot be knocked off`);
	for (const format of [GAME, kit.FORMAT]) {
		is(legal(of, name, format), null, `${of} with ${name} in ${format}`);
		is(legal(into, name, format, { ability: able(of) }), null, `or named ${into}`);
	}
	if (!base.game) ok(legal(of, '', GAME), `${of} without it is no Pokemon of Insurgence's`);
	ok(legal(into, '', kit.FORMAT), `${into} without it is nothing`);
	ok(legal(of, name, 'gen9nationaldex') && legal(of, name, 'gen9partnerrejuvenationreborn'), 'and nowhere else');
}
for (const [species, item] of [['Slowbro-Galar', 'Eevite'], ['Marowak-Alola', 'Marowite'], ['Typhlosion-Hisui', 'Typhlosionite'], ['Eevee', 'Eevite'], ['Venusaur', 'Delta Venusaurite'], ['Venusaur-Delta', 'Venusaurite']]) {
	const b = battle(mon(species, item), wall());
	ok(!b.p1.activeRequest.active[0].canMegaEvo, `${item} does nothing for ${species}`);
}
console.log(`  ${Object.keys(STONES).length} stones: each Mega Evolves its Pokemon, in this game's formats alone`);

// ---- The abilities.
const inAPinch = (ability, move) => () => {
	near(times(ability, move), 1, 'nothing at full HP');
	near(times(ability, move, { before: b => b.me.sethp(Math.floor(b.me.maxhp / 3)) }), 1.5, '1.5x at a third');
	near(times(ability, 'swift', { before: b => b.me.sethp(1) }), 1, 'for its type only');
};
const NIGHT = { weather: 'newmoon' };
const ABILITY_TESTS = {
	psychocall: inAPinch('Psycho Call', 'psychic'),
	spiritcall() {
		const foe = plain('Slowbro');
		const hit = (ability, options) => use(has(ability), 'shadowball', foe, options).damage;
		near(hit('Spirit Call') / hit('No Ability'), 1, 'nothing at full HP');
		const low = { before: b => b.me.sethp(Math.floor(b.me.maxhp / 3)) };
		near(hit('Spirit Call', low) / hit('No Ability', low), 1.5, '1.5x at a third');
	},
	shadowcall: inAPinch('Shadow Call', 'darkpulse'),
	shadowsynergy() {
		near(times('Shadow Synergy', 'darkpulse'), 1.5, 'special');
		near(times('Shadow Synergy', 'crunch'), 1.5, 'physical');
		near(times('Shadow Synergy', 'psychic'), 1, 'nothing else');
	},
	hubris() {
		const b = battle(has('Hubris', ['swift']), [wall(), wall()]);
		turn(b);
		is(b.me.boosts.spa, 0, 'nothing for a hit');
		b.foe.sethp(1);
		turn(b);
		is([b.me.boosts.spa, b.me.boosts.atk], [1, 0], 'Sp. Atk for a knockout');
	},
	noctem() {
		const b = battle(has('Noctem'), wall());
		is([b.field.weather, b.field.weatherState.duration], ['newmoon', 5], 'five turns');
		ok(b.log.some(l => l.startsWith('|-weather|NewMoon|[from] ability: Noctem|')), 'and says so');
		for (let i = 0; i < 4; i++) turn(b);
		is(b.field.weather, 'newmoon', 'still there after four');
		turn(b);
		is(b.field.weather, '', 'gone after five');
		is(battle(has('Noctem', ['splash'], { item: 'Dark Rock' }), wall()).field.weatherState.duration, 8, 'eight with a Dark Rock');
	},
	shadowdance() {
		const speed = options => battle(has('Shadow Dance'), wall(), options).me.getActionSpeed();
		is(speed(NIGHT), 2 * speed({}), 'twice as fast in New Moon');
		is(speed({ weather: 'sunnyday' }), speed({}), 'and only then');
	},
	absolution() {
		near(times('Absolution', 'swift', NIGHT), 1.5, 'Sp. Atk in New Moon');
		near(times('Absolution', 'swift'), 1, 'and only then');
		const b = battle(has('Absolution'), wall(), NIGHT);
		is(lost(b, b.me), part(b.me, 8), 'loses 1/8');
		const dry = battle(has('Absolution', ['splash'], { item: 'Utility Umbrella' }), wall(), NIGHT);
		is(lost(dry, dry.me), 0, 'not under an umbrella');
	},
	heliophobia() {
		for (const [weather, by] of [['newmoon', -1], ['sunnyday', 1], ['raindance', 0]]) {
			const b = battle(has('Heliophobia'), wall(), { weather });
			b.me.sethp(200);
			is(lost(b, b.me), by * part(b.me, 8), weather);
		}
	},
	supercell() {
		near(times('Supercell', 'swift', NIGHT), 1.5, 'in New Moon');
		near(times('Supercell', 'swift', { weather: 'raindance' }), 1.5, 'in rain');
		near(times('Supercell', 'swift'), 1, 'and only then');
	},
	regurgitation() {
		const after = (species, move, foe) => {
			const b = battle(mon(species, '', [move], { ability: 'Regurgitation' }), foe);
			const { hp } = b.foe;
			turn(b);
			return [hp - b.foe.hp - kit.total(b.dealt.filter(hit => hit.by === 'p1')), b.foe.maxhp];
		};
		const is6 = (got, by, what) => is(got[0], Math.floor(got[1] / 6 * by), what);
		is6(after('Muk-Delta', 'tackle', wall()), 1, '1/6 more');
		is6(after('Muk-Delta', 'growl', wall()), 1, 'after a status move too');
		is6(after('Muk-Delta', 'growl', plain('Flareon')), 2, 'water on Fire');
		is6(after('Muk-Delta', 'growl', plain('Leafeon')), 0.5, 'water on Grass');
		is6(after('Muk-Delta-Water', 'growl', plain('Flareon')), 2, 'the same as its Water form');
		is6(after('Muk-Delta-Grass', 'growl', plain('Vaporeon')), 2, 'grass on Water');
		is6(after('Muk-Delta-Fire', 'growl', plain('Leafeon')), 2, 'fire on Grass');
		is6(after('Muk-Delta-Dark', 'growl', plain('Espeon')), 2, 'dark on Psychic');
		is6(after('Muk-Delta-Normal', 'growl', plain('Dusclops')), 0, 'normal on Ghost');
		is6(after('Muk-Delta-Psychic', 'growl', plain('Machamp')), 2, 'psychic on Fighting');
		is6(after('Muk-Delta', 'splash', wall()), 0, 'nothing without a target');
	},
	amplifier() {
		near(times('Amplifier', 'hypervoice'), 1.3, 'sound');
		near(times('Amplifier', 'swift'), 1, 'nothing else');
	},
	amplifieri() {
		near(times('Amplifier-I', 'hypervoice'), 1.25, 'sound');
		near(times('Amplifier-I', 'swift'), 1, 'nothing else');
	},
	unleafed() {
		const all = by => ({ atk: by, def: by, spa: by, spd: by, spe: by, accuracy: 0, evasion: 0 });
		const b = battle([wall(), has('Unleafed'), wall()], wall());
		turn(b, 'switch 2');
		is({ ...b.p1.active[0].boosts }, all(0), 'over at the end of the turn, with nobody fainted');
		ok(b.log.some(l => l.startsWith('|-boost|p1a: Snorlax|spe|1')), 'but it was there');
		const c = battle([wall(['memento']), has('Unleafed'), wall()], wall());
		turn(c);
		c.choose('p1', 'switch 2');
		is({ ...c.p1.active[0].boosts }, all(1), 'all five by one stage');
		turn(c);
		is({ ...c.p1.active[0].boosts }, all(1), 'with one fainted it lasts two turns');
		turn(c);
		is({ ...c.p1.active[0].boosts }, all(0), 'and no longer');
	},
	chlorofury() {
		const b = battle(has('Chlorofury'), wall());
		is([b.me.boosts.spe, b.me.boosts.spa], [1, 0], 'Speed');
		turn(b);
		is(b.me.boosts.spe, 1, 'for two turns');
		turn(b);
		is(b.me.boosts.spe, 0, 'and no longer');
		const c = battle([wall(['memento']), has('Chlorofury')], wall());
		turn(c);
		c.choose('p1', 'switch 2');
		is([c.p1.active[0].boosts.spe, c.p1.active[0].boosts.spa], [1, 1], 'and Sp. Atk for the one that fainted');
	},
	winterjoy() {
		const { getMonth } = Date.prototype;
		try {
			for (let month = 0; month < 12; month++) {
				Date.prototype.getMonth = () => month;
				const by = [1.4, 1.4, 1, 1, 0.7, 0.7, 0.7, 0.7, 1, 1, 1.4, 1.4][month];
				near(times('Winter Joy', 'swift'), by, `special, month ${month + 1}`);
				near(times('Winter Joy', 'bodyslam'), by, `physical, month ${month + 1}`);
			}
		} finally {
			Date.prototype.getMonth = getMonth;
		}
	},
	spectraljaws() {
		const b = battle(has('Spectral Jaws', ['crunch']), wall());
		const special = (b.me.getStat('spa') / b.foe.getStat('spd')) / (b.me.getStat('atk') / b.foe.getStat('def'));
		near(times('Spectral Jaws', 'crunch'), 1.3 * special, 'a bite is special and 1.3x', 0.06);
		near(times('Spectral Jaws', 'bodyslam'), 1, 'nothing else');
	},
	vaporization() {
		const b = battle(has('Vaporization', ['surf']), plain('Vaporeon', ['surf', 'raindance', 'soak']));
		const { hp } = b.foe;
		const log = turn(b);
		is([b.dealt.length, hp - b.foe.hp], [0, part(b.foe, 8)], 'no Water attack from either side, and Water types suffer');
		is((log.match(/\|cant\|p1a: Snorlax\|ability: Vaporization/g) || []).length, 2, 'both are told why');
		turn(b, 'move 1', 'move 2');
		is(b.field.weather, 'raindance', 'rain can be called');
		turn(b, 'move 1', 'move 3');
		is(b.me.getTypes(), ['Normal'], 'Soak cannot reach it');
		const c = battle([has('Vaporization'), wall()], plain('Vaporeon', ['surf']));
		turn(c, 'switch 2');
		is(c.dealt.length, 1, 'over when it leaves');
	},
	irrelephant() {
		const hits = (move, foe) => use(has('Irrelephant'), move, foe).damage > 0;
		ok(hits('bodyslam', plain('Gengar')), 'Normal on Ghost');
		ok(hits('earthquake', plain('Skarmory')), 'Ground on Flying');
		ok(hits('psychic', plain('Umbreon')), 'Psychic on Dark');
		ok(!hits('earthquake', mon('Rotom', '', ['splash'], { ability: 'Levitate' })), 'not past Levitate');
		ok(!hits('earthquake', wall(['splash'], { item: 'Air Balloon' })), 'nor an Air Balloon');
		ok(!use(without(), 'bodyslam', plain('Gengar')).damage, 'and only with it');
	},
	pendulum() {
		const b = battle(has('Pendulum', ['swift', 'hypervoice']), wall());
		const hit = move => { b.foe.sethp(b.foe.maxhp); turn(b, `move ${move}`); return b.dealt[0].damage; };
		const first = hit(1);
		for (const by of [1.2, 1.4, 1.6, 1.8, 2, 2]) near(hit(1) / first, by, `${by}x`);
		hit(2);
		near(hit(1) / first, 1, 'from the start after another move');
	},
	athenian() {
		near(times('Athenian', 'swift'), 2, 'special');
		near(times('Athenian', 'bodyslam'), 1, 'not physical');
	},
	venomous() {
		is(use(has('Venomous'), 'poisonpowder').b.foe.status, 'tox', 'by a status move');
		is(use(has('Venomous'), 'sludgebomb', wall(), { lucky: true }).b.foe.status, 'tox', 'by an attack');
		is(use(without(), 'poisonpowder').b.foe.status, 'psn', 'and only with it');
		is(use(has('Venomous'), 'thunderwave').b.foe.status, 'par', 'nothing else changes');
		const b = battle(has('Venomous', ['toxicspikes', 'splash']), [wall(), wall()]);
		turn(b);
		turn(b, 'move 2', 'switch 2');
		is(b.p2.active[0].status, 'psn', 'one layer of Toxic Spikes stays one');
	},
	prismguard() {
		for (const [move, by] of [['swift', 8], ['tackle', 0]]) {
			const b = battle(has('Prism Guard'), wall([move]));
			is(lost(b, b.foe), by && part(b.foe, by), move);
		}
	},
	foundry() {
		const hit = ability => use(has(ability), 'powergem', wall());
		is(hit('Foundry').hits[0].type, 'Fire', 'Rock becomes Fire');
		near(hit('Foundry').damage / hit('No Ability').damage, 1.3, 'at 1.3x');
		const b = battle(has('Foundry', ['stealthrock', 'splash']), [wall(), plain('Leafeon'), plain('Vaporeon')]);
		turn(b);
		is(Object.keys(b.p2.sideConditions), ['stealthcoal'], 'Stealth Coal');
		turn(b, 'move 2', 'switch 2');
		is(b.p2.active[0].maxhp - b.p2.active[0].hp, part(b.p2.active[0], 4), '1/4 to a Grass type');
		turn(b, 'move 2', 'switch 3');
		is(b.p2.active[0].maxhp - b.p2.active[0].hp, part(b.p2.active[0], 16), '1/16 to a Water type');
		const both = battle([has('Foundry', ['stealthrock']), without(['stealthrock'])], [wall(), wall()]);
		turn(both);
		turn(both, 'switch 2');
		turn(both);
		is(Object.keys(both.p2.sideConditions), ['stealthcoal', 'stealthrock'], 'beside the rocks');
		turn(both, 'move 1', 'switch 2');
		is(both.p2.active[0].maxhp - both.p2.active[0].hp, 2 * part(both.p2.active[0], 8), 'and both hurt');
	},
	periodicorbit() {
		const b = battle(has('Periodic Orbit', ['wish', 'splash']), wall());
		b.me.sethp(1);
		const heals = [turn(b)].concat([1, 2, 3].map(() => turn(b, 'move 2'))).map(log => /\|-heal\|p1a/.test(log));
		is(heals, [false, true, false, true], 'Wish: after one turn and after three');
		is(b.me.hp, 1 + 2 * Math.floor(b.me.maxhp / 2), 'half each time');
		const c = battle(has('Periodic Orbit', ['futuresight', 'splash']), wall());
		const hits = [];
		for (let i = 0; i < 6; i++) hits.push(lost(c, c.foe, i === 1 ? 'move 1' : i ? 'move 2' : 'move 1') > 0);
		is(hits, [false, false, true, false, false, true], 'Future Sight: after two turns and after five, and no other in between');
		const d = battle(has('Periodic Orbit', ['doomdesire', 'splash']), wall());
		const doom = [0, 1, 2, 3, 4, 5].map(i => lost(d, d.foe, i ? 'move 2' : 'move 1') > 0);
		is(doom, [false, false, true, false, false, true], 'Doom Desire too');
		const e = battle(without(['wish', 'splash']), wall());
		e.me.sethp(1);
		is([turn(e), turn(e, 'move 2'), turn(e, 'move 2'), turn(e, 'move 2')].map(log => /\|-heal\|p1a/.test(log)), [false, true, false, false], 'once without it');
	},
	vampiric() {
		const b = battle(has('Vampiric', ['bodyslam', 'swift']), wall());
		b.me.sethp(100);
		turn(b);
		is(b.me.hp, 100 + Math.floor(b.dealt[0].damage / 4), 'a quarter of a contact move');
		b.me.sethp(100);
		turn(b, 'move 2');
		is(b.me.hp, 100, 'nothing of another');
	},
	etherealshroud() {
		const taken = (move, ability = 'Ethereal Shroud', moves = [move]) => { const b = battle(has(ability), wall(moves)); turn(b, 'move 1', `move ${moves.length}`); return kit.total(b.dealt); };
		is([taken('bodyslam'), taken('closecombat')], [0, 0], 'immune to Normal and Fighting');
		near(taken('bugbuzz') / taken('bugbuzz', 'No Ability'), 0.5, 'half from Bug', 0.05);
		near(taken('sludgebomb') / taken('sludgebomb', 'No Ability'), 0.5, 'and from Poison', 0.05);
		near(taken('swift', 'No Ability') / taken('hypervoice', 'No Ability'), 60 / 90, 'nothing without it');
		near(taken('crunch') / taken('crunch', 'No Ability'), 1, 'no weakness');
		const b = battle(has('Ethereal Shroud'), wall(['foresight', 'bodyslam']));
		turn(b);
		turn(b, 'move 1', 'move 2');
		ok(b.dealt.length, 'Foresight sees through it');
		const scrappy = battle(has('Ethereal Shroud'), wall(['bodyslam'], { ability: 'Scrappy' }));
		turn(scrappy);
		ok(scrappy.dealt.length, 'and Scrappy');
	},
	speedswap() {
		const room = b => b.field.pseudoWeather.trickroom;
		is(room(battle(has('Speed Swap'), wall())).duration, 5, 'Trick Room, five turns');
		is(room(battle(has('Speed Swap', ['splash'], { item: 'Trick Rock' }), wall())).duration, 8, 'eight with a Trick Rock');
		const b = battle([has('Speed Swap'), has('Speed Swap')], wall());
		turn(b, 'switch 2');
		ok(!room(b), 'the second ends it');
	},
	blazeboost() {
		const b = battle(mon('Emolga-Delta', '', ['ember', 'swift', 'splash'], { ability: 'Blaze Boost' }), wall(['tackle', 'splash']), { lucky: true });
		turn(b, 'move 2', 'move 2');
		is([b.me.boosts.spa, b.me.species.name], [0, 'Emolga-Delta'], 'nothing for another type');
		turn(b, 'move 1', 'move 2');
		is([b.me.boosts.atk, b.me.boosts.spa, b.me.boosts.spe, b.me.species.name], [1, 1, 1, 'Emolga-Delta-Blaze'], 'Atk, Sp. Atk and Speed, and its Blaze form');
		b.foe.cureStatus();
		turn(b, 'move 3', 'move 1');
		is(b.foe.status, 'brn', 'which can burn what touches it');
		const plainOne = use(has('Blaze Boost'), 'ember');
		is([plainOne.b.me.boosts.spa, plainOne.b.me.species.name], [1, 'Snorlax'], 'on another Pokemon the boost alone');
	},
	sleet() {
		const b = battle([has('Sleet'), wall()], wall());
		is(b.field.weather, 'hail', 'Hail');
		is(lost(b, b.foe), part(b.foe, 5), '1/5 a turn');
		turn(b, 'switch 2');
		is(lost(b, b.foe), part(b.foe, 16), 'the usual 1/16 without it');
	},
	windforce() {
		const b = battle(has('Wind Force'), wall(['airslash', 'swift']));
		turn(b);
		is([b.dealt.length, b.me.boosts.spe], [0, 1], 'immune to Flying, and faster');
		turn(b, 'move 1', 'move 2');
		is([b.dealt.length, b.me.boosts.spe], [1, 1], 'nothing else');
	},
	intoxicate() {
		const hit = ability => use(plain('Pikachu', ['splash'], { ability }), 'swift', wall());
		is(hit('Intoxicate').hits[0].type, 'Poison', 'Normal becomes Poison');
		near(hit('Intoxicate').damage / hit('No Ability').damage, 1.3, 'at 1.3x');
		ok(!use(has('Intoxicate'), 'swift', plain('Steelix')).damage, 'which Steel is immune to');
	},
	phototroph() {
		for (const [weather, by] of [['', 16], ['sunnyday', 8], ['raindance', 0], ['newmoon', 0], ['sandstorm', 16]]) {
			const b = battle(plain('Steelix', ['splash'], { ability: 'Phototroph' }), wall(), weather ? { weather } : {});
			b.me.sethp(100);
			turn(b);
			is(b.me.hp - 100, by && part(b.me, by), weather || 'no weather');
		}
	},
	eventhorizon() {
		const held = move => { const b = battle(has('Event Horizon'), [wall([move]), wall()]); turn(b); return !b.choose('p2', 'switch 2'); };
		ok(held('tackle'), 'what touches it cannot leave');
		ok(!held('swift'), 'another can');
		const b = battle([has('Event Horizon'), wall()], [wall(['tackle']), wall()]);
		turn(b);
		turn(b, 'switch 2');
		turn(b, 'move 1', 'switch 2');
		ok(true, 'and it can once the holder is gone');
	},
	omnitype() {
		const b = battle(has('Omnitype'), wall(['bodyslam', 'fireblast', 'earthquake', 'icebeam']));
		is(b.me.getTypes().length, 18, 'every type');
		turn(b);
		is(b.dealt.length, 0, 'immune to Normal');
		for (const [move, type] of [[2, 'Fire'], [4, 'Ice']]) {
			turn(b, 'move 1', `move ${move}`);
			const sum = b.me.getTypes().reduce((n, t) => n + dex.getEffectiveness(type, t), 0);
			is(b.dealt[0].mod, sum, `${type}: all of them added up`);
		}
		turn(b, 'move 1', 'move 3');
		is(b.dealt.length, 0, 'and to Ground');
		for (const move of ['bodyslam', 'flamethrower']) near(times('Omnitype', move), 1, `${move}: its attacks have the bonus of its own types`);
		is(times('Omnitype', 'bodyslam', {}, wall(['splash'], { ability: 'Mold Breaker' })), 1, 'whoever it hits');
	},
	ancientpresence() {
		const hit = (move, foe, ability = 'Ancient Presence') => use(has(ability), move, foe);
		const foes = ['Vaporeon', 'Leafeon', 'Gengar', 'Umbreon', 'Skarmory'].map(name => plain(name));
		for (const foe of foes) for (const move of ['flamethrower', 'earthquake', 'psychic', 'bodyslam']) is(hit(move, foe).hits.map(h => h.mod), [0], `${move} on ${foe.species}: neutral`);
		near(hit('flamethrower', wall()).damage / hit('flamethrower', wall(), 'No Ability').damage, 1.5, 'with the bonus for any type');
		near(hit('bodyslam', wall()).damage / hit('bodyslam', wall(), 'No Ability').damage, 1, 'once');
		ok(!hit('earthquake', mon('Rotom', '', ['splash'], { ability: 'Levitate' })).damage, 'Levitate still stops Ground');
	},
	proteanmaxima() {
		const forms = {
			surf: ['V', 'waterabsorb'], thunderbolt: ['J', 'voltabsorb'], flamethrower: ['F', 'flashfire'], psychic: ['E', 'magicbounce'], darkpulse: ['U', 'synchronize'],
			energyball: ['L', 'chlorophyll'], icebeam: ['G', 'snowcloak'], moonblast: ['S', 'cutecharm'], swift: ['', ''],
		};
		for (const [move, [letter, ability]] of Object.entries(forms)) {
			const b = battle(mon('Eevee-Insurgence', 'Eevite', ['splash', move]), wall());
			turn(b, 'move 1 mega');
			is(b.me.species.name, 'Eevee-Mega', 'first of all an Eevee-Mega');
			turn(b, 'move 2');
			const form = dex.species.get(`Eevee-Mega${letter && `-${letter}`}`);
			is([b.me.species.name, b.me.getTypes(), b.dealt[0].type], [form.name, form.types, dex.moves.get(move).type], move);
			is(b.me.baseStoredStats.spa, 2 * form.baseStats.spa + 31 + 5, `${form.name}: its stats`);
			ok(b.me.hp === b.me.maxhp && b.me.maxhp === 2 * form.baseStats.hp + 31 + 110, `${form.name}: its HP (${b.me.maxhp})`);
			is([b.me.ability, !ability || !!b.me.volatiles[`ability:${ability}`]], ['proteanmaxima', true], `${form.name}: ${ability || 'no other ability'}`);
		}
		const b = battle(mon('Eevee-Insurgence', 'Eevite', ['surf', 'flamethrower']), wall(['splash', 'surf', 'willowisp']));
		turn(b, 'move 1 mega');
		is(b.me.species.name, 'Eevee-Mega-V', 'the turn it Mega Evolves too');
		b.me.sethp(100);
		turn(b, 'move 1', 'move 2');
		is(b.me.hp, 100 + part(b.me, 4), 'Water Absorb');
		turn(b, 'move 2', 'move 3');
		is([b.me.species.name, b.me.status, !!b.me.volatiles['ability:waterabsorb']], ['Eevee-Mega-F', '', false], 'then the next form, and its Ability alone');
	},
	lernean() {
		const b = battle(mon('Hydreigon', 'Hydreigonite', ['darkpulse', 'doublehit', 'nightshade']), wall(), {});
		const other = battle(mon('Hydreigon', 'Hydreigonite', ['darkpulse']), wall());
		turn(other, 'move 1 mega');
		turn(b, 'move 1 mega');
		is([b.me.species.name, b.dealt.length], ['Hydreigon-Mega-Five', 5], 'five heads, five hits');
		const one = battle(mon('Hydreigon', 'Hydreigonite', ['darkpulse']), wall());
		one.actions.runMegaEvo(one.me);
		one.me.ability = 'noability';
		turn(one);
		is(one.dealt.length, 1, 'one hit without it');
		const names = ['Five', 'Six', 'Seven', 'Eight', 'Nine'];
		names.forEach((name, i) => {
			b.foe.sethp(b.foe.maxhp);
			b.me.sethp(Math.floor(b.me.maxhp * (1 - 0.2 * i)) - 1);
			turn(b);
			is([b.me.species.name, b.dealt.length], [`Hydreigon-Mega-${name}`, i + 5], `${name} heads`);
			near(kit.total(b.dealt) / one.dealt[0].damage, 1.15 + 0.075 * i, 'all hits together', 0.06);
		});
		b.me.sethp(b.me.maxhp);
		turn(b);
		is(b.me.species.name, 'Hydreigon-Mega-Nine', 'they stay when it heals');
		turn(b, 'move 2');
		is(b.dealt.length, 2, 'Double Hit is two hits still');
		b.foe.sethp(b.foe.maxhp);
		is(lost(b, b.foe, 'move 3'), 0, 'Night Shade on a Normal type is nothing');
		const fresh = battle(mon('Hydreigon', 'Hydreigonite', ['flashcannon', 'dracometeor']), wall(), { lucky: true });
		turn(fresh, 'move 1 mega');
		is(fresh.foe.boosts.spd, -1, 'the additional effect once');
		turn(fresh, 'move 2');
		is(fresh.me.boosts.spa, -2, "and the user's own once");
	},
};

// ---- The moves.
const first = id => () => {
	const b = battle(without([id]), plain('Ninjask', ['splash']));
	const log = turn(b);
	ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'before a faster foe');
	ok(b.dealt.length === 1 && b.dealt[0].damage > 0, 'and hits');
};
const becomes = (id, type, already) => () => {
	is(use(without(), id).b.foe.getTypes(), [type], `the target is ${type}`);
	ok(/\|-fail\|/.test(use(without(), id, plain(already)).log), 'fails on one that is');
	ok(/\|-fail\|/.test(use(without(), id, plain('Arceus')).log), 'and on Arceus');
	is(use(without(), id, wall(['splash'], { ability: 'Magic Bounce' })).b.me.getTypes(), [type], 'can be bounced');
};
const throughSubstitute = id => () => {
	const b = battle(without(['splash', id]), wall(['substitute', 'splash']));
	turn(b);
	const { hp } = b.foe;
	turn(b, 'move 2', 'move 2');
	ok(b.foe.hp < hp && b.foe.volatiles.substitute, 'a sound: past a Substitute');
	ok(!use(without(), id, wall(['splash'], { ability: 'Soundproof' })).damage, 'and not past Soundproof');
};
const mines = (id, status, taker, lucky) => () => {
	const layers = b => (b.p2.sideConditions[id] || {}).layers;
	const b = battle(without([id, 'splash']), [wall(), wall(), plain(taker), plain('Skarmory')], { lucky });
	for (let i = 1; i <= 5; i++) { turn(b); is(layers(b), i, `${i} layers`); }
	ok(/\|-fail\|/.test(turn(b)), 'five are the most');
	turn(b, 'move 2', 'switch 4');
	is(b.p2.active[0].status, '', 'nothing to one in the air');
	turn(b, 'move 2', 'switch 2');
	is(b.p2.active[0].status, status, `${status} for one on the ground`);
	turn(b, 'move 2', 'switch 3');
	is([b.p2.active[0].status, layers(b)], ['', undefined], `a ${taker} takes them away`);
	const c = battle(without([id, 'splash']), [wall(), wall(['splash'], { item: 'Heavy-Duty Boots' })], { lucky });
	turn(c);
	turn(c, 'move 2', 'switch 2');
	is(c.p2.active[0].status, '', 'nothing through boots');
	// The odds: what the hazard asks for.
	const asked = (count, weather) => {
		const d = battle(without([id, 'splash']), [wall(), wall()], weather ? { weather } : {});
		for (let i = 0; i < count; i++) turn(d);
		let odds = 0;
		d.randomChance = (a, of) => { if (of === 10) odds = a; return a >= of; };
		turn(d, 'move 2', 'switch 2');
		return odds;
	};
	const each = id === 'permafrost' ? 1 : 2;
	const weather = id === 'permafrost' ? 'hail' : 'raindance';
	is([asked(1), asked(3), asked(2, weather)], [each, 3 * each, 4 * each], 'tenths: by the layer, twice in its weather');
};
const MOVE_TESTS = {
	achillesheel() {
		for (const name of ['Blissey', 'Steelix', 'Aggron', 'Tyranitar', 'Skarmory']) is(use(without(), 'achillesheel', plain(name)).hits.map(h => h.mod), [1], `2x on ${name}`);
		ok(!use(without(), 'achillesheel', plain('Gengar')).damage, 'nothing to a Ghost');
	},
	newmoon() {
		const by = (move, foe = plain('Slowbro')) => use(without(), move, foe, NIGHT).damage / use(without(), move, foe).damage;
		near(by('darkpulse'), 1.35, 'Dark');
		near(by('shadowball'), 1.35, 'Ghost');
		near(by('moonblast'), 0.75, 'Fairy');
		near(by('swift'), 1, 'nothing else');
		const b = battle(without(['newmoon', 'splash']), wall());
		turn(b);
		is([b.field.weather, b.field.weatherState.duration], ['newmoon', 4], 'five turns, one gone');
		ok(/\|-fail\|/.test(turn(b)), 'fails when it is up');
		const c = battle(without(['newmoon'], { item: 'Dark Rock' }), wall());
		turn(c);
		is(c.field.weatherState.duration, 7, 'eight with a Dark Rock');
	},
	darkmatter() {
		const { b } = use(without(), 'darkmatter');
		ok(b.me.volatiles.mustrecharge && b.dealt[0].damage > 0, 'hits and has to recharge');
		is(lost(b, b.foe), 0, 'the next turn');
	},
	lunarcannon() {
		const b = battle(without(['lunarcannon']), wall());
		is(lost(b, b.foe), 0, 'charges');
		ok(lost(b, b.foe) > 0, 'then hits');
		ok(use(without(), 'lunarcannon', wall(), NIGHT).damage > 0, 'at once in New Moon');
		ok(use(without(undefined, { item: 'Power Herb' }), 'lunarcannon').damage > 0, 'and with a Power Herb');
	},
	dracojet: first('dracojet'),
	dragonify: becomes('dragonify', 'Dragon', 'Haxorus'),
	medusaray: becomes('medusaray', 'Rock', 'Regirock'),
	jetstream() {
		const b = battle(without(['jetstream', 'swift']), plain('Ninjask', ['splash', 'quickattack']));
		turn(b);
		let log = turn(b, 'move 2');
		ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'before a faster foe the turn after');
		ok(!b.p1.sideConditions.jetstream, 'and then it is over');
		b.foe.sethp(b.foe.maxhp);
		log = turn(b, 'move 2');
		ok(log.indexOf('|move|p1a') > log.indexOf('|move|p2a'), 'after it again');
	},
	drakonvoice: throughSubstitute('drakonvoice'),
	ancientroar: throughSubstitute('ancientroar'),
	wildfire() {
		is(use(without(), 'wildfire').b.foe.status, 'brn', 'a burn');
		const b = battle(without(['wildfire']), [plain('Leafeon'), plain('Scizor'), plain('Vaporeon'), wall()]);
		turn(b);
		is(b.p2.pokemon.map(p => p.status), ['brn', 'brn', '', ''], "off a Grass type to its party's weak ones");
		is(use(without(), 'wildfire', plain('Flareon')).b.foe.status, '', 'not a Fire type');
		const { Teams } = require('pokemon-showdown');
		const learner = partner.speciesOf('insurgence').find(id => dex.species.getMovePool(id, true).has('wildfire'));
		const packed = Teams.unpack(Teams.pack([{ ...mon(dex.species.get(learner).name, '', ['Wildfire'], { ability: able(learner) }), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }]));
		is(TeamValidator.get(GAME).validateTeam(packed), null, 'a packed team can have it, though it is short for G-Max Wildfire elsewhere');
		is(battle(packed, wall()).me.moveSlots[0].id, 'wildfire', 'and still has it in a battle');
	},
	corrode() {
		is(use(without(), 'corrode', plain('Registeel')).hits.map(h => h.mod), [1], 'super effective on Steel');
		is(use(without(), 'corrode').hits.map(h => h.mod), [0], 'neutral on Normal');
		is(use(without(), 'corrode', plain('Leafeon')).hits.map(h => h.mod), [1], 'as Poison on Grass');
	},
	permafrost: mines('permafrost', 'frz', 'Glaceon', true),
	livewire: mines('livewire', 'par', 'Jolteon', true),
	crystalrush() {
		first('crystalrush')();
		for (const name of ['Steelix', 'Gengar', 'Togekiss', 'Umbreon', 'Vaporeon', 'Haxorus']) is(use(without(), 'crystalrush', plain(name)).hits.map(h => h.mod), [0], `neutral on ${name}`);
		near(use(plain('Metagross-Delta-Ruin-Mega-Crystal'), 'crystalrush').damage / use(plain('Metagross-Delta-Ruin-Mega-Crystal'), 'swift').damage / (dex.species.get('metagrossdeltaruinmegacrystal').types.includes('Crystal') ? 1.5 : 1),
			45 / 60 * crystalStats(), 'with the bonus for a Crystal type', 0.06);
	},
	wormhole: first('wormhole'),
	nanorepair() {
		const b = battle(without(['nanorepair']), wall());
		b.me.sethp(10);
		turn(b);
		is([b.me.hp, b.me.boosts.def], [10 + Math.round(b.me.maxhp / 2), 1], 'half its HP, and Defense');
	},
	spiritaway() {
		const b = battle(plain('Ninjask', ['spiritaway']), wall(['swift']));
		turn(b);
		is([b.me.hp, b.foe.hp, b.dealt.length], [b.me.maxhp, b.foe.maxhp, 0], 'both are gone, and the target cannot act');
		ok(b.foe.isSkyDropped() && b.me.isSkyDropped(), 'gone');
		turn(b);
		ok(b.foe.hp < b.foe.maxhp && b.me.hp < b.me.maxhp, 'then it hits, and the target is back in time to act');
		const heavy = battle(without(['spiritaway']), [plain('Skarmory', ['splash']), wall()]);
		turn(heavy);
		ok(!heavy.choose('p2', 'switch 2'), 'the target cannot switch out');
		turn(heavy);
		ok(heavy.foe.hp < heavy.foe.maxhp, 'nor does flying help');
		const sub = battle(without(['splash', 'spiritaway']), wall(['substitute', 'splash']));
		turn(sub);
		turn(sub, 'move 2', 'move 2');
		ok(!sub.me.volatiles.spiritaway, 'fails on a Substitute');
	},
	morph() {
		const b = battle(without(['morph']), mon('Venusaur', '', ['sludgebomb', 'synthesis']));
		turn(b);
		const delta = dex.species.get('Venusaur-Delta');
		is([b.me.species.name, b.me.getTypes(), b.me.moveSlots.length], [delta.name, delta.types, 4], 'its Delta form, with four moves');
		ok(Object.values(delta.abilities).map(dex.toID).includes(b.me.ability), 'and one of its Abilities');
		ok(b.me.moveSlots.every(m => m.pp <= 5 && dex.species.getMovePool('venusaurdelta', true).has(m.id)), 'its own moves, 5 PP each');
		is(b.me.storedStats.spa, 2 * delta.baseStats.spa + 31 + 5, 'its stats');
		turn(b);
		const none = battle(without(['morph']), mon('Pinsir', '', ['xscissor']));
		turn(none);
		is([none.me.species.name, none.me.moveSlots.map(m => m.id)], ['Pinsir', ['xscissor']], 'otherwise a Transform');
		const mega = battle(without(['morph']), mon('Scizor', 'Scizorite', ['splash']));
		turn(mega, 'move 1', 'move 1 mega');
		is(mega.me.species.name, 'Scizor-Delta-Mega', "a Mega's is the Delta's Mega");
	},
	retrograde() {
		const b = battle(without(['splash', 'retrograde']), mon('Venusaur-Delta', 'Delta Venusaurite', ['splash']));
		ok(/\|-fail\|/.test(turn(b, 'move 2')), 'fails on one that is no Mega');
		turn(b, 'move 1', 'move 1 mega');
		is(b.foe.species.name, 'Venusaur-Delta-Mega', '(a Mega)');
		turn(b, 'move 2');
		is([b.foe.species.name, b.foe.ability], ['Venusaur-Delta', dex.toID(dex.species.get('Venusaur-Delta').abilities[0])], 'back to what it was');
		ok(!b.p2.activeRequest.active[0].canMegaEvo, 'for good');
	},
};
/** Metagross' Attack over its Sp. Atk against a wall's Defense over its Sp. Def. */
function crystalStats() {
	const b = battle(plain('Metagross-Delta-Ruin-Mega-Crystal'), wall());
	return (b.me.getStat('atk') / b.foe.getStat('def')) / (b.me.getStat('spa') / b.foe.getStat('spd'));
}

// ---- The items that are no stones.
const ITEM_TESTS = {
	armors() {
		for (const [of, item] of [['Mewtwo', 'Mewtwo Armor'], ['Tyranitar', 'Tyranitar Armor'], ['Flygon', 'Flygon Armor'], ['Leavanny', 'Leavanny Armor'], ['Zekrom', 'Zekrom Armor'], ['Volcarona-Delta', 'Delta Volcarona Armor']]) {
			const armored = dex.species.get(`${of}-Armored`);
			for (const format of [GAME, kit.FORMAT]) is(legal(armored.name, item, format), null, `${armored.name} in ${format}`);
			ok(legal(armored.name, '', kit.FORMAT), 'not without its armor');
			ok(legal(armored.name, item, 'gen9nationaldexag'), 'nor elsewhere');
			const set = [{ ...mon(of, item, ['protect']), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }];
			TeamValidator.get(kit.FORMAT).validateTeam(set);
			is(set[0].species, armored.name, `${of} with its armor is one`);
			const b = battle(mon(armored.name, item), wall(['knockoff']));
			is([b.me.species.name, b.me.getTypes()], [armored.name, armored.types], 'in a battle');
			turn(b);
			ok(b.me.fainted || b.me.item, 'and it cannot be knocked off');
		}
	},
	pieces() {
		for (const of of ['Regigigas', 'Giratina', 'Arceus']) {
			const item = `Crystal Piece ${of}`;
			const primal = dex.species.get(`${of}-Primal`);
			const b = battle(mon(of, item), wall(['knockoff']));
			is([b.me.species.name, b.me.ability, b.me.getTypes()].slice(0, 2), [primal.name, dex.toID(primal.abilities[0])], `${of} reverts as it comes in`);
			is(b.me.baseStoredStats.atk, 2 * primal.baseStats.atk + 31 + 5, 'its stats');
			turn(b);
			ok(b.me.item || b.me.fainted, 'and its piece stays');
			is(battle(mon('Snorlax', item), wall()).me.species.name, 'Snorlax', 'nobody else does');
			for (const format of [GAME, kit.FORMAT]) is(legal(of, item, format), null, `legal in ${format}`);
			ok(legal(of, '', GAME) && legal(of, item, 'gen9nationaldexag'), 'without it no Pokemon of the game, and none elsewhere');
			ok(legal(primal.name, '', kit.FORMAT), `${primal.name} is not picked without it`);
		}
	},
	rocks() {
		const b = battle(without(['trickroom'], { item: 'Trick Rock' }), wall());
		turn(b);
		is(b.field.pseudoWeather.trickroom.duration, 7, 'Trick Rock: eight turns, one gone');
		const c = battle(without(['trickroom']), wall());
		turn(c);
		is(c.field.pseudoWeather.trickroom.duration, 4, 'five without it');
	},
	species() {
		const stat = (species, item, name) => battle(plain(species, ['splash'], { item }), wall()).me.getStat(name);
		is(stat('Ditto-Delta', 'Metal Powder', 'def'), 2 * stat('Ditto-Delta', '', 'def'), 'Metal Powder for Ditto-Delta');
		is(stat('Ditto-Delta', 'Quick Powder', 'spe'), 2 * stat('Ditto-Delta', '', 'spe'), 'and Quick Powder');
		is(stat('Clamperl-Delta', 'Dragon Fang', 'atk'), 2 * stat('Clamperl-Delta', '', 'atk'), 'Dragon Fang for Clamperl-Delta');
		is(stat('Clamperl-Delta', 'Dragon Scale', 'def'), 2 * stat('Clamperl-Delta', '', 'def'), 'and Dragon Scale');
		is(stat('Snorlax', 'Dragon Scale', 'def'), stat('Snorlax', '', 'def'), 'nobody else');
	},
};

// ---- What New Moon and the hazards do to official moves and abilities, here alone.
const NIGHT_TESTS = {
	charging() {
		for (const move of ['phantomforce', 'shadowforce']) {
			const foe = plain('Slowbro');
			ok(use(without(), move, foe, NIGHT).damage && !use(without(), move, foe).damage, `${move} at once`);
		}
	},
	weatherball() {
		const { hits, damage } = use(without(), 'weatherball', wall(), NIGHT);
		is(hits[0].type, 'Dark', 'Dark');
		near(damage / use(without(), 'weatherball').damage, 2 * 1.35 / 1.5, 'and twice as strong');
	},
	healing() {
		for (const [move, of] of [['synthesis', 1 / 3], ['morningsun', 1 / 3], ['moonlight', 2 / 3]]) {
			const b = battle(without([move]), wall(), NIGHT);
			b.me.sethp(1);
			near(-lost(b, b.me) / b.me.maxhp, of, move);
		}
	},
	power() {
		const by = (move, foe = wall()) => use(without(undefined, { item: 'Power Herb' }), move, foe, NIGHT).damage / use(without(undefined, { item: 'Power Herb' }), move, foe).damage;
		near(by('solarbeam'), 0.3, 'Solar Beam', 0.1);
		near(by('surf'), 1.5, 'Surf');
	},
	boosts() {
		const boosts = (move, who = 'me') => { const { b } = use(without(undefined, { item: 'Power Herb' }), move, wall(), NIGHT); return b[who].boosts; };
		is([boosts('honeclaws').atk, boosts('honeclaws').accuracy], [2, 2], 'Hone Claws');
		is([boosts('geomancy').spa, boosts('geomancy').spe], [1, 1], 'Geomancy');
		is(boosts('flash', 'foe').accuracy, -2, 'Flash');
	},
	sleep() {
		const night = (ability, moves) => { const b = battle(has(ability, moves), wall(), NIGHT); b.foe.setStatus('slp'); return b; };
		const dreams = night('Bad Dreams');
		is(lost(dreams, dreams.foe), part(dreams.foe, 4), 'Bad Dreams: 1/4');
		const mare = night('No Ability', ['nightmare']);
		is(lost(mare, mare.foe), part(mare.foe, 2), 'Nightmare: 1/2');
	},
	screens() {
		const hit = weather => { const b = battle(without(['splash', 'darkpulse']), wall(['lightscreen', 'splash']), weather); turn(b); turn(b, 'move 2', 'move 2'); return b.dealt[0].damage; };
		near(hit(NIGHT) / hit({}), 1.35 * 0.8, 'Light Screen: 0.4x');
	},
	abilities() {
		const used = weather => { const b = battle(has('Pressure'), wall(['swift']), weather); turn(b); return b.foe.moveSlots[0].maxpp - b.foe.moveSlots[0].pp; };
		is([used({}), used(NIGHT)], [2, 3], 'Pressure takes one more');
		const accuracy = weather => { const b = battle(has('Illuminate'), wall(['thunderbolt']), weather); return b.runEvent('ModifyAccuracy', b.me, b.foe, b.dex.getActiveMove('thunderbolt'), 100); };
		is([accuracy({}), accuracy(NIGHT)], [100, 80], 'Illuminate: 1.25x evasion');
		near(times('Dark Aura', 'darkpulse', NIGHT), 5 / 3, 'Dark Aura');
		near(times('Fairy Aura', 'moonblast', NIGHT), 1, 'Fairy Aura');
		near(times('Dark Aura', 'darkpulse'), 1.33, 'the usual otherwise');
	},
	castform() {
		const form = weather => battle(mon('Castform', '', ['splash'], { ability: 'Forecast' }), wall(), { weather }).me.species.name;
		is(['newmoon', 'sandstorm', 'sunnyday'].map(form), ['Castform-Cloudy', 'Castform-Sandy', 'Castform-Sunny'], 'its forms');
	},
	flowergift() {
		const b = battle(mon('Noivern-Delta', '', ['splash'], { ability: 'Flower Gift' }), wall());
		const { atk, spd } = b.me.storedStats;
		b.field.setWeather('sunnyday', b.foe);
		is([b.me.getStat('atk'), b.me.getStat('spd')], [Math.floor(atk * 1.5), Math.floor(spd * 1.5)], 'Noivern-Delta in the sun');
	},
	relicsong() {
		const b = battle(mon('Meloetta-Delta', '', ['relicsong']), wall());
		turn(b);
		is(b.me.species.name, 'Meloetta-Delta-Magician', 'Relic Song');
		turn(b);
		is(b.me.species.name, 'Meloetta-Delta', 'and back');
	},
	sweeping() {
		const laid = () => {
			const b = battle([without(['permafrost', 'livewire']), has('Foundry', ['stealthrock', 'splash', 'jetstream'])], wall(['rapidspin', 'defog', 'tidyup', 'courtchange', 'mortalspin', 'splash']));
			turn(b, 'move 1', 'move 6');
			turn(b, 'move 2', 'move 6');
			turn(b, 'switch 2', 'move 6');
			turn(b, 'move 1', 'move 6');
			is(Object.keys(b.p2.sideConditions).sort(), ['livewire', 'permafrost', 'stealthcoal'], '(all three lie there)');
			return b;
		};
		[['Rapid Spin', 1], ['Defog', 2], ['Tidy Up', 3], ['Mortal Spin', 5]].forEach(([name, move]) => {
			const b = laid();
			turn(b, 'move 2', `move ${move}`);
			is(Object.keys(b.p2.sideConditions), [], `${name} takes them away`);
		});
		const b = laid();
		turn(b, 'move 2', 'move 4');
		is([Object.keys(b.p1.sideConditions).sort(), Object.keys(b.p2.sideConditions)], [['livewire', 'permafrost', 'stealthcoal'], []], 'Court Change moves them over');
	},
	here() {
		const { Dex } = kit;
		for (const d of [Dex.mod('gen9'), Dex.mod('gen9rp')]) {
			ok(!d.conditions.get('newmoon').exists && !d.types.get('Crystal').exists, `${d.currentMod} knows no New Moon and no Crystal`);
			ok(d.moves.get('surf').onBasePower === Dex.mod('gen9').moves.get('surf').onBasePower && d.abilities.get('illuminate').onModifyAccuracy === undefined, 'and its moves and abilities are the official ones');
			ok(!d.items.get('Dark Rock').exists && !d.items.get('Trick Rock').exists, 'nor the rocks');
		}
	},
};

const run = [
	kit.run(ABILITY_TESTS, Object.keys(ABILITIES), 'the abilities'),
	kit.run(MOVE_TESTS, Object.keys(MOVES), 'the moves'),
	kit.run(ITEM_TESTS, Object.keys(ITEM_TESTS), 'the other items'),
	kit.run(NIGHT_TESTS, Object.keys(NIGHT_TESTS), 'New Moon, hazards and official moves'),
];
is(partner.ITEM_IDS.filter(id => dex.items.get(id).game === 'insurgence').length, 65, 'and there are no more items');
if (run.every(Boolean)) kit.done('partner-insurgence');
