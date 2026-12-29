'use strict';
/**
 * Pokémon Xenoverse (data/velvet/partner-xenoverse.js): every move, ability and ring of its Pokemon doing
 * in a battle what its text says, the forms that change, the Sound type, and who may play where.
 *
 *   node test/partner-xenoverse.test.js
 */

const kit = require('./partner-kit');
const { Dex, TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use, total } = kit;
const { Teams } = require('pokemon-showdown');
const GAME = 'gen9partnerxenoverse';
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const { MOVES, ABILITIES, STONES, items } = require('pokemon-showdown/dist/data/velvet/partner-xenoverse.js');

const me = (moves, extra = {}) => mon('Mew', '', moves, { ...PLAIN, ...extra });
const target = (moves = ['splash'], extra = {}) => mon('Slowbro', '', moves, { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 }, ...extra });
const hit = (move, options = {}, foe = target()) => {
	const out = use(me([move]), move, foe, options);
	ok(out.hits.length > 0 && out.damage > 0, 'it hits');
	return out;
};
const stages = (b, side, want, what) => is(Object.fromEntries(Object.entries(b[side].boosts).filter(([, n]) => n)), want, what);
const given = log => (/\|-status\|p2a: Slowbro\|(\w+)/.exec(log) || ['', ''])[1];
const status = (move, what) => is([given(hit(move, { lucky: true }).log), given(hit(move).log)], [what, ''], what);
const plain = move => {
	const out = hit(move, { lucky: true });
	is([out.b.foe.status, out.b.me.hp], ['', out.b.me.maxhp], 'no status, and nothing lost');
	for (const side of ['me', 'foe']) stages(out.b, side, {}, 'no stat moves');
};
const numbers = (move, type, category, basePower, accuracy, pp) => {
	const m = dex.moves.get(move);
	is([m.type, m.category, m.basePower, m.accuracy, m.pp], [type, category, basePower, accuracy, pp], 'its numbers');
};
const spread = (move, who) => {
	const b = battle([me([move]), me(['splash'])], [target(), target()], { doubles: true });
	turn(b, 'move 1, move 1', 'move 1, move 1');
	is([...b.p1.active, ...b.p2.active].map(p => b.dealt.some(h => h.to === p)), who, 'whom it hits');
};
const ALL = [false, true, true, true];
const FOES = [false, false, true, true];
const sound = move => is(use(me([move]), move, target(['splash'], { ability: 'Soundproof' })).hits.length, 0, 'Soundproof stops it');
/** Goes before a faster one's move of one priority less. */
const priority = (move, before) => {
	const b = battle(mon('Shuckle', '', [move], PLAIN), mon('Ninjask', '', [before], PLAIN));
	turn(b);
	const first = b.log.find(line => line.startsWith('|move|'));
	ok(first.startsWith('|move|p1a'), `before ${before}`);
};
const drains = move => {
	const b = battle(me([move]), target());
	b.me.sethp(100);
	turn(b);
	ok(Math.abs(b.me.hp - 100 - total(b.dealt) / 2) <= 1, 'half of the damage back');
};
/** Half from its types for the side, for five turns; a crit too; and it stays through Defog and Brick Break. */
const shield = (move, types) => {
	const foe = moves => mon('Mew', '', moves, PLAIN);
	const by = { Dragon: 'dragonclaw', Fighting: 'closecombat', Dark: 'crunch', Bug: 'xscissor', Flying: 'airslash', Water: 'surf', Fairy: 'moonblast', Electric: 'thunderbolt', Fire: 'flamethrower', Grass: 'energyball', Normal: 'return', Psychic: 'psyshock' };
	for (const [type, id] of Object.entries(by)) {
		const damage = up => {
			const b = battle(me([move, 'splash'], { evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 } }), foe(['splash', id]));
			turn(b, up ? 'move 1' : 'move 2', 'move 1');
			turn(b, 'move 2', 'move 2');
			return total(b.dealt);
		};
		near(damage(true) / damage(false), types.includes(type) ? 0.5 : 1, type, 0.04);
	}
	const b = battle([me([move, 'splash'], { evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 252 } }), me(['splash'])], foe(['splash', 'defog', 'brickbreak']));
	const up = () => !!b.p1.sideConditions[move];
	turn(b);
	ok(up(), 'up');
	turn(b, 'move 2', 'move 2');
	turn(b, 'switch 2', 'move 3');
	ok(up(), 'Defog, Brick Break and a switch do not end it');
	turn(b);
	ok(up(), 'four turns in');
	turn(b);
	ok(!up(), 'over after five');
};
/** Lowers the higher of two stats of who comes in. */
const hazard = (move, high, low) => {
	const come = (species, extra = {}, item = '') => {
		const b = battle(me([move]), [target(), mon(species, item, ['splash'], { ...PLAIN, ...extra })]);
		turn(b);
		turn(b, 'move 1', 'switch 2');
		return b.p2.active[0].boosts;
	};
	const only = boosts => Object.fromEntries(Object.entries(boosts).filter(([, n]) => n));
	is(only(come(high[0])), { [high[1]]: -1 }, high[0]);
	is(only(come(low[0])), { [low[1]]: -1 }, low[0]);
	is(Object.values(only(come('Mew'))), [-1], 'one of them where they are even');
	is(only(come('Corviknight')), {}, 'not a Flying type');
	is(only(come(high[0], { ability: 'Levitate' })), {}, 'nor one that floats');
	is(only(come(high[0], { ability: 'Magic Guard' })), {}, 'nor Magic Guard');
	is(only(come(high[0], {}, 'Heavy-Duty Boots')), {}, 'nor Heavy-Duty Boots');
	for (const [spin, by] of [['rapidspin', 'p2'], ['mortalspin', 'p2'], ['defog', 'p2'], ['tidyup', 'p2'], ['defog', 'p1'], ['tidyup', 'p1']]) {
		const b = battle(me([move, 'splash', spin]), me(['splash', spin]));
		turn(b);
		const log = turn(b, by === 'p1' ? 'move 3' : 'move 2', by === 'p2' ? 'move 2' : 'move 1');
		ok(!b.p2.sideConditions[move] && log.includes(`|-sideend|p2: p2|${dex.moves.get(move).name}`) || !b.p2.sideConditions[move] && /\|-sideend\|p2/.test(log), `${spin} by ${by} clears it`);
	}
	const again = battle(me([move]), target());
	turn(again);
	ok(turn(again).includes('|-fail|'), 'not twice');
	const back = battle(me([move]), target(['splash'], { ability: 'Magic Bounce' }));
	turn(back);
	ok(back.p1.sideConditions[move] && !back.p2.sideConditions[move], 'Magic Bounce sends it back');
};

