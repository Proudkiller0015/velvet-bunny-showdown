'use strict';
/**
 * The Crests (data/velvet/partner-crests.js), each doing in a battle what its text says.
 *
 *   node test/partner-crests.test.js
 */

const assert = require('assert');
const { Dex, Battle, TeamValidator } = require('pokemon-showdown');

const FORMAT = 'gen9partnereverything';
const GAME = 'gen9partnerrejuvenationreborn';
const dex = Dex.forFormat(FORMAT);
const { CRESTS } = require('pokemon-showdown/dist/data/velvet/partner-crests.js');

let n = 0;
let now = '';
const ok = (cond, what) => { assert.ok(cond, `${now}: ${what}`); n++; };
const is = (a, b, what) => { assert.deepStrictEqual(a, b, `${now}: ${what}`); n++; };
const near = (a, b, what, off = 0.03) => ok(Math.abs(a / b - 1) <= off, `${what} (${a}, expected about ${b})`);

const mon = (species, item = '', moves = ['splash'], extra = {}) => ({
	name: '', species, item, ability: dex.species.get(species).abilities[0], moves, nature: 'Serious', level: 100,
	evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ...extra,
});
const PLAIN = { ability: 'No Ability' };
const wall = (moves = ['splash'], extra = {}) => mon('Blissey', '', moves, { ability: 'No Ability', evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 }, ...extra });

/** Every hit lands and rolls the highest damage; nothing is a matter of luck, unless `lucky` makes it happen. */
const battle = (mine, theirs, { doubles = false, lucky = false, seed = [1, 2, 3, 4], weather } = {}) => {
	const list = team => [team].flat();
	const format = doubles ? Object.assign(Object.create(Dex.formats.get(FORMAT)), { gameType: 'doubles' }) : Dex.formats.get(FORMAT);
	const b = new Battle({ format, formatid: format.id, seed });
	b.randomizer = damage => damage;
	b.randomChance = (a, of) => of === 100 || lucky || a >= of;
	const random = b.random.bind(b);
	b.random = (from, to) => (from === 100 && !to ? (lucky ? 0 : 99) : random(from, to));
	b.dealt = [];
	const getDamage = b.actions.getDamage;
	b.actions.getDamage = function (source, target, move, ...rest) {
		const damage = getDamage.call(this, source, target, move, ...rest);
		if (typeof damage === 'number') b.dealt.push({ by: source.side.id, to: target, id: move.id, type: move.type, damage, crit: target.getMoveHitData(move).crit, mod: target.getMoveHitData(move).typeMod });
		return damage;
	};
	b.setPlayer('p1', { team: list(mine) });
	b.setPlayer('p2', { team: list(theirs) });
	b.choose('p1', 'default');
	b.choose('p2', 'default');
	if (weather) b.field.setWeather(weather, b.p2.active[0]);
	b.me = b.p1.active[0];
	b.foe = b.p2.active[0];
	return b;
};
const turn = (b, p1 = 'move 1', p2 = 'move 1') => {
	const from = b.log.length;
	b.dealt.length = 0;
	assert.ok(b.choose('p1', p1), `${now}: p1 ${p1}: ${b.p1.choice.error}`);
	assert.ok(b.choose('p2', p2), `${now}: p2 ${p2}: ${b.p2.choice.error}`);
	return b.log.slice(from).join('\n');
};
const crest = species => `${dex.species.get(species).name} Crest`;
/** The hits of `move`, used by the Pokemon with and without its Crest. */
const hits = (species, move, { mine = PLAIN, foe = wall(), before, ...options } = {}) => [crest(species), ''].map(item => {
	const b = battle(mon(species, item, [move], mine), foe, options);
	if (before) before(b);
	turn(b);
	return b.dealt.filter(hit => hit.by === 'p1');
});
const total = list => list.reduce((sum, hit) => sum + hit.damage, 0);
/** How much harder it hits with its Crest. */
const stronger = (species, move, factor, options) => {
	const [with_, without] = hits(species, move, options);
	near(total(with_) / total(without), factor, `${move} hits ${factor} times as hard`);
	return with_;
};
/** How much harder it is hit by `move` with its Crest. */
const takes = (species, move, factor, { mine = PLAIN, by = wall([move], { evs: { hp: 252, atk: 252, def: 0, spa: 252, spd: 0, spe: 0 } }), before, ...options } = {}) => {
	const [with_, without] = [crest(species), ''].map(item => {
		const b = battle(mon(species, item, ['splash'], { ...mine, level: 100 }), by, options);
		if (before) before(b);
		b.me.hp = b.me.maxhp;
		turn(b);
		return total(b.dealt.filter(hit => hit.by === 'p2'));
	});
	if (factor === 0) return ok(!with_ && without > 0, `takes nothing from ${move} (${with_}, ${without})`);
	near(with_ / without, factor, `takes ${factor} times as much from ${move}`, 0.04);
};
/** Its stats on the field with the Crest, as factors of those without. */
const stats = (species, factors, extra = PLAIN) => {
	const [with_, without] = [crest(species), ''].map(item => battle(mon(species, item, ['splash'], extra), wall()).me);
	for (const stat of ['atk', 'def', 'spa', 'spd', 'spe']) near(with_.getStat(stat), without.getStat(stat) * (factors[stat] || 1), stat, 0.012);
};
const has = (species, ...abilities) => {
	const { me } = battle(mon(species, crest(species), ['splash'], PLAIN), wall());
	for (const ability of abilities) ok(me.hasAbility(ability) && me.hasAbility('No Ability'), `also has ${ability}`);
	const plain = battle(mon(species, '', ['splash'], PLAIN), wall()).me;
	for (const ability of abilities) ok(!plain.hasAbility(ability), `not without the Crest`);
};
/** The HP it gets back at the end of a turn. */
const heals = (species, part, extra = PLAIN, options = {}) => {
	const b = battle(mon(species, crest(species), ['splash'], extra), wall(), options);
	b.me.sethp(Math.floor(b.me.maxhp / 2));
	const { hp } = b.me;
	turn(b);
	is(b.me.hp - hp, Math.floor(b.me.maxhp / part), `heals 1/${part} a turn`);
};