const TESTS = {
	acidrain() {
		const b = battle(me(['acidrain', 'splash']), mon('Blissey', '', ['splash'], PLAIN));
		let log = turn(b);
		ok(log.includes('|-weather|AcidRain'), 'the weather');
		near(b.foe.maxhp - b.foe.hp, b.foe.maxhp / 10, 'a tenth', 0.01);
		is(b.me.hp, b.me.maxhp - Math.floor(b.me.maxhp / 10), 'its user too');
		for (let i = 0; i < 3; i++) turn(b, 'move 2');
		log = turn(b, 'move 2');
		ok(log.includes('|-weather|none') && !b.field.weather, 'over after five turns');
		for (const [species, extra] of [['Vaporeon', PLAIN], ['Muk', PLAIN], ['Blissey', { ability: 'Magic Guard' }]]) {
			const d = battle(me(['acidrain']), mon(species, '', ['splash'], extra));
			turn(d);
			is(d.foe.hp, d.foe.maxhp, `spares ${species}`);
		}
	},
	astrallance() { ok(hit('astrallance').hits[0].crit, 'a critical hit'); is(use(me(['astrallance']), 'astrallance', target(['splash'], { ability: 'Shell Armor' })).hits[0].crit, false, 'but for Shell Armor'); },
	babble() { numbers('babble', 'Sound', 'Special', 45, 100, 25); plain('babble'); sound('babble'); },
	benevolence() {
		const heals = (moves, boosted, item = '') => {
			const b = battle([me(['benevolence', 'splash']), mon('Blissey', item, moves, { ...PLAIN })], [target(), target()], { doubles: true });
			const ally = b.p1.active[1];
			turn(b, `move ${boosted ? 1 : 2}${boosted ? ' -2' : ''}, move 1`, 'move 1, move 1');
			ally.sethp(100);
			turn(b, 'move 2, move 2 1'.replace(' 1', dex.moves.get(moves[1]).target === 'normal' ? ' 1' : ''), 'move 1, move 1');
			return ally.hp - 100;
		};
		near(heals(['splash', 'softboiled'], true) / heals(['splash', 'softboiled'], false), 1.5, 'Soft-Boiled');
		near(heals(['splash', 'gigadrain'], true) / heals(['splash', 'gigadrain'], false), 1.5, 'Giga Drain', 0.05);
		near(heals(['splash', 'aquaring'], true) / heals(['splash', 'aquaring'], false), 1.5, 'Aqua Ring', 0.05);
		is(heals(['splash', 'splash'], true, 'Leftovers'), heals(['splash', 'splash'], false, 'Leftovers'), 'not Leftovers');
		const b = battle([me(['benevolence', 'splash']), me(['splash'])], [target(), target()], { doubles: true });
		turn(b, 'move 1 -2, move 1', 'move 1, move 1');
		for (let i = 0; i < 4; i++) turn(b, 'move 2, move 1', 'move 1, move 1');
		ok(b.p1.active[1].volatiles.benevolence, 'five turns in');
		ok(turn(b, 'move 2, move 1', 'move 1, move 1').includes('|-end|p1b: Mew|move: Benevolence') && !b.p1.active[1].volatiles.benevolence, 'over after six');
		const alone = battle(me(['benevolence']), target());
		turn(alone);
		ok(!alone.me.volatiles.benevolence, 'nothing without an ally');
	},
	bluenote() { const b = battle(me(['bluenote']), target()); turn(b); is(given(b.log.join('\n')), 'slp', 'asleep'); const c = battle(me(['bluenote']), target(['splash'], { ability: 'Soundproof' })); turn(c); is(c.foe.status, '', 'but for Soundproof'); },
	boomburstx() { plain('boomburstx'); sound('boomburstx'); spread('boomburstx', ALL); },
	cheering() {
		numbers('cheering', 'Sound', 'Status', 0, true, 10);
		// The slowest of all moves second, right after its cheerleader.
		const order = moves => {
			const b = battle([me(['cheering', 'splash']), mon('Shuckle', '', moves, PLAIN)], [mon('Ninjask', '', ['quickattack'], PLAIN), mon('Regieleki', '', ['extremespeed'], PLAIN)], { doubles: true });
			const log = turn(b, `move 1 -2, move 1 1`, 'move 1 1, move 1 1');
			return log.split('\n').filter(line => line.startsWith('|move|')).map(line => line.slice(6, 9));
		};
		is(order(['tackle']), ['p1a', 'p2b', 'p1b', 'p2a'], 'Tackle at +2: with Extreme Speed, before Quick Attack');
		const late = battle([mon('Shuckle', '', ['cheering'], PLAIN), me(['protect'])], [target(), target()], { doubles: true });
		ok(late.p1.active[1] && turn(late, 'move 1 -2, move 1', 'move 1, move 1') && !late.p1.active[1].volatiles.cheering, 'one turn only');
		const alone = battle(me(['cheering']), target());
		turn(alone);
		ok(!alone.me.volatiles.cheering, 'nothing without an ally');
	},
	creamwhip() { stages(hit('creamwhip').b, 'foe', { spe: -1 }, 'Speed -1'); spread('creamwhip', ALL); },
	darkeningbolt() { stages(hit('darkeningbolt', { lucky: true }).b, 'foe', { def: -1 }, 'Defense -1'); stages(hit('darkeningbolt').b, 'foe', {}, 'by chance'); },
	discofever() { const b = battle(me(['discofever']), target()); turn(b); ok(b.foe.volatiles.confusion, 'confused'); },
	dragonendurance() { shield('dragonendurance', ['Electric', 'Fire', 'Grass', 'Water']); },
	dragonpledge() { plain('dragonpledge'); spread('dragonpledge', FOES); },
	electroswing() {
		const b = battle(me(['electroswing']), target()); turn(b); is(b.foe.status, 'par', 'paralyzed');
		const c = battle(me(['electroswing']), mon('Raichu', '', ['splash'], PLAIN)); turn(c); is(c.foe.status, '', 'not an Electric type');
	},
	fairypledge() { plain('fairypledge'); spread('fairypledge', FOES); },
	feralclutch() { const { b } = hit('feralclutch'); ok(b.foe.volatiles.partiallytrapped, 'trapped'); near(b.foe.maxhp - b.foe.hp - total(b.dealt), b.foe.maxhp / 8, 'an eighth'); },
	firekunai() { ok(hit('firekunai').hits[0].crit, 'a critical hit'); priority('firekunai', 'tackle'); },
	flavortest() {
		drains('flavortest');
		is(['Garchomp', 'Slowbro', 'Metagross', 'Landorus'].map(name => use(me(['flavortest']), 'flavortest', mon(name, '', ['splash'], PLAIN)).hits[0].mod), [3, -1, -2, 2], 'Fairy and Ice together');
	},
	hawthorns() {
		const heals = (species, extra = PLAIN) => {
			const b = battle(mon(species, '', ['hawthorns', 'splash'], extra), target());
			turn(b);
			b.me.sethp(50);
			turn(b, 'move 2');
			return (b.me.hp - 50) / Math.floor(b.me.maxhp / 16);
		};
		is([heals('Mew'), heals('Corviknight'), heals('Mew', { ability: 'Levitate' })], [1, 0, 0], 'a sixteenth, on the ground');
		const b = battle([me(['hawthorns', 'splash']), me(['splash'])], me(['splash', 'defog']));
		turn(b);
		ok(turn(b).includes('|-fail|'), 'not twice');
		for (let i = 0; i < 6; i++) turn(b, i ? 'move 1' : 'switch 2', 'move 2');
		b.p1.active[0].sethp(50);
		turn(b);
		ok(b.p1.sideConditions.hawthorns && b.p1.active[0].hp > 50, 'for good');
	},
	hiss() { const b = battle(me(['hiss']), target()); turn(b); stages(b, 'foe', { spd: -2 }, 'Sp. Def -2'); },
	hotchilipepper() { numbers('hotchilipepper', 'Grass', 'Physical', 80, 100, 15); status('hotchilipepper', 'brn'); },
	hypervoicex() { plain('hypervoicex'); sound('hypervoicex'); spread('hypervoicex', FOES); },
	jetstrike() { priority('jetstrike', 'extremespeed'); sound('jetstrike'); },
	magicwall() { shield('magicwall', ['Dragon', 'Fighting', 'Dark', 'Bug']); },
	noiseburst() { const { b } = hit('noiseburst'); ok(b.me.volatiles.mustrecharge && turn(b, 'default').includes('|cant|p1a: Mew|recharge'), 'recharges'); sound('noiseburst'); },
	papercut() {
		numbers('papercut', 'Steel', 'Physical', 30, 90, 20);
		const b = battle(me(['papercut', 'splash']), wall(['softboiled']));
		const first = [0, 1, 2, 3].map(() => { turn(b); return total(b.dealt); });
		near(first[1] / first[0], 2, 'twice', 0.06);
		near(first[2] / first[0], 4, 'four times', 0.08);
		is(first[3], first[2], 'and no more');
		turn(b, 'move 2');
		turn(b);
		is(total(b.dealt), first[0], 'from the start again');
	},
	perfectglare() { const b = battle(me(['perfectglare']), target()); turn(b); is(b.foe.status, 'par', 'paralyzed'); priority('perfectglare', 'tackle'); },
	primalscream() { stages(hit('primalscream').b, 'foe', { atk: -1 }, 'Attack -1'); sound('primalscream'); },
	revup() { stages(hit('revup').b, 'me', { spe: 1 }, 'Speed +1'); },
	scorchedashes() { hazard('scorchedashes', ['Machamp', 'atk'], ['Alakazam', 'spa']); },
	soundbarrier() { shield('soundbarrier', ['Flying', 'Water', 'Fairy']); },
	soundpledge() { plain('soundpledge'); sound('soundpledge'); spread('soundpledge', FOES); },
	starburst() {
		for (const [species, type] of [['Shyleon', 'Fairy'], ['Trishout', 'Sound'], ['Shulong', 'Dragon'], ['Blissey', 'Normal']]) is(use(mon(species, '', [], PLAIN), 'starburst', target()).hits[0].type, type, `${species}'s`);
		// Shuckle has 230 of both defenses: what counts is which attack it was.
		const kind = (evs, foe) => { const b = battle(mon('Mew', '', ['starburst'], { ...PLAIN, evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...evs } }), foe); turn(b); return total(b.dealt); };
		const soft = mon('Blissey', '', ['splash'], PLAIN); // little Defense, much Sp. Def
		ok(kind({ atk: 252 }, soft) > 3 * kind({ spa: 252 }, soft), 'physical with the higher Attack');
		ok(use(me(['starburst']), 'starburst', target(['protect'])).hits.length, 'through Protect');
		near(use(me(['starburst']), 'starburst', target(['splash'], { ability: 'Multiscale' })).damage / hit('starburst').damage, 1, 'ignores Abilities');
	},
	stingfreeze() { numbers('stingfreeze', 'Ice', 'Physical', 60, 100, 15); status('stingfreeze', 'par'); },
	subwoofer() { const cant = lucky => hit('subwoofer', { lucky }).log.includes('|cant|p2a: Slowbro|flinch'); is([cant(true), cant(false)], [true, false], 'flinches by chance'); },
	sugarrush() { const out = hit('sugarrush'); near(out.b.me.maxhp - out.b.me.hp, out.damage / 3, 'a third in recoil', 0.05); },
	thunderstruck() { const { b } = hit('thunderstruck'); ok(b.me.volatiles.mustrecharge, 'recharges'); },
	tidaldragoon() { is(use(me([], { ability: 'Skill Link' }), 'tidaldragoon', target()).hits.length, 5, 'up to five hits'); const n = hit('tidaldragoon').hits.length; ok(n >= 2 && n <= 5, 'two at least'); },
	velvetscales() { hazard('velvetscales', ['Skarmory', 'def'].map(x => (x === 'Skarmory' ? 'Shelgon' : x)), ['Blissey', 'spd']); },
	voidstar() { drains('voidstar'); },
	wilddance() { const { b } = hit('wilddance'); ok(b.me.volatiles.lockedmove, 'locked in'); for (let i = 0; i < 3 && b.me.volatiles.lockedmove; i++) turn(b, 'default'); ok(b.me.volatiles.confusion, 'and confused after'); },
	xtransform() {
		numbers('xtransform', 'Normal', 'Status', 0, true, 10);
		const seen = new Set();
		for (let i = 0; i < 60; i++) {
			const b = battle([mon('Ditto-X', '', ['xtransform']), me(['splash'])], wall(), { seed: [i, 2, 3, 4] });
			const { maxhp } = b.me;
			turn(b);
			const { species } = b.me;
			seen.add(species.name);
			ok(b.me.transformed && species.game === 'xenoverse' && species.name !== 'Ditto-X', `into ${species.name}`);
			is([b.me.maxhp, b.me.ability, b.me.storedStats.atk], [maxhp, 'limber', b.spreadModify(species.baseStats, b.me.set).atk], 'its stats, but HP and Ability are its own');
			is([b.me.getTypes(), b.me.moveSlots.length, b.me.moveSlots.every(m => m.pp <= 5 && dex.moves.get(m.id).exists)], [species.types, 4, true], 'types and four moves of 5 PP');
			const move = b.me.moveSlots.findIndex(m => m.id !== 'belch') + 1;
			turn(b, `move ${move}`);
			if (b.requestState === 'move' && !b.me.volatiles.mustrecharge && !b.me.trapped && !b.me.volatiles.lockedmove) {
				turn(b, 'switch 2');
				const back = b.p1.pokemon.find(p => p.baseSpecies.name === 'Ditto-X');
				is([back.species.name, back.moves], ['Ditto-X', ['xtransform']], 'itself again');
			}
		}
		ok(seen.size > 15, `${seen.size} different ones`);
	},
};
kit.run(TESTS, Object.keys(MOVES), 'moves');