const TESTS = {
	aevianampharos() {
		const use = (item, slot) => {
			const b = battle(mon('Ampharos-Aevian', item, slot, PLAIN), wall());
			return (turn(b), total(b.dealt));
		};
		near(use('Aevian Ampharos Crest', ['swift', 'icebeam']) / use('', ['swift', 'icebeam']), 1.5, 'first move');
		near(use('Aevian Ampharos Crest', ['icebeam', 'swift']) / use('', ['icebeam', 'swift']), 1.2, 'first move, Ice');
		const second = item => { const b = battle(mon('Ampharos-Aevian', item, ['swift', 'icebeam'], PLAIN), wall()); turn(b, 'move 2'); return total(b.dealt); };
		is(second('Aevian Ampharos Crest'), second(''), 'the second move is as it was');
		const taken = (item, move) => { const b = battle(mon('Ampharos-Aevian', item, ['splash'], PLAIN), wall([move])); turn(b); return b.dealt[0]; };
		const weak = ['earthquake', 'flamethrower', 'closecombat', 'rockslide', 'ironhead'].find(move => taken('', move).mod > 0);
		near(taken('Aevian Ampharos Crest', weak).damage / taken('', weak).damage, 0.7, `super effective ${weak}`, 0.05);
	},
	ariados() {
		stats('Ariados', { spe: 2 });
		const b = battle(mon('Ariados', 'Ariados Crest', ['poisonjab'], PLAIN), wall(['icywind']));
		turn(b);
		is(b.me.boosts.spe, 0, 'its Speed cannot be lowered');
		ok(!b.dealt.find(hit => hit.by === 'p1').crit, 'no critical hit on a healthy target');
		b.foe.setStatus('psn');
		turn(b);
		ok(b.dealt.find(hit => hit.by === 'p1').crit, 'one on a poisoned target');
		b.foe.cureStatus();
		b.boost({ spe: -1 }, b.foe);
		turn(b);
		ok(b.dealt.find(hit => hit.by === 'p1').crit, 'and on a slowed one');
	},
	bastiodon() {
		const b = battle(mon('Bastiodon', 'Bastiodon Crest', ['splash'], PLAIN), wall(['bodyslam']));
		const { hp } = b.foe;
		turn(b);
		const [{ damage }] = b.dealt;
		near(hp - b.foe.hp, damage / 2, 'half to the attacker', 0.1);
		near(b.me.maxhp - b.me.hp, damage / 2, 'and healed as much', 0.1);
	},
	beheeyem() {
		takes('Beheeyem', 'swift', 0.67, { by: mon('Ninjask', '', ['swift'], PLAIN) });
		takes('Beheeyem', 'swift', 1, { by: mon('Shuckle', '', ['swift'], PLAIN) });
		const b = battle(mon('Beheeyem', 'Beheeyem Crest', ['splash'], PLAIN), wall(['swift', 'splash']));
		turn(b);
		is(b.foe.volatiles['disable'].move, 'swift', 'what hit it is disabled');
	},
	boltund() {
		has('Boltund', 'libero');
		stronger('Boltund', 'crunch', 1.3 * 1.5);
		stronger('Boltund', 'crunch', 1.5, { foe: mon('Ninjask', '', ['splash'], PLAIN) });
	},
	castform() {
		const b = battle(mon('Castform', 'Castform Crest', ['swift', 'sunnyday', 'raindance', 'sandstorm', 'snowscape'].slice(0, 4), { ability: 'Forecast' }), wall());
		ok(b.field.isWeather('sunnyday'), 'uses its first weather move');
		const { me } = b;
		const base = () => [me.baseStoredStats.spa, me.maxhp];
		is(me.species.name, 'Castform-Sunny', 'sunny');
		is(base(), [Math.floor(2 * 90 + 31 + 5), 2 * 75 + 31 + 110], 'its sun stats, HP too');
		ok(me.hasAbility('solarpower') && me.hasAbility('forecast'), 'Solar Power');
		turn(b, 'move 3');
		is(base(), [2 * 80 + 31 + 5, 2 * 105 + 31 + 110], 'its rain stats');
		ok(me.hasAbility('hydration') && !me.hasAbility('solarpower'), 'Hydration');
		turn(b, 'move 4');
		is(me.getTypes().join(), 'Rock', 'Rock in sand');
		ok(me.hasAbility('sandrush') && !me.hasAbility('hydration'), 'Sand Rush');
		is(me.baseStoredStats.spd, 2 * 105 + 31 + 5, 'its sand stats');
		b.field.setWeather('snowscape', b.foe);
		is([me.species.name, me.getTypes().join(), me.hasAbility('slushrush')], ['Castform-Snowy', 'Ice', true], 'snow');
		b.field.clearWeather();
		is([me.species.name, me.baseStoredStats.spa, me.maxhp, me.hasAbility('slushrush')], ['Castform', 2 * 70 + 31 + 5, 2 * 70 + 31 + 110, false], 'and back');
	},
	celebi() {
		const b = battle(mon('Celebi', 'Celebi Crest', ['splash', 'ingrain'], PLAIN), wall(), { weather: 'sunnyday' });
		is(b.field.weatherState.duration, 5, 'five turns of sun');
		b.foe.setStatus('psn');
		const { hp } = b.foe;
		turn(b);
		is(b.field.weatherState.duration, 3, 'two gone in one');
		is(hp - b.foe.hp, 2 * Math.floor(b.foe.maxhp / 8), 'poison hurts twice');
		turn(b);
		turn(b);
		ok(!b.field.isWeather('sunnyday'), 'over after three turns');
	},
	cherrim() {
		stats('Cherrim', { atk: 1.5, spa: 1.5, spd: 1.5 }, { ability: 'Flower Gift' });
		has('Cherrim', 'triage');
		const b = battle(mon('Cherrim', 'Cherrim Crest', ['splash'], { ability: 'Flower Gift' }), wall());
		is(b.me.species.name, 'Cherrim-Sunshine', 'in Sunshine Form');
		b.field.setWeather('raindance', b.foe);
		turn(b);
		is(b.me.species.name, 'Cherrim-Sunshine', 'in rain too');
		b.field.setWeather('sunnyday', b.foe);
		near(b.me.getStat('atk'), battle(mon('Cherrim', '', ['splash'], PLAIN), wall()).me.getStat('atk') * 1.5, 'once in sun, not twice');
	},
	cinccino() {
		const [with_, [once]] = hits('Cinccino', 'bodyslam', { mine: { ability: 'Skill Link' } });
		is(with_.length, 5, 'five hits with Skill Link');
		near(with_[0].damage, once.damage * 0.4, 'each 0.4x', 0.05);
		const many = hits('Cinccino', 'bodyslam')[0].length;
		ok(many >= 2 && many <= 5, `${many} hits without`);
		const counts = {};
		const b = battle(mon('Cinccino', 'Cinccino Crest', ['poweruppunch'], { ability: 'Skill Link' }), wall());
		counts.hits = (b.randomChance = (a, of) => of === 100, b.random = () => 0, turn(b), b.dealt.length);
		ok(counts.hits > 2 && b.me.boosts.atk <= 2, `at most two added effects (${b.me.boosts.atk})`);
	},
	claydol() {
		const { me } = battle(mon('Claydol', 'Claydol Crest', ['splash'], PLAIN), wall());
		is(me.getStat('spa'), me.getStat('def'), 'Sp. Atk is its Defense');
		const plain = battle(mon('Claydol', '', ['splash'], PLAIN), wall()).me;
		stronger('Claydol', 'icebeam', 1.5 * plain.getStat('def') / plain.getStat('spa'));
		const b = battle(mon('Claydol', 'Claydol Crest', ['solarbeam', 'hyperbeam'], PLAIN), wall());
		turn(b);
		ok(b.dealt.length === 1, 'Solar Beam at once');
		turn(b, 'move 2');
		ok(b.dealt.length === 1 && !b.me.volatiles['mustrecharge'], 'Hyper Beam without a rest');
		turn(b, 'move 2');
		ok(b.dealt.length === 1, 'and again');
	},
	cofagrigus() {
		stats('Cofagrigus', { def: 1.4, spa: 1.2, spd: 1.2 });
		const b = battle([mon('Cofagrigus', 'Cofagrigus Crest', ['splash'], { ability: 'Mummy' }), mon('Pikachu')], mon('Tauros', '', ['bodyslam', 'crunch'], { evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 } }));
		b.me.sethp(1);
		turn(b, 'move 1', 'move 2');
		ok(b.me.fainted && b.foe.hasAbility('mummy') === !!b.foe.volatiles['curse'], 'the curse goes with Mummy');
		ok(b.foe.volatiles['curse'], 'cursed');
	},
	crabominable() {
		stats('Crabominable', { def: 1.3, spd: 1.3 });
		stronger('Crabominable', 'crunch', 1.5, { foe: mon('Ninjask', '', ['swift'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } }) });
		stronger('Crabominable', 'crunch', 1, { foe: mon('Shuckle', '', ['swift'], PLAIN) });
	},
	cryogonal() {
		const plain = battle(mon('Cryogonal', '', ['splash'], PLAIN), wall()).me.storedStats;
		const { storedStats } = battle(mon('Cryogonal', 'Cryogonal Crest', ['splash'], PLAIN), wall()).me;
		const spd = Math.floor(plain.spd * 1.2);
		is({ ...storedStats }, { atk: plain.atk + Math.floor(spd / 10), def: plain.def + Math.floor(spd / 10), spa: plain.spa + Math.floor(spd / 10), spd, spe: plain.spe + Math.floor(spd / 10) }, 'its stats');
	},
	darmanitan() {
		const b = battle(mon('Darmanitan', 'Darmanitan Crest', ['zenheadbutt'], { ability: 'Sheer Force' }), mon('Umbreon', '', ['splash'], PLAIN));
		is(b.me.species.name, 'Darmanitan-Zen', 'in Zen Mode at full HP');
		turn(b);
		ok(b.dealt.length === 1 && b.foe.volatiles['miracleeye'], 'Psychic hits a Dark type');
		is(b.me.species.name, 'Darmanitan-Zen', 'and it stays');
		const zen = battle(mon('Darmanitan', 'Darmanitan Crest', ['splash'], { ability: 'Zen Mode' }), wall());
		turn(zen);
		is(zen.me.species.name, 'Darmanitan-Zen', 'with Zen Mode itself too');
	},
	dedenne() {
		const { me } = battle(mon('Dedenne', 'Dedenne Crest', ['splash'], PLAIN), wall());
		is([me.getStat('atk'), me.getStat('spa')], [me.getStat('spe'), me.getStat('spe')], 'its attacks are its Speed');
	},
	delcatty() {
		const team = item => [mon('Delcatty', item, ['splash'], PLAIN), mon('Snorlax'), mon('Gengar')];
		const b = battle(team('Delcatty Crest'), wall());
		const plain = battle(team(''), wall()).me.storedStats;
		const friends = b.p1.pokemon.slice(1).map(p => p.baseStoredStats);
		for (const stat of ['atk', 'def', 'spa', 'spd', 'spe']) is(b.me.storedStats[stat], plain[stat] + friends.reduce((sum, s) => sum + Math.floor(s[stat] / 10), 0), stat);
		b.p1.pokemon[1].faint();
		b.faintMessages();
		turn(b, 'switch 3');
		turn(b, 'switch 3');
		is(b.me.storedStats.atk, plain.atk + Math.floor(friends[1].atk / 10), 'counted again as it comes back');
	},
	druddigon() {
		has('Druddigon', 'protosynthesis');
		stronger('Druddigon', 'dragonclaw', 1.3);
		stronger('Druddigon', 'firefang', 1.3);
		const b = battle(mon('Druddigon', 'Druddigon Crest', ['splash'], PLAIN), wall(['flamethrower']));
		b.me.sethp(100);
		turn(b);
		is(b.me.hp, 100 + Math.floor(b.me.maxhp / 4), 'Fire heals it');
		heals('Druddigon', 8, PLAIN, { weather: 'sunnyday' });
	},
	dusknoir() {
		stats('Dusknoir', { atk: 1.5 });
		has('Dusknoir', 'technician');
		stronger('Dusknoir', 'shadowsneak', 1.5 * 1.5, { foe: mon('Slowbro', '', ['splash'], PLAIN) });
	},
	electrode() {
		const plain = battle(mon('Electrode', '', ['splash'], PLAIN), wall()).me.storedStats;
		const more = Math.floor(plain.spe / 10);
		const { me } = battle(mon('Electrode', 'Electrode Crest', ['splash'], PLAIN), wall());
		is({ ...me.storedStats }, { atk: plain.atk + more, def: plain.def + more, spa: plain.spa + more, spd: plain.spd + more, spe: plain.spe }, 'its stats');
		stronger('Electrode', 'bodyslam', 2 * (plain.atk + more) / plain.atk);
		const b = battle(mon('Electrode', 'Electrode Crest', ['explosion', 'splash'], PLAIN), wall());
		turn(b);
		is([b.me.hp, b.me.moveSlots[0].pp, b.dealt.length], [1, 0, 1], 'Explosion leaves it at 1 HP and is used up');
		turn(b, 'move 2');
	},
	empoleon() {
		has('Empoleon', 'slushrush');
		stronger('Empoleon', 'icebeam', 1.5);
		takes('Empoleon', 'bodyslam', 1 / 1.5, { weather: 'snowscape' });
		const b = battle(mon('Empoleon', 'Empoleon Crest', ['protect'], PLAIN), wall(['bodyslam']));
		const log = turn(b);
		ok(/\|move\|p1a: Empoleon\|King's Shield/.test(log) && b.foe.boosts.atk === -1 && !b.dealt.length, 'Protect is King\'s Shield');
		is(b.me.moveSlots[0].pp, b.me.moveSlots[0].maxpp - 1, 'its PP is Protect\'s');
	},
	entei() {
		stronger('Entei', 'crunch', 1.5);
		stronger('Entei', 'crunch', 1.4, { before: b => b.me.sethp(Math.floor(b.me.maxhp / 2)) });
		const both = item => {
			const b = battle([mon('Entei', item, ['flamethrower'], PLAIN), mon('Pikachu')], [wall(), wall()], { doubles: true });
			turn(b, 'move 1 1, move 1', 'move 1, move 1');
			return b.dealt.map(hit => hit.damage);
		};
		const [with_, without] = [both('Entei Crest'), both('')];
		is([with_.length, without.length], [2, 1], 'a Fire move hits both foes');
		near(with_[1], without[0] * 1.5, 'at full power');
	},
	fearow() {
		stronger('Fearow', 'drillpeck', 1.5);
		stronger('Fearow', 'aerialace', 1);
		is(hits('Fearow', 'furyattack')[0].length, 5, 'Fury Attack hits 5 times');
		const b = battle(mon('Fearow', 'Fearow Crest', ['aerialace'], PLAIN), wall());
		let odds = 0;
		b.randomChance = (a, of) => { if (of === 2 || of === 24 || of === 8) odds = of; return a >= of || of === 100; };
		turn(b);
		is(odds, 2, 'a critical hit half of the time');
	},
	feraligatr() {
		stronger('Feraligatr', 'crunch', 1.5);
		stronger('Feraligatr', 'waterfall', 1);
		const b = battle(mon('Feraligatr', 'Feraligatr Crest', ['crunch'], PLAIN), mon('Ninjask', '', ['quickattack'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } }));
		turn(b);
		is(b.dealt[0].by, 'p1', 'its first move goes before Quick Attack');
		const c = battle(mon('Feraligatr', 'Feraligatr Crest', ['splash', 'crunch'], PLAIN), mon('Regieleki', '', ['swift'], { ...PLAIN, level: 60 }));
		turn(c);
		turn(c, 'move 2');
		is(c.dealt[0].by, 'p2', 'not its second');
	},
	flygon() {
		stronger('Flygon', 'boomburst', 1.5 * battle(mon('Flygon'), wall()).me.getStat('atk') / battle(mon('Flygon'), wall()).me.getStat('spa'));
		const b = battle([mon('Flygon', 'Flygon Crest', ['boomburst'], PLAIN), mon('Pikachu', '', ['hypervoice'], PLAIN)], [wall(), wall()], { doubles: true });
		const { hp } = b.p1.active[1];
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.p1.active[1].hp, hp, 'its partner is not hurt');
		const c = battle([mon('Flygon', '', ['splash'], PLAIN), mon('Pikachu', '', ['hypervoice'], PLAIN)], [wall(), wall()], { doubles: true });
		turn(c, 'move 1, move 1', 'move 1, move 1');
		const of = x => x.dealt.find(hit => hit.id === 'hypervoice').damage;
		near(of(b) / of(c), 1.5, 'the partner\'s sound moves too');
	},
	furret() {
		const b = battle([mon('Furret', 'Furret Crest', ['mimic', 'splash'], PLAIN), mon('Pikachu')], wall());
		ok(b.me.volatiles['substitute'], 'a Substitute');
		is(b.me.hp, b.me.maxhp - Math.floor(b.me.maxhp / 4), 'for a quarter');
		b.me.removeVolatile('substitute');
		assert.ok(b.choose('p1', 'move 1') && b.choose('p2', 'move 1'));
		is(b.requestState, 'switch', 'Mimic is Shed Tail');
		b.choose('p1', 'switch 2');
		ok(b.p1.active[0].species.name === 'Pikachu' && b.p1.active[0].volatiles['substitute'], 'and hands on a Substitute');
	},
	glaceon() {
		takes('Glaceon', 'closecombat', 0.25);
		takes('Glaceon', 'rockslide', 0.25);
		takes('Glaceon', 'flamethrower', 1);
		const b = battle(mon('Glaceon', 'Glaceon Crest', ['splash'], { ability: 'Ice Body' }), wall(['tackle', 'splash']));
		b.me.sethp(100);
		turn(b, 'move 1', 'move 2');
		is(b.me.hp, 100 + Math.floor(b.me.maxhp / 16), 'Ice Body without snow');
		turn(b);
		ok(b.field.isWeather('snowscape'), 'being hit brings snow');
		const { hp } = b.me;
		turn(b, 'move 1', 'move 2');
		is(b.me.hp, hp + Math.floor(b.me.maxhp / 16), 'Ice Body once in it');
		const c = battle(mon('Glaceon', 'Glaceon Crest', ['splash'], { ability: 'Snow Cloak' }), wall(['tackle']));
		is(c.runEvent('ModifyAccuracy', c.me, c.foe, c.dex.getActiveMove('tackle'), 100), 80, 'Snow Cloak without snow');
	},
	gothitelle() {
		stats('Gothitelle', { spa: 1.25 });
		const b = battle(mon('Gothitelle', 'Gothitelle Crest', ['psychic', 'darkpulse', 'splash'], PLAIN), wall());
		is(b.me.getTypes().join(), 'Psychic', 'Psychic');
		b.me.sethp(100);
		turn(b, 'move 3');
		is(b.me.hp, 100 + Math.floor(b.me.maxhp / 16), 'heals as Psychic');
		b.me.sethp(100);
		turn(b, 'move 2');
		is(b.me.getTypes().join(), 'Dark', 'Dark for a Dark move');
		near(b.me.hp - 100, b.dealt[0].damage / 4, 'heals by a quarter of the damage', 0.05);
		turn(b, 'move 1');
		is(b.me.getTypes().join(), 'Psychic', 'and back');
		is(battle(mon('Gothitelle', 'Gothitelle Crest', ['darkpulse'], PLAIN), wall()).me.getTypes().join(), 'Dark', 'Dark by its first move');
	},
	hypno() {
		stats('Hypno', { spa: 1.5 });
		const b = battle(mon('Hypno', 'Hypno Crest', ['hypnosis'], PLAIN), wall());
		is(b.runEvent('ModifyAccuracy', b.foe, b.me, b.dex.getActiveMove('hypnosis'), 60), 90, 'Hypnosis at 90');
	},
	infernape() {
		const { me } = battle(mon('Infernape', 'Infernape Crest', ['splash'], PLAIN), wall());
		is([me.getStat('def'), me.getStat('spd')], [me.getStat('atk'), me.getStat('spa')], 'its defenses are its attacks');
	},
	leafeon() {
		takes('Leafeon', 'flamethrower', 0.25);
		takes('Leafeon', 'airslash', 0.25);
		takes('Leafeon', 'icebeam', 1);
		stats('Leafeon', { spe: 2 }, { ability: 'Chlorophyll' });
		const b = battle(mon('Leafeon', 'Leafeon Crest', ['splash'], { ability: 'Leaf Guard' }), wall(['toxic', 'tackle', 'yawn']));
		turn(b);
		ok(!b.me.status, 'Leaf Guard without sun');
		turn(b, 'move 1', 'move 3');
		ok(!b.me.volatiles['yawn'], 'against Yawn too');
		turn(b, 'move 1', 'move 2');
		ok(b.field.isWeather('sunnyday'), 'being hit brings sun');
		const c = battle(mon('Leafeon', 'Leafeon Crest', ['splash'], { ability: 'Chlorophyll' }), wall(), { weather: 'sunnyday' });
		near(c.me.getStat('spe'), 2 * c.me.storedStats.spe, 'Chlorophyll once in sun');
	},
	ledian() {
		const [with_, [once]] = hits('Ledian', 'machpunch');
		is([with_.length, with_[0].damage], [4, once.damage], 'four full punches');
		const b = battle(mon('Ledian', 'Ledian Crest', ['poweruppunch'], PLAIN), wall(), { lucky: false });
		b.random = () => 0;
		turn(b);
		is([b.dealt.length, b.me.boosts.atk], [4, 2], 'two added effects');
		is(hits('Ledian', 'bodyslam')[0].length, 1, 'other moves hit once');
	},
	luvdisc() {
		const SOFT = mon('Wobbuffet', '', ['splash'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } });
		const power = happiness => { const b = battle(mon('Luvdisc', 'Luvdisc Crest', ['swift'], { ...PLAIN, happiness }), SOFT); turn(b); return total(b.dealt); };
		near(power(255) / total(hits('Luvdisc', 'swift', { foe: SOFT })[1]), 250 / 60, 'power 250 at 255');
		near(power(100) / total(hits('Luvdisc', 'swift', { foe: SOFT })[1]), 100 / 60, 'power 100 at 100');
	},
	luxray() {
		has('Luxray', 'galvanize', 'toughclaws');
		stronger('Luxray', 'darkpulse', 1.5);
		near(hits('Luxray', 'bodyslam')[0][0].type === 'Electric' ? 1 : 0, 1, 'Normal turns Electric');
		takes('Luxray', 'shadowball', 0.5);
		takes('Luxray', 'psychic', 0);
		takes('Luxray', 'closecombat', 1);
	},
	magcargo() {
		const plain = battle(mon('Magcargo', '', ['splash'], PLAIN), wall()).me;
		stats('Magcargo', { spa: 1.3, def: plain.getStat('spe') / plain.getStat('def'), spe: plain.getStat('def') / plain.getStat('spe') });
	},
	meganium() {
		takes('Meganium', 'bodyslam', 0.8);
		heals('Meganium', 16);
		const b = battle([mon('Meganium', 'Meganium Crest'), mon('Snorlax', '', ['splash'], PLAIN)], [wall(), wall()], { doubles: true });
		b.p1.active[1].sethp(100);
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.p1.active[1].hp, 100 + Math.floor(b.p1.active[1].maxhp / 16), 'its partner heals too');
	},
	minun() {
		takes('Minun', 'bodyslam', 0.67);
		takes('Minun', 'swift', 1);
		plus('Minun');
	},
	noctowl() {
		stats('Noctowl', { def: 1.2 });
		stronger('Noctowl', 'psychic', 1.5);
		takes('Noctowl', 'closecombat', 0.5 / 1.2);
		const b = battle(mon('Noctowl', 'Noctowl Crest', ['splash'], PLAIN), wall(['swift']));
		turn(b);
		is(b.me.boosts.spd, 1, 'Sp. Def rises');
	},
	oricorio() {
		stats('Oricorio', { spa: 1.25, spe: 1.25 });
		for (const forme of ['Pom-Pom', 'Pa\'u', 'Sensu']) {
			const { me } = battle(mon(`Oricorio-${forme}`, 'Oricorio Crest', ['splash'], PLAIN), wall());
			near(me.getStat('spe'), me.storedStats.spe * 1.25, forme);
		}
	},
	pangoro() {
		stats('Pangoro', { def: 1.3, spd: 1.3 });
		has('Pangoro', 'darkaura');
		stronger('Pangoro', 'crunch', 1.33);
	},
	phione() {
		stats('Phione', { def: 1.5, spd: 1.5 });
		heals('Phione', 16);
	},
	plusle() {
		stronger('Plusle', 'bodyslam', 1.33);
		stronger('Plusle', 'swift', 1);
		plus('Plusle');
	},
	probopass() {
		has('Probopass', 'levitate');
		const b = battle(mon('Probopass', 'Probopass Crest', ['thunderbolt'], PLAIN), wall(['earthquake']));
		const { hp } = b.foe;
		turn(b);
		is(b.dealt.filter(hit => hit.by === 'p2').length, 0, 'floats over Earthquake');
		is(b.dealt.map(hit => hit.type), ['Electric', 'Steel', 'Rock', 'Electric'], 'and three more hits');
		is(hp - b.foe.hp, total(b.dealt), 'that all hurt');
		near(b.dealt[0].damage, hits('Probopass', 'thunderbolt')[1][0].damage * 1.5, 'STAB on Electric');
		const c = battle(mon('Probopass', 'Probopass Crest', ['flashcannon'], PLAIN), mon('Golem', '', ['splash'], PLAIN));
		turn(c);
		is(c.dealt.length, 3, 'no Electric hit on a Ground type');
	},
	raikou() {
		stronger('Raikou', 'thunderbolt', 1.3);
		stronger('Raikou', 'surf', 1.5);
		stronger('Raikou', 'flamethrower', 0.5);
		const b = battle(mon('Raikou', 'Raikou Crest', ['thunder', 'splash'], PLAIN), wall(['spore']));
		is(b.me.effectiveWeather(), 'raindance', 'rain, to it');
		is(b.foe.effectiveWeather(), '', 'and to nobody else');
		turn(b, 'move 2');
		ok(!b.me.status, 'cannot fall asleep');
		const c = battle([mon('Raikou', 'Raikou Crest'), mon('Kingdra', '', ['splash'], { ability: 'Swift Swim' })], [wall(), wall()], { doubles: true });
		is(c.p1.active[1].getStat('spe'), 2 * c.p1.active[1].storedStats.spe, 'Swift Swim for its partner');
	},
	rampardos() {
		has('Rampardos', 'rockhead');
		const b = battle(mon('Rampardos', 'Rampardos Crest', ['splash'], PLAIN), mon('Lucario', '', ['closecombat'], { ...PLAIN, evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 } }));
		b.me.sethp(50);
		turn(b);
		is(b.me.hp, 1, 'left at 1 HP');
		turn(b);
		ok(b.me.fainted, 'once');
	},
	relicanth() {
		stats('Relicanth', { atk: 1.25, spa: 1.25, spd: 1.25 });
		const b = battle([mon('Relicanth', 'Relicanth Crest', ['splash'], PLAIN), mon('Pikachu')], wall());
		turn(b);
		turn(b);
		near(b.me.getStat('atk'), b.me.storedStats.atk * 1.45, 'after two turns');
		for (let i = 0; i < 12; i++) turn(b);
		near(b.me.getStat('spa'), b.me.storedStats.spa * 2.25, 'at most');
	},
	reuniclus() {
		const plain = battle(mon('Reuniclus', '', ['splash'], PLAIN), wall()).me.storedStats;
		const b = battle(mon('Reuniclus', 'Reuniclus Crest', ['psychic', 'drainpunch'], PLAIN), wall());
		const spa = Math.floor(plain.spa * 1.25);
		is([b.me.getTypes().join(), b.me.getStat('spa'), b.me.getStat('atk')], ['Psychic', spa, plain.atk], 'Psychic');
		turn(b, 'move 2');
		is([b.me.getTypes().join(), b.me.getStat('spa'), b.me.getStat('atk')], ['Fighting', plain.atk, spa], 'Fighting, swapped');
		turn(b);
		is([b.me.getTypes().join(), b.me.getStat('spa'), b.me.getStat('atk')], ['Psychic', spa, plain.atk], 'and back');
	},
	samurott() {
		stronger('Samurott', 'aurasphere', 1.5);
		takes('Samurott', 'crunch', 0.5);
		takes('Samurott', 'psychic', 1);
		const b = battle(mon('Samurott', 'Samurott Crest', ['sacredsword'], PLAIN), wall());
		turn(b);
		ok(b.dealt[0].crit, 'slicing moves are critical hits');
		ok(b.p2.sideConditions['spikes'], 'Sacred Sword sets Spikes');
	},
	sawsbuck() {
		for (const [forme, type] of [['', 'Water'], ['-Summer', 'Fire'], ['-Autumn', 'Ground'], ['-Winter', 'Ice']]) {
			const use = item => { const b = battle(mon(`Sawsbuck${forme}`, item, ['bodyslam'], PLAIN), wall()); const types = b.me.getTypes().join(); turn(b); return [types, b.dealt[0].type, b.dealt[0].damage]; };
			const [types, moves, damage] = use('Sawsbuck Crest');
			is([types, moves], [`${type},Grass`, type], `Sawsbuck${forme}`);
			near(damage / use('')[2], 1.25, 'with 1.25x power');
		}
	},
	seviper() {
		stats('Seviper', { spe: 1.5 });
		stronger('Seviper', 'crunch', 1.5);
		stronger('Seviper', 'crunch', 1.25, { before: b => b.foe.sethp(Math.floor(b.foe.maxhp / 2)) });
	},
	shiinotic() {
		stats('Shiinotic', { spd: 1.3 });
		stronger('Shiinotic', 'sludgebomb', 1.5);
		takes('Shiinotic', 'closecombat', 0.5);
		const b = battle(mon('Shiinotic', 'Shiinotic Crest', ['splash', 'gigadrain'], PLAIN), wall());
		b.foe.setStatus('par');
		b.me.sethp(50);
		const { hp } = b.foe;
		turn(b);
		const drained = Math.floor(b.foe.maxhp / 16);
		is([hp - b.foe.hp, b.me.hp], [drained, 50 + Math.floor(drained * 1.5)], 'drains a paralysed foe');
		b.foe.cureStatus();
		b.me.sethp(50);
		turn(b, 'move 2');
		near(b.me.hp - 50, b.dealt[0].damage * 0.75, 'Giga Drain heals 1.5x', 0.05);
	},
	silvally() {
		const abilities = { Water: 'waterabsorb', Dragon: 'multiscale', Ghost: 'mummy', Normal: 'scrappy', Steel: 'heatproof', Fairy: 'dazzling' };
		for (const [type, ability] of Object.entries(abilities)) {
			const b = battle(mon(type === 'Normal' ? 'Silvally' : `Silvally-${type}`, 'Silvally Crest', ['multiattack'], { ability: 'RKS System' }), wall(), { lucky: false });
			is([b.me.getTypes().join(), b.me.hasAbility(ability), b.me.hasAbility('rkssystem')], [type, true, true], type);
			if (type === 'Ghost') continue;
			turn(b);
			is(b.dealt[0].type, type, `${type} Multi-Attack`);
		}
		const b = battle(mon('Silvally-Fire', 'Silvally Crest', ['multiattack'], { ability: 'RKS System' }), wall());
		b.random = () => 0;
		turn(b);
		is(b.foe.status, 'par', 'Multi-Attack can paralyse');
		const legal = (species, item, format = FORMAT) => TeamValidator.get(format).validateTeam([{ ...mon(species, item, ['multiattack'], { ability: 'RKS System' }), evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 } }]);
		is(legal('Silvally-Fire', 'Silvally Crest'), null, 'Silvally-Fire may hold it');
		is(legal('Silvally-Fire', 'Fire Memory'), null, 'or its Memory');
		ok(legal('Silvally-Fire', 'Leftovers'), 'and nothing else');
		ok(legal('Silvally-Fire', 'Silvally Crest', 'gen9nationaldex'), 'not in National Dex');
	},
	simisage() { simi('Simisage', 'flamethrower', 'Fire', 'icebeam', null); },
	simisear() { simi('Simisear', 'surf', 'Water', 'icebeam', 'flamethrower'); },
	simipour() { simi('Simipour', 'energyball', 'Grass', 'earthquake', 'surf'); },
	skuntank() {
		stats('Skuntank', { atk: 1.2, spa: 1.2 });
		drinks('Skuntank', 'earthquake');
	},
	spiritomb() {
		stronger('Spiritomb', 'darkpulse', 1.4, { foe: [wall(), mon('Pikachu'), mon('Raichu')], before: b => { for (const p of b.p2.pokemon.slice(1)) p.faint(); b.faintMessages(); } });
		const b = battle([mon('Spiritomb', 'Spiritomb Crest', ['splash'], PLAIN), mon('Pikachu'), mon('Raichu'), mon('Eevee')], wall());
		for (const p of b.p1.pokemon.slice(1, 3)) p.faint();
		b.faintMessages();
		b.me.sethp(100);
		turn(b);
		is(b.me.hp, 100 + Math.floor(b.me.maxhp / 16), 'heals 2/32 with two fallen');
	},
	stantler() {
		stats('Stantler', { atk: 1.5 });
		const b = battle(mon('Wyrdeer', 'Stantler Crest', ['hypnosis'], PLAIN), wall());
		near(b.me.getStat('atk'), b.me.storedStats.atk * 1.5, 'Wyrdeer too');
		is(b.runEvent('ModifyAccuracy', b.foe, b.me, b.dex.getActiveMove('hypnosis'), 60), 90, 'accuracy');
	},
	suicune() {
		heals('Suicune', 16);
		const b = battle(mon('Suicune', 'Suicune Crest', ['bodyslam'], PLAIN), wall());
		is(b.p1.sideConditions['tailwind'].duration, 1, 'Tailwind for a turn');
		turn(b);
		ok(!b.p1.sideConditions['tailwind'], 'then it is over');
		const { damage } = b.dealt[0];
		b.me.sethp(100);
		b.me.setStatus('brn');
		turn(b);
		ok(Math.abs(b.dealt[0].damage - damage) <= 1, 'a burn does not weaken it');
		is(b.me.hp, 100 + Math.floor(b.me.maxhp / 16), 'or hurt it');
		b.me.cureStatus();
		b.me.setStatus('slp');
		turn(b);
		ok(b.me.status === 'slp' && b.dealt.length === 1, 'it attacks asleep');
		b.me.cureStatus();
		b.me.setStatus('par');
		is(b.me.getStat('spe'), b.me.storedStats.spe, 'and is as fast paralysed');
	},
	sunflora() {
		heals('Sunflora', 10);
		stronger('Sunflora', 'weatherball', 1.5 * 2);
		stronger('Sunflora', 'surf', 0.5);
		const b = battle(mon('Sunflora', 'Sunflora Crest', ['solarbeam'], { ability: 'Chlorophyll' }), wall());
		is(b.me.getStat('spe'), 2 * b.me.storedStats.spe, 'Chlorophyll');
		turn(b);
		is(b.dealt.length, 1, 'Solar Beam at once');
	},
	swalot() {
		const b = battle(mon('Swalot', 'Swalot Crest', ['bodyslam', 'belch', 'splash'], PLAIN), wall());
		turn(b);
		is(b.me.volatiles['stockpile'].layers, 1, 'an attack adds a Stockpile');
		turn(b, 'move 3');
		is(b.me.volatiles['stockpile'].layers, 1, 'Splash does not');
		turn(b, 'move 2');
		is(b.dealt.map(hit => hit.id), ['belch', 'spitup'], 'Belch, then Spit Up');
		ok(!b.me.volatiles['stockpile'] && b.me.boosts.def === 0, 'which uses it up');
	},
	thievul() {
		const b = battle(mon('Thievul', 'Thievul Crest', ['splash'], PLAIN), wall());
		is([b.me.boosts.spa, b.foe.boosts.spa], [1, -1], 'Sp. Atk taken');
	},
	torterra() {
		takes('Torterra', 'icebeam', 0.25 / 4);
		takes('Torterra', 'rockslide', 4);
		takes('Torterra', 'swift', 1);
		const b = battle(mon('Torterra', 'Torterra Crest', ['bodyslam'], PLAIN), wall(['thunderbolt']));
		b.me.sethp(100);
		turn(b);
		is(b.dealt.length, 1, 'still immune to Electric');
		is(b.me.hp, 100 + Math.floor(b.dealt[0].damage / 8), 'heals by an eighth');
	},
	typhlosion() {
		has('Typhlosion', 'turboblaze');
		const { me } = battle(mon('Typhlosion', '', ['splash'], PLAIN), wall());
		const factor = me.getStat('spa') / me.getStat('atk');
		stronger('Typhlosion', 'earthquake', factor);
		const [with_, [once]] = hits('Typhlosion', 'firepunch');
		near(with_[0].damage, once.damage * factor, 'its Sp. Atk');
		is(with_.length, 2, 'a second hit');
		near(with_[1].damage, with_[0].damage * 0.3, 'at 0.3x', 0.05);
	},
	vespiquen() {
		stats('Vespiquen', { atk: 1.5, spa: 1.5 });
		const b = battle(mon('Vespiquen', 'Vespiquen Crest', ['attackorder', 'defendorder', 'splash'], PLAIN), wall());
		turn(b);
		ok(b.foe.volatiles['partiallytrapped'], 'Attack Order traps');
		b.me.sethp(100);
		turn(b, 'move 2');
		is([b.me.hp, b.me.getStat('atk')], [100 + Math.floor(b.me.maxhp / 16), b.me.storedStats.atk], 'on guard: heals, no more attack');
		is(b.me.getStat('def', true), Math.floor(b.me.storedStats.def * 1.5), 'but defense');
		turn(b, 'move 3');
		is(b.me.getStat('def', true), Math.floor(b.me.storedStats.def * 1.5), 'still on guard');
		turn(b);
		is(b.me.getStat('def', true), b.me.storedStats.def, 'until it attacks');
	},
	whiscash() {
		stats('Whiscash', { def: 1.2, spd: 1.2 });
		drinks('Whiscash', 'energyball');
	},
	zangoose() {
		const b = battle(mon('Zangoose', 'Zangoose Crest', ['splash'], PLAIN), wall());
		is(b.me.status, 'tox', 'badly poisoned');
		b.me.sethp(100);
		turn(b);
		is(b.me.hp, 100 + Math.floor(b.me.maxhp / 8), 'and healed by it');
	},
	zoroark() { disguise('Zoroark'); disguise('Zoroark-Hisui', 'Zoroark Crest'); },
	zorua() {
		disguise('Zorua');
		for (const [small, big] of [['Zorua', 'Zoroark'], ['Zorua-Hisui', 'Zoroark-Hisui']]) {
			const { me } = battle(mon(small, 'Zorua Crest', ['splash'], PLAIN), wall());
			const grown = battle(mon(big, '', ['splash'], PLAIN), wall()).me;
			is([me.maxhp, me.hp, { ...me.storedStats }], [grown.maxhp, grown.maxhp, { ...grown.storedStats }], `${small} has ${big}'s stats`);
		}
	},
};
/** The ability of its name stays as it is: off without a partner that has one. */
const plus = species => {
	const b = battle(mon(species, crest(species)), wall());
	is(b.me.getStat('spa'), b.me.storedStats.spa, `${b.me.ability} is not switched on`);
};
const simi = (species, stab, type, weak, both) => {
	stats(species, { atk: 1.3, spa: 1.3 });
	stronger(species, stab, 1.3 * 1.5);
	const [[normal]] = hits(species, 'bodyslam');
	is(normal.type, type, `Normal moves are ${type}`);
	const plain = move => { const b = battle(mon(species, '', ['splash'], PLAIN), wall([move])); turn(b); return b.dealt[0].mod; };
	const mine = move => { const b = battle(mon(species, crest(species), ['splash'], PLAIN), wall([move])); turn(b); return b.dealt[0].mod; };
	for (const move of ['flamethrower', 'surf', 'energyball', 'icebeam', 'earthquake', 'rockslide', 'bugbuzz', 'ironhead', 'thunderbolt', 'moonblast']) {
		is(mine(move), plain(move) - (dex.getEffectiveness(dex.moves.get(move).type, type) < 0 ? 1 : 0), `${move}: resisted as ${type}, never weaker`);
	}
};
const drinks = (species, move) => {
	const b = battle(mon(species, crest(species), ['splash'], PLAIN), wall([move]));
	turn(b);
	is([b.dealt.length, b.me.hp === b.me.maxhp, b.me.boosts.atk], [0, true, 1], `${move} raises its Attack`);
};
const disguise = (species, item = crest(species)) => {
	const team = [mon(species, item, ['surf', 'splash'], { ability: 'Illusion' }), mon('Vaporeon', '', ['splash'], { ability: 'Water Absorb' })];
	const b = battle(team, wall(['crunch']));
	ok(b.me.illusion && b.me.hasAbility('waterabsorb') && b.me.hasAbility('illusion'), `${species}: Water Absorb from Vaporeon`);
	ok(!b.log.join('\n').includes(`Crest`), 'and nothing gives it away');
	turn(b);
	ok(!b.me.illusion && b.me.hasAbility('waterabsorb'), 'also after the disguise is gone');
	const c = battle([{ ...team[0], item: '' }, team[1]], wall());
	turn(c);
	const spa = x => x.me.storedStats.spa;
	near(b.dealt.find(hit => hit.by === 'p1').damage / c.dealt[0].damage, 1.5 * spa(b) / spa(c), 'with STAB on Water', 0.05);
};