const astro = (species, ability) => () => {
	const b = battle([mon(species, '', ['splash', 'tackle', 'facade'], { ability }), me(['splash'])], wall());
	is([b.me.species.name, b.me.ability], [`${species}-Astro`, Dex.toID(ability)], 'the Astro form as it comes in, with its Ability');
	is(b.me.maxhp, dex.species.get(`${species}-Astro`).baseStats.hp * 2 + 31 + 110, 'and its HP');
	is(b.me.hp, b.me.maxhp, 'all of it');
	turn(b, 'switch 2');
	turn(b, 'switch 2');
	is(b.p1.active[0].species.name, `${species}-Astro`, 'for good');
	const other = battle(mon(species, '', ['splash'], { ability: dex.species.get(species).abilities[0] }), wall());
	is(other.me.species.name, species, 'not with the other Ability');
	const x = battle(mon(`${species}-X`, '', ['splash'], { ability }), wall());
	is(x.me.species.name, `${species}-X`, 'nor another form of it');
	// STAB of 2 for one that does not change.
	const typed = { Shyleon: 'energyball', Trishout: 'flamethrower', Shulong: 'surf' }[species];
	const stab = a => use(mon(`${species}-X`, '', [], { ability: a }), typed, wall()).damage;
	near(stab(ability) / stab('No Ability'), 4 / 3, 'STAB 2', 0.04);
	const none = a => use(mon(`${species}-X`, '', [], { ability: a }), 'shadowball', target()).damage;
	is(none(ability), none('No Ability'), 'nothing for the rest');
};
const ate = type => () => {
	const ability = kit.now;
	const out = use(me([], { ability }), 'hypervoice', wall());
	is(out.hits[0].type, type, 'its type');
	near(out.damage / use(me([]), 'hypervoice', wall()).damage, 1.2, '1.2x', 0.02);
	is(use(me([], { ability }), 'surf', wall()).damage, use(me([]), 'surf', wall()).damage, 'the others as ever');
	is(use(mon('Shyleon', '', [], { ability }), 'starburst', wall()).hits[0].type, 'Fairy', 'Star Burst keeps its own');
};
const AB = {
	cloudburst() {
		const b = battle([mon('Rapidash-X', '', ['splash', 'recover']), me(['splash'])], wall());
		b.me.sethp(Math.floor(b.me.maxhp / 2));
		turn(b);
		is([b.me.species.name, b.me.getTypes(), b.me.hp], ['Rapidash-X-Storm', ['Electric', 'Flying'], Math.floor(b.me.maxhp / 2)], 'at half its HP');
		turn(b, 'move 2');
		is(b.me.species.name, 'Rapidash-X', 'and back');
		b.me.sethp(1);
		turn(b);
		turn(b, 'switch 2');
		is(b.p1.pokemon.find(p => p.baseSpecies.name === 'Rapidash-X').species.name, 'Rapidash-X', 'itself on the bench');
	},
	creamshield() {
		const damage = (ability, part, by = 'No Ability') => {
			const b = battle(me(['aurasphere'], { ability: by }), wall(['splash'], { ability }));
			b.foe.sethp(Math.floor(b.foe.maxhp * part));
			turn(b);
			return total(b.dealt);
		};
		near(damage('creamshield', 1) / damage('No Ability', 1), 0.3, 'at full HP', 0.02);
		near(damage('creamshield', 0.5) / damage('No Ability', 0.5), 0.65, 'at half', 0.02);
		near(damage('creamshield', 1, 'Mold Breaker') / damage('No Ability', 1), 1, 'not against Mold Breaker', 0.01);
	},
	dirtypool() {
		const b = battle(mon('Chimaooze', '', ['splash']), wall());
		is(b.me.species.name, 'Chimaooze-Pooled', 'pooled from the start');
		b.me.sethp(Math.floor(b.me.maxhp / 4));
		turn(b);
		is(b.me.species.name, 'Chimaooze', 'alone at a quarter');
		b.me.sethp(b.me.maxhp);
		turn(b);
		is(b.me.species.name, 'Chimaooze-Pooled', 'and back');
		is(battle(mon('Chimaooze', '', ['splash'], { level: 19 }), wall()).me.species.name, 'Chimaooze', 'not below level 20');
	},
	dragonarmor: astro('Shulong', 'Dragon Armor'),
	dreadspace() {
		const left = ability => { const b = battle(me(['tackle', 'splash']), wall(['splash'], { ability })); turn(b); turn(b, 'move 2'); return b.me.moveSlots.map(m => m.maxpp - m.pp); };
		is([left('dreadspace'), left('No Ability')], [[4, 1], [1, 1]], 'three more PP');
	},
	equalize: ate('Sound'),
	holyguard() {
		const boosts = foe => { const b = battle(me(['splash'], { ability: 'holyguard' }), mon(foe, '', ['splash'], PLAIN)); return [b.me.boosts.def, b.me.boosts.spd]; };
		is([boosts('Machamp'), boosts('Alakazam'), boosts('Mew')], [[1, 0], [0, 1], [1, 0]], 'by the higher attack, Defense if even');
	},
	junglespirit: astro('Shyleon', 'Jungle Spirit'),
	majesticaura() {
		const uses = (move, ability = 'No Ability') => use(me([], { ability }), move, wall(['splash'], { ability: 'majesticaura' }));
		ok(!uses('quickattack').damage && uses('quickattack').log.includes('|cant|p2a: Blissey|ability: Majestic Aura'), 'no priority');
		ok(uses('tackle').damage && uses('quickattack', 'Mold Breaker').damage, 'others hit, and so does Mold Breaker');
		const b = battle([me(['quickattack']), me(['splash'])], [wall(['splash'], { ability: 'majesticaura' }), wall()], { doubles: true });
		turn(b, 'move 1 2, move 1', 'move 1, move 1');
		is(b.dealt.length, 0, 'its ally neither');
	},
	mysticwind() {
		const mod = move => { const out = use(me([]), move, mon('Reginalous', '', ['splash'])); return out.hits.length ? out.hits[0].mod : null; };
		is(['dragonclaw', 'crunch', 'aurasphere', 'xscissor', 'sludgebomb', 'flashcannon', 'psychic', 'hypervoicex'].map(mod), [null, 0, -2, 0, 1, 1, -1, 0], 'a Psychic type that is also Fairy');
		const b = battle(me(['dragonclaw']), mon('Reginalous', '', ['splash']));
		ok(turn(b).includes('|-immune|p2a: Reginalous|[from] ability: Mystic Wind') && b.foe.hp === b.foe.maxhp, 'Dragon does nothing');
	},
	piggybank() { is(use(me([], { ability: 'piggybank' }), 'tackle').damage, use(me([]), 'tackle').damage, 'nothing'); },
	raptor() {
		const first = (move, part) => {
			const b = battle(mon('Shuckle', '', [move], { ability: 'raptor' }), mon('Ninjask', '', ['splash'], PLAIN));
			b.foe.sethp(Math.max(1, Math.floor(b.foe.maxhp * part)));
			turn(b);
			return b.log.find(line => line.startsWith('|move|')).slice(6, 8);
		};
		is([first('tackle', 0.25), first('tackle', 0.3), first('splash', 0.25), first('earthquake', 0.25)], ['p1', 'p2', 'p2', 'p2'], 'first against a weak one, with a move aimed at it');
	},
	scalate: ate('Dragon'),
	synthesizer() {
		const b = battle(me(['hypervoicex', 'hiss', 'surf']), wall(['splash'], { ability: 'synthesizer' }));
		b.foe.sethp(100);
		turn(b);
		is([b.foe.hp, b.dealt.length], [100 + Math.floor(b.foe.maxhp / 4), 0], 'heals a quarter');
		turn(b, 'move 2');
		is([b.foe.hp, b.foe.boosts.spd], [100 + 2 * Math.floor(b.foe.maxhp / 4), 0], 'from any Sound move');
		turn(b, 'move 3');
		ok(b.dealt.length, 'and from no other');
	},
	solarprominence() {
		for (const move of ['aurasphere', 'tackle']) {
			const damage = (ability, by = 'No Ability') => use(me([], { ability: by }), move, wall(['splash'], { ability })).damage;
			near(damage('solarprominence') / damage('No Ability'), 0.7, move, 0.02);
			near(damage('solarprominence', 'Mold Breaker') / damage('No Ability'), 1, 'not against Mold Breaker', 0.01);
		}
	},
	voicetuning: astro('Trishout', 'Voice Tuning'),
	waterstream() {
		// `slow` and `fast` are the stages of Speed of the attacker and of the holder, two of the same.
		const damage = (ability, slow, fast, by = 'No Ability') => {
			const b = battle(me(['shadowball'], { ability: by }), mon('Mew', '', ['splash'], { ability, evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 252, spe: 0 } }));
			b.me.boosts.spe = slow;
			b.foe.boosts.spe = fast;
			turn(b);
			return total(b.dealt);
		};
		const plain = damage('No Ability', 0, 0);
		for (const [slow, fast, share] of [[0, 0, 1], [6, 0, 1], [0, 1, 0.66], [0, 2, 0.5], [0, 4, 0.33], [0, 6, 0.3], [-6, 6, 0.3], [-1, 0, 0.66]]) near(damage('waterstream', slow, fast) / plain, share, `${slow} against ${fast}`, 0.03);
		near(damage('waterstream', 0, 6, 'Mold Breaker') / plain, 1, 'not against Mold Breaker', 0.01);
	},
};
kit.run(AB, Object.keys(ABILITIES), 'abilities');