is(Object.keys(TESTS).sort(), Object.keys(CRESTS).sort(), 'every Crest has a test');
const failed = [];
for (const key of Object.keys(CRESTS)) {
	now = key;
	try {
		TESTS[key]();
	} catch (e) {
		failed.push(`${key}: ${e.message.split('\n').slice(0, 12).join(' ')}${e.name === 'AssertionError' ? '' : ` ${e.stack.split('\n')[1]}`}`);
	}
}
for (const line of failed) console.log(`  FAILED ${line}`);
console.log(`  ${Object.keys(CRESTS).length - failed.length} of ${Object.keys(CRESTS).length} Crests do what they say`);

// ---- What they all have in common.
{
	now = 'all';
	for (const key of Object.keys(CRESTS)) {
		const item = dex.items.get(`${key}crest`);
		for (const name of item.itemUser) {
			const b = battle(mon(name, item.name, ['splash'], PLAIN), wall(['knockoff', 'trick', 'splash']));
			ok(b.me.volatiles[item.id], `${name} has its Crest on`);
			turn(b);
			turn(b, 'move 1', 'move 2');
			ok(b.me.fainted || b.me.item === item.id, `${item.name} cannot be taken from ${name}`);
		}
		const other = battle(mon('Ditto', item.name, ['splash'], PLAIN), wall(['knockoff']));
		ok(!other.me.volatiles[item.id] && !Object.keys(other.me.volatiles).length, `${item.name} does nothing for Ditto`);
		turn(other);
		is(other.me.item, '', 'and can be knocked off');
		ok(!Dex.items.get(item.id).exists && !Dex.mod('gen9rp').items.get(item.id).exists && !Dex.mod('gen9').items.get(item.id).exists, `${item.name} is in no other format`);
	}
	const b = battle(mon('Ditto', '', ['transform'], { ability: 'Imposter' }), mon('Infernape', 'Infernape Crest', ['splash'], PLAIN));
	is([b.me.storedStats.def, !!b.me.volatiles['infernapecrest']], [b.foe.storedStats.def, true], 'a Ditto copies the Crest');
	const left = battle([mon('Ariados', 'Ariados Crest', ['batonpass'], PLAIN), mon('Pikachu')], wall());
	turn(left, 'switch 2');
	ok(!left.p1.active[0].volatiles['ariadoscrest'], 'it is not handed on');
	turn(left, 'switch 2');
	ok(left.p1.active[0].volatiles['ariadoscrest'], 'and back with its Pokemon');
	const check = format => TeamValidator.get(format).validateTeam([{ ...mon('Ariados', 'Ariados Crest', ['poisonjab'], { ability: 'Insomnia' }), evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 } }]);
	is(check(FORMAT), null, 'legal in Everything');
	for (const format of ['gen9nationaldex', 'gen9ou', 'gen9rpou', 'gen9customgame']) if (Dex.formats.get(format).exists) ok(check(format), `not in ${format}`);
	const own = dex.species.get('Ampharos-Aevian');
	const moves = Object.keys(dex.species.getLearnsetData(own.id).learnset).slice(0, 4);
	is(TeamValidator.get(GAME).validateTeam([{ ...mon(own.name, 'Aevian Ampharos Crest', moves), evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 } }]), null, 'Ampharos-Aevian has its own in its game\'s format');
}