// ---- What it holds makes the form: the rings, and the Plates of Bidoof-Xenoversal.
const evs = { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const validateSet = (set, format = GAME) => { const s = { ...set, evs: { ...evs } }; const problems = TeamValidator.get(format).validateTeam([s]); return [s, problems]; };
const ring = (forme, abilities) => () => {
	const { name } = dex.items.get(kit.now);
	for (const [species, ability] of Object.entries(abilities)) {
		const own = dex.species.get(species).abilities[0];
		const [set, problems] = validateSet(mon(species, name, ['protect'], { gender: 'N', ability: own }));
		is([problems, set.species, set.ability], [null, `${species}-${forme}`, ability], `${species} with it`);
		ok(validateSet(mon(`${species}-${forme}`, 'Leftovers', ['protect'], { gender: 'N' }))[1].length, 'not without it');
		const b = battle(mon(`${species}-${forme}`, name, ['splash', 'trick']), mon('Mew', 'Leftovers', ['knockoff', 'trick'], PLAIN));
		const boosted = turn(b);
		is([b.me.item, b.me.species.name], [kit.now, `${species}-${forme}`], 'it keeps it');
		ok(!boosted.includes('|-enditem|p1a'), 'Knock Off takes nothing');
		turn(b, 'move 2', 'move 1');
		turn(b, 'move 1', 'move 2');
		is(b.me.item, kit.now, 'nor does Trick');
	}
	const other = battle(mon('Mew', name, ['splash'], PLAIN), mon('Mew', '', ['knockoff'], PLAIN));
	turn(other);
	is(other.me.item, '', 'another loses it like any item');
};
kit.run({
	terrestrialring: ring('Terrestrial', { Shyleon: 'Quick Feet', Trishout: 'Guts', Shulong: 'Marvel Scale', Sabolt: 'Intimidate' }),
	xenoversering: ring('Xenoversal', { Shyleon: 'Majestic Aura', Trishout: 'Huge Power', Shulong: 'Swift Swim', Sabolt: 'Intimidate' }),
}, Object.keys(items()), 'items');

// The Mega Stones: the official Pokemon with one plays here, and Mega Evolves.
kit.run(Object.fromEntries(Object.keys(STONES).map(id => [id, () => {
	const { name, of, into = `${of}-Mega` } = STONES[id];
	const mega = dex.species.get(into);
	const plain = moves => mon(of, name, moves, { gender: dex.species.get(of).gender || '' });
	is([mega.game, mega.requiredItem, mega.battleOnly], ['xenoverse', name, of], 'its Mega');
	for (const format of [GAME, kit.FORMAT]) is(validateSet(plain(['protect']), format)[1], null, `legal in ${format}`);
	ok(validateSet({ ...plain(['protect']), item: 'Leftovers' })[1], 'not without it');
	ok(validateSet(plain(['protect']), 'gen9nationaldex')[1], 'nor in National Dex');
	const b = battle([plain(['splash']), me(['splash'])], me(['knockoff']));
	const log = turn(b, 'move 1 mega');
	is([b.me.species.name, b.me.getTypes(), b.me.ability, b.me.item], [into, mega.types, Dex.toID(mega.abilities[0]), id], 'Mega Evolves, and keeps its stone');
	ok(log.includes(`|-mega|p1a: ${of}|${of}|${name}`), 'and says so');
	for (const stat of ['atk', 'def', 'spa', 'spd', 'spe']) is(b.me.storedStats[stat], mega.baseStats[stat] * 2 + 36, stat);
	turn(b, 'switch 2');
	is(b.p1.pokemon.find(p => p.baseSpecies.name === into).species.name, into, 'for good');
	const other = battle(mon('Mew', name, ['splash'], PLAIN), me(['knockoff']));
	turn(other);
	is(other.me.item, '', 'another loses it');
}])), Object.keys(STONES), 'Mega Stones');

kit.now = 'Bidoof-Xenoversal';
{
	const plates = Object.values(dex.data.Items).filter(i => i.onPlate && !i.zMoveType && !i.game);
	is(plates.length, 17, 'the plates');
	for (const { name, onPlate } of plates) {
		const [set, problems] = validateSet(mon('Bidoof-Xenoversal', name, ['return']));
		is([problems, set.species], [null, `Bidoof-Xenoversal-${onPlate}`], name);
	}
	const b = battle(mon('Bidoof-Xenoversal-Bug', 'Insect Plate', ['splash']), me(['knockoff']));
	turn(b);
	is([b.me.item, b.me.getTypes()], ['insectplate', ['Bug']], 'keeps its plate and its type');
	const c = battle(mon('Mew', 'Insect Plate', ['splash'], PLAIN), me(['knockoff']));
	turn(c);
	is(c.me.item, '', 'another does not');
	is(validateSet(mon('Arceus', 'Insect Plate', ['judgment']), kit.FORMAT)[0].species, 'Arceus-Bug', 'Arceus as ever');
}

// ---- Who may play where, and nothing of it anywhere else.
kit.now = 'legality';
{
	const theirs = partner.speciesOf('xenoverse');
	is([theirs.length, partner.FORMES.filter(id => dex.species.get(id).game === 'xenoverse').sort()], [132, ['chimaoozepooled', 'rapidashxstorm', 'shulongastro', 'shyleonastro', 'trishoutastro', ...Object.values(STONES).map(s => Dex.toID(s.into || `${s.of}-Mega`))].sort()], 'how many');
	for (const id of theirs) {
		const s = dex.species.get(id);
		const pool = [...dex.species.getMovePool(id, true)];
		const set = mon(s.name, s.requiredItem || '', [...pool.filter(m => MOVES[m]), ...pool].slice(0, 4).filter((m, i, all) => all.indexOf(m) === i), { gender: s.gender });
		for (const format of [GAME, kit.FORMAT]) is(validateSet(set, format)[1], null, `${s.name} with ${set.moves}`);
		for (const format of ['gen9nationaldex', 'gen9rpou', 'gen9partnerinfinity']) ok(validateSet(set, format)[1], `${s.name} is not for ${format}`);
	}
	for (const name of ['Pikachu', 'Shyleon-Astro', 'Mewtwo']) ok(validateSet(mon(name, '', ['protect']))[1], `${name} is not picked`);
	for (const id of [...Object.keys(MOVES), ...Object.keys(ABILITIES), ...Object.keys(STONES), ...Object.keys(items())]) for (const d of [Dex, Dex.mod('gen9rp')]) ok(!d.data.Moves[id] && !d.data.Abilities[id] && !d.data.Items[id], `${id} is not in ${d.currentMod}`);
	for (const id of ['defog', 'rapidspin', 'mortalspin', 'tidyup']) ok(Dex.data.Moves[id] !== dex.data.Moves[id], `${id} elsewhere is as it was`);
	ok(!Dex.data.Conditions.acidrain && Dex.data.TypeChart.water.damageTaken.acidrain === undefined, 'no Acid Rain elsewhere');
}

// ---- The server's player reckons with them (src/ai.js).
// Every name comes back out of a packed team as it went in: an official Pokemon's nickname (Mewtwo-X) would not.
kit.now = 'packed';
for (const id of partner.speciesOf('xenoverse')) {
	const { name } = Dex.mod('gen9partner').species.get(id);
	is(Dex.mod('gen9partner').species.get(Teams.unpack(Teams.pack([{ name: 'A nickname', species: name, ability: '', item: '', moves: [], nature: '' }]))[0].species).name, name, name);
}
kit.now = 'the AI';
{
	const { BattleAI } = require('../src/ai');
	const ai = new BattleAI({ difficulty: 'champion' });
	ai.setFormat('[Gen 9] Partner: Xenoverse');
	const calc = require('@smogon/calc');
	const gen = new (require('@pkmn/data').Generations)(require('@pkmn/dex').Dex).get(9);
	const one = name => new calc.Pokemon(gen, name, { level: 100, nature: 'Serious', ability: 'No Ability', evs: {} });
	const does = (from, move, to) => ai.damagePct(gen, one(from), one(to), move, new calc.Field()) * one(to).maxHP() / 100;
	const rolled = (from, move, to) => use(mon(from, '', [move], PLAIN), move, mon(to, '', ['splash'], PLAIN)).damage * 0.925;
	for (const [from, move, to] of [['Bandeon', 'Hyper Voice-X', 'Swelephant'], ['Pikachu-X', 'Boomburst-X', 'Honchen'], ['Chientilly', 'Cream Whip', 'Honchen'], ['Grudako', 'Play Rough', 'Bandeon'], ['Shyleon-Astro', 'Star Burst', 'Honchen'], ['Chientilly', 'Flavor Test', 'Honchen']]) near(does(from, move, to), rolled(from, move, to), `${from}'s ${move} on ${to}`, 0.05);
	const known = (from, a, move, to, b) => near(ai.damagePct(gen, Object.assign(one(from), { ability: a }), Object.assign(one(to), { ability: b }), move, new calc.Field()) * one(to).maxHP() / 100,
		use(mon(from, '', [move], { ability: a }), move, mon(to, '', ['splash'], { ability: b })).damage * 0.925, `${from} (${a})'s ${move} on ${to} (${b})`, 0.05);
	known('Shyleon-Astro', 'Jungle Spirit', 'Energy Ball', 'Honchen', 'No Ability');
	known('Bandeon', 'Equalize', 'Tri Attack', 'Swelephant', 'No Ability');
	known('Scaleon', 'Scalate', 'Body Slam', 'Honchen', 'No Ability');
	known('Mew', 'No Ability', 'Aura Sphere', 'Chientilly', 'Cream Shield');
	known('Mew', 'No Ability', 'Sludge Bomb', 'Reginalous', 'Mystic Wind');
	known('Mew', 'No Ability', 'Aura Sphere', 'Arcanine-Mega', 'Solar Prominence');
	known('Swampert', 'No Ability', 'Surf', 'Mienshao-Mega', 'Water Stream');
	known('Trishout', 'Keen Eye', 'Star Burst', 'Swelephant', 'No Ability');
	is(ai.damagePct(gen, one('Bandeon'), Object.assign(one('Wystearia'), { ability: 'Synthesizer' }), 'Hyper Voice-X', new calc.Field()), 0, 'no Sound on Synthesizer');
}
kit.done('partner-xenoverse');
process.exit();