// ---- Whole battles, every holder in some, with random moves of its own.
{
	now = 'random battles';
	const { PRNG } = require('pokemon-showdown');
	const prng = new PRNG([5, 6, 7, 8]);
	const holders = Object.keys(CRESTS).flatMap(key => dex.items.get(`${key}crest`).itemUser.map(name => [name, dex.items.get(`${key}crest`).name]));
	const learns = name => {
		let s = dex.species.get(name);
		while (!dex.species.getLearnsetData(s.id).learnset) s = dex.species.get(s.changesFrom || s.baseSpecies);
		return Object.keys(dex.species.getLearnsetData(s.id).learnset).filter(id => !dex.moves.get(id).isNonstandard || dex.moves.get(id).isNonstandard === 'Past');
	};
	const some = moves => { prng.shuffle(moves); return moves.slice(0, 4); };
	let turns = 0;
	let count = 0;
	for (const doubles of [false, true]) {
		prng.shuffle(holders);
		for (let i = 0; i < holders.length; i += 12) {
			const pick = [...holders.slice(i, i + 12), ...holders.slice(0, 12)].slice(0, 12);
			const team = list => list.map(([name, item]) => {
				const s = dex.species.get(name);
				return mon(name, item, some(learns(name)), { ability: prng.sample(Object.values(s.abilities)) });
			});
			const format = doubles ? Object.assign(Object.create(Dex.formats.get(FORMAT)), { gameType: 'doubles' }) : Dex.formats.get(FORMAT);
			const b = new Battle({ format, formatid: format.id, seed: [i, 2, 3, doubles ? 5 : 4] });
			b.setPlayer('p1', { team: team(pick.slice(0, 6)) });
			b.setPlayer('p2', { team: team(pick.slice(6)) });
			while (!b.ended && b.turn < 150) {
				for (const side of b.sides) {
					if (side.isChoiceDone() || !side.activeRequest || side.activeRequest.wait) continue;
					for (let tries = 0; !side.isChoiceDone(); tries++) {
						const active = side.activeRequest.active;
						const words = active && tries < 20 ? side.active.map(p => (!p || p.fainted ? 'pass' : prng.randomChance(1, 6) ? `switch ${prng.random(2, 7)}` : `move ${prng.random(1, 5)}${doubles && tries < 10 ? ` ${prng.sample(['1', '2', ''])}` : ''}`)).join(', ') : 'default';
						side.choose(words);
						if (tries > 25) throw new Error(`no choice for ${side.id}: ${side.choice.error}`);
					}
				}
				b.commitChoices();
			}
			ok(b.ended || b.turn >= 150, 'plays on to its end');
			ok(!b.log.some(line => /NaN|undefined|\[object/.test(line)), `a clean log: ${b.log.find(line => /NaN|undefined|\[object/.test(line))}`);
			for (const p of b.getAllPokemon()) ok(Number.isInteger(p.hp) && p.hp >= 0 && p.hp <= p.maxhp, `${p.name}: ${p.hp} of ${p.maxhp}`);
			turns += b.turn;
			count++;
		}
	}
	console.log(`  ${count} random battles with nothing but Crests, ${turns} turns`);
}

console.log(`${failed.length ? 'FAIL' : 'ok'}: ${n} passed`);
if (failed.length) process.exitCode = 1;
