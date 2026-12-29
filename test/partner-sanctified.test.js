'use strict';
/**
 * Partner: Sanctified (data/velvet/partner-sanctified.js): every move, ability and item of its Pokemon doing
 * in a battle what its text says, the Megas, the types Clean and Elastic, and who may play where.
 *
 *   node test/partner-sanctified.test.js
 */

const kit = require('./partner-kit');
const { Dex, TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use, total } = kit;
const { Teams } = require('pokemon-showdown');
const GAME = 'gen9partnersanctified';
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const { MOVES, ABILITIES, STONES, items } = require('pokemon-showdown/dist/data/velvet/partner-sanctified.js');

const me = (moves, extra = {}, item = '') => mon('Mew', item, moves, { ...PLAIN, ...extra });
const target = (moves = ['splash'], extra = {}, item = '') => mon('Slowbro', item, moves, { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 }, ...extra });
const plain = (species, moves = ['splash'], extra = {}, item = '') => mon(species, item, moves, { ...PLAIN, ...extra });

/** A die of 100 that always shows the same, and what chances were asked for. */
const rig = (b, roll) => {
	const { random, randomChance } = b;
	b.asked = [];
	b.random = (from, to) => (from === 100 && !to ? roll : random(from, to));
	b.randomChance = (a, of) => { b.asked.push(`${a}/${of}`); return randomChance(a, of); };
	return b;
};
/** What one use of a move leaves on a Pokemon: stages, status, confusion and so on. */
const state = (b, side) => {
	const p = b[side];
	const out = Object.fromEntries(Object.entries(p.boosts).filter(([, n]) => n));
	if (p.status) out.status = p.status;
	for (const id of ['confusion', 'attract', 'disable', 'taunt', 'leechseed', 'focusenergy']) if (p.volatiles[id]) out[id] = true;
	if (b.log.some(line => line.startsWith(`|cant|${side === 'me' ? 'p1a' : 'p2a'}`) && line.endsWith('|flinch'))) out.flinch = true;
	return out;
};
const once = (move, roll = 99, foe = target(['tackle']), mine = me([move])) => {
	const b = rig(battle({ ...mine, moves: [move] }, foe), roll);
	turn(b);
	return b;
};
/** Has this effect on this side at a chance of this much, and none on the other. */
const gives = (move, chance, side, want, foe, mine) => {
	const other = side === 'me' ? 'foe' : 'me';
	const yes = once(move, chance - 1, foe, mine);
	is([state(yes, side), state(yes, other)], [want, {}], 'its effect');
	if (dex.moves.get(move).category !== 'Status') ok(yes.dealt.some(h => h.by === 'p1' && h.damage > 0), 'it hits');
	if (chance < 100) {
		const no = once(move, chance, foe, mine);
		is([state(no, side), state(no, other)], [{}, {}], `not at more than ${chance}%`);
	}
};
/** Damage and nothing else. */
const only = (move, foe) => {
	const b = once(move, 0, foe);
	ok(total(b.dealt.filter(h => h.by === 'p1')) > 0, 'it hits');
	is([state(b, 'me'), state(b, 'foe')], [{}, {}], 'and does nothing else');
};
const damage = (mine, move, foe = wall(), options) => use(mine, move, foe, options).damage;
const spread = (move, who) => {
	const b = battle([me([move]), me(['splash'])], [target(), target()], { doubles: true });
	turn(b, 'move 1, move 1', 'move 1, move 1');
	is([...b.p1.active, ...b.p2.active].map(p => b.dealt.some(h => h.to === p)), who, 'whom it hits');
};
const ALL = [false, true, true, true];
const FOES = [false, false, true, true];
/** Whether a slow one's move comes before a fast one's. */
const goesFirst = (mine, foe, options = {}) => {
	const b = battle(mine, foe, options);
	turn(b);
	return b.log.find(line => line.startsWith('|move|')).startsWith('|move|p1a');
};
const priority = (move, over, under) => {
	const slow = plain('Shuckle', [move]);
	if (over) is(goesFirst(slow, plain('Ninjask', [over])), true, `before ${over}`);
	if (under) is(goesFirst(slow, plain('Ninjask', [under])), false, `not before ${under}`);
};
const recoil = (move, part, foe) => {
	const { b, hits } = use(me([move]), move, foe || target());
	near(b.me.maxhp - b.me.hp, total(hits) * part, 'recoil', 0.03);
};
const drains = (move, part) => {
	const b = battle(me([move]), target());
	b.me.sethp(50);
	turn(b);
	ok(Math.abs(b.me.hp - 50 - total(b.dealt) * part) <= 1, 'the damage back');
};
/** 1 for a move that Unaware-less stats raised twice double: which stat of the user or the target it takes. */
const statOf = (move, side, stat) => {
	const b = battle(me([move]), target());
	const c = battle(me([move]), target());
	c[side].boosts[stat] = 2;
	turn(b); turn(c);
	return total(c.dealt) / total(b.dealt);
};
const through = move => { const { b } = use(me([move]), move, target(), { before: c => c.foe.addVolatile('substitute') }); ok(b.foe.hp < b.foe.maxhp && b.foe.volatiles.substitute, 'through a substitute'); };
const crits = (move, of, mine = me([move])) => { const b = rig(battle({ ...mine, moves: [move] }, target()), 99); turn(b); ok(b.asked.includes(`1/${of}`), `a critical hit at 1 in ${of} (${b.asked})`); };
const punched = (ability, move) => near(damage(me([], { ability }), move, target()) / damage(me([]), move, target()), 1.2, ability, 0.03);
const hazardsOf = b => b.sides.map(side => Object.fromEntries(Object.entries(side.sideConditions).map(([id, c]) => [id, c.layers || 1])));

const TESTS = {
	// Those that only do damage, or one plain thing.
	cauterizesanctified() { gives('cauterizesanctified', 100, 'foe', { status: 'brn' }); is(once('cauterizesanctified', 0, plain('Arcanine')).foe.status, '', 'not a Fire type'); },
	manastrike() { near(statOf('manastrike', 'foe', 'spd'), 0.5, 'against Sp. Def'); near(statOf('manastrike', 'me', 'atk'), 2, 'with Attack'); punched('Iron Fist', 'manastrike'); },
	contract() { gives('contract', 100, 'me', { def: 1, spe: 1 }); },
	frictionbomb() { gives('frictionbomb', 10, 'foe', { confusion: true }); spread('frictionbomb', FOES); },
	stretchout() { gives('stretchout', 100, 'me', { def: 1, spa: 1 }); },
	twisttakedown() { gives('twisttakedown', 50, 'foe', { def: -1 }); },
	electrotail() { gives('electrotail', 10, 'foe', { status: 'par' }); spread('electrotail', ALL); },
	glacier() { only('glacier'); spread('glacier', ALL); },
	horncharge() { gives('horncharge', 20, 'foe', { status: 'par' }); },
	elasticwhip() { gives('elasticwhip', 10, 'foe', { def: -1 }); },
	mysticforce() { gives('mysticforce', 30, 'me', { spa: 1 }); },
	psychocrash() { recoil('psychocrash', 0.33, wall()); },
	flashfreeze() {
		is(once('flashfreeze').foe.status, 'frz', 'frozen');
		is(once('flashfreeze', 99, plain('Glaceon')).foe.status, '', 'not an Ice type');
		is(once('flashfreeze', 99, target(['splash'], { ability: 'Magic Bounce' })).me.status, 'frz', 'Magic Bounce sends it back');
	},
	adhesivewave() { gives('adhesivewave', 10, 'foe', { spe: -1 }); spread('adhesivewave', FOES); },
	darkmelody() { gives('darkmelody', 10, 'foe', { status: 'slp' }, target(['splash'])); is(use(me([]), 'darkmelody', target(['splash'], { ability: 'Soundproof' })).hits.length, 0, 'Soundproof stops it'); through('darkmelody'); },
	elasticburst() { only('elasticburst'); is(goesFirst(plain('Ninjask', ['elasticburst']), plain('Shuckle', ['focuspunch'])), false, 'after everything'); },
	spincycle() { gives('spincycle', 30, 'foe', { confusion: true }); },
	thinkfast() { only('thinkfast'); priority('thinkfast', 'tackle', 'extremespeed'); },
	tsunami() { gives('tsunami', 100, 'me', { spa: -2 }); spread('tsunami', FOES); },
	ultrapurge() {
		const { b } = use(me([]), 'ultrapurge', wall());
		is(b.me.hp, b.me.maxhp - Math.round(b.me.maxhp / 2), 'half of its HP');
		const c = use(me([], { ability: 'Magic Guard' }), 'ultrapurge', wall()).b;
		is(c.me.hp, c.me.maxhp, 'but for Magic Guard');
		spread('ultrapurge', FOES);
	},
	windblast() { only('windblast'); near(damage(me([], { ability: 'Mega Launcher' }), 'windblast') / damage(me([]), 'windblast'), 1.5, 'a pulse'); },
	bristleblast() { gives('bristleblast', 20, 'foe', { flinch: true }); },
	fierycrash() { gives('fierycrash', 20, 'me', { status: 'brn' }); },
	precisionwhap() { only('precisionwhap'); ok(b1('precisionwhap').foe.hp < b1('precisionwhap').foe.maxhp, 'however evasive'); },
	espunch() { near(statOf('espunch', 'foe', 'spd'), 0.5, 'against Sp. Def'); punched('Iron Fist', 'espunch'); },
	landslide() {
		const b = battle(me(['landslide']), [target(), plain('Blissey')]);
		turn(b);
		is([b.p2.active[0].species.name, total(b.dealt) > 0], ['Blissey', true], 'the target goes');
		priority('landslide', '', 'focuspunch');
	},
	mysticfang() { gives('mysticfang', 10, 'foe', { flinch: true }); near(damage(me([], { ability: 'Strong Jaw' }), 'mysticfang') / damage(me([]), 'mysticfang'), 1.5, 'a bite'); },
	plasticfang() { gives('plasticfang', 20, 'foe', { flinch: true }); near(damage(me([], { ability: 'Strong Jaw' }), 'plasticfang') / damage(me([]), 'plasticfang'), 1.5, 'a bite'); },
	brightstrike() { is(use(me([], {}, 'Leek'), 'brightstrike', target(), { lucky: true }).hits[0].crit, false, 'never a critical hit'); is(use(me([]), 'manastrike', target(), { lucky: true }).hits[0].crit, true, 'another is'); },
	mischiefmagic() { gives('mischiefmagic', 100, 'me', { spa: 1, spe: 1 }); },
	diffractingbeam() { only('diffractingbeam'); spread('diffractingbeam', ALL); through('diffractingbeam'); },
	sandyclaw() { gives('sandyclaw', 30, 'foe', { accuracy: -1 }); ok(use(me([]), 'sandyclaw', target(['splash'], { ability: 'Magic Bounce' })).b.foe.hp < 394, 'Magic Bounce lets it pass'); },
	diamonddust() { gives('diamonddust', 100, 'foe', { spe: -1 }); spread('diamonddust', FOES); },
	jadeblade() { only('jadeblade'); near(damage(me([], { ability: 'Sharpness' }), 'jadeblade') / damage(me([]), 'jadeblade'), 1.5, 'a cut'); },
	windscythe() { gives('windscythe', 20, 'foe', { flinch: true }); },
	bonesplinter() { gives('bonesplinter', 20, 'foe', { def: -1 }); },
	bleachshower() { gives('bleachshower', 100, 'me', { def: -1, spd: -1 }); },
	chemicalsplash() { gives('chemicalsplash', 30, 'foe', { status: 'brn' }); },
	fatalsyringe() { only('fatalsyringe'); },
	rubberknuckle() { gives('rubberknuckle', 10, 'foe', { confusion: true }); punched('Iron Fist', 'rubberknuckle'); },
	plasticpoke() { only('plasticpoke'); ok(b1('plasticpoke').foe.hp < b1('plasticpoke').foe.maxhp, 'however evasive'); },
	piercingeyes() { gives('piercingeyes', 30, 'foe', { status: 'par' }); },
	peelout() { only('peelout'); priority('peelout', 'tackle', 'extremespeed'); },
	flamingdesire() { gives('flamingdesire', 50, 'me', { spa: 1 }); },
	blotout() { gives('blotout', 10, 'foe', { accuracy: -1 }); },
	lancesessence() { gives('lancesessence', 100, 'foe', { spa: -1 }); },
	searingslash() { recoil('searingslash', 0.33, wall()); },
	kunaibarrage() { gives('kunaibarrage', 100, 'foe', { status: 'psn' }); },
	bathbomb() { gives('bathbomb', 100, 'me', { atk: -1, spa: -1 }); is(use(me([]), 'bathbomb', target(['splash'], { ability: 'Bulletproof' })).hits.length, 0, 'Bulletproof stops it'); },
	firejet() { only('firejet'); priority('firejet', 'tackle', 'extremespeed'); },
	eraserswipe() { const b = once('eraserswipe', 49, plain('Ninjask', ['tackle'])); ok(b.foe.volatiles.disable && b.foe.volatiles.disable.move === 'tackle', 'the last move'); is(state(once('eraserswipe', 50, plain('Ninjask', ['tackle'])), 'foe'), {}, 'not at more than 50%'); },
	shieldbeam() { near(statOf('shieldbeam', 'me', 'spd'), 2, 'with Sp. Def'); near(statOf('shieldbeam', 'me', 'spa'), 1, 'not Sp. Atk'); },
	suddenshock() { only('suddenshock'); priority('suddenshock', 'tackle', 'extremespeed'); },
	sanctifyingblade() { gives('sanctifyingblade', 10, 'foe', { atk: -1 }); },
	collisionburst() { gives('collisionburst', 10, 'foe', { flinch: true }); spread('collisionburst', FOES); },
	confettirain() { gives('confettirain', 10, 'me', { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 }); },
	syrupslash() { drains('syrupslash', 0.5); },
	mercurybullet() { gives('mercurybullet', 100, 'foe', { status: 'psn' }); },
	blastfield() { recoil('blastfield', 0.33, wall()); },
	mythicarrows() { gives('mythicarrows', 20, 'foe', { spd: -1 }); crits('mythicarrows', 8); },
	chemicalfreeze() { gives('chemicalfreeze', 10, 'foe', { status: 'frz' }, target(['splash'])); spread('chemicalfreeze', ALL); },
	stormcloudsmash() { gives('stormcloudsmash', 100, 'me', { def: -1, spd: -1 }); },
	crystalclaws() { gives('crystalclaws', 10, 'foe', { def: -1 }); },
	dirtdrift() { gives('dirtdrift', 100, 'me', { spe: -2 }); priority('dirtdrift', 'tackle', 'extremespeed'); },
	lusterbreak() { gives('lusterbreak', 100, 'me', { spe: -2 }); },
	voltstinger() { gives('voltstinger', 30, 'foe', { status: 'par' }); crits('voltstinger', 8); },
	ultraviolet() { gives('ultraviolet', 100, 'me', { spa: -1 }); spread('ultraviolet', FOES); },
	cleansingtorque() { gives('cleansingtorque', 10, 'foe', { status: 'frz' }, target(['splash'])); },
	rapturenova() { gives('rapturenova', 100, 'me', { def: -1, spd: -1 }); },

	// ---- The others.
	cleansingblast() {
		const after = roll => { const b = rig(battle(me(['cleansingblast']), target()), roll); b.foe.boosts.spd = 2; b.foe.boosts.atk = -1; turn(b); return state(b, 'foe'); };
		is([after(9), after(10)], [{}, { spd: 2, atk: -1 }], 'its stats go back to 0, at 10%');
		ok(b1('cleansingblast').foe.hp < b1('cleansingblast').foe.maxhp, 'however evasive');
	},
	volcanicterrain() {
		const b = battle(me(['volcanicterrain', 'splash', 'frostbreath']), [target(), plain('Arcanine'), plain('Corviknight')]);
		ok(turn(b).includes('|-fieldstart|move: Volcanic Terrain'), 'it starts');
		is([b.me.maxhp - b.me.hp, b.foe.maxhp - b.foe.hp], [Math.floor(b.me.maxhp / 16), Math.floor(b.foe.maxhp / 16)], 'a sixteenth from each');
		ok(turn(b).includes('|-fail|'), 'not twice');
		turn(b, 'move 2', 'switch 2');
		turn(b, 'move 2', 'switch 3');
		is(b.p2.pokemon.filter(p => p.species.name !== 'Slowbro').map(p => p.maxhp - p.hp), [0, 0], 'spares Fire types and who is in the air');
		turn(b, 'move 3');
		is(b.dealt[0].crit, false, 'no critical hits');
		ok(!b.field.terrain && b.log.join('\n').includes('|-fieldend|move: Volcanic Terrain'), 'over after five turns');
		const long = battle(me(['volcanicterrain', 'splash'], {}, 'Terrain Extender'), target());
		turn(long);
		is(long.field.terrainState.duration, 7, 'eight with Terrain Extender');
		// What the official moves make of it.
		const on = (move, mine = me([move])) => { const c = rig(battle(mine, target()), 29); c.field.setTerrain('volcanicterrain', c.me); turn(c); return c; };
		ok(on('naturepower').log.some(line => line.startsWith('|move|p1a: Mew|Lava Plume')), 'Nature Power');
		is(on('secretpower').foe.status, 'brn', 'Secret Power');
		is(on('camouflage').me.getTypes(), ['Fire'], 'Camouflage');
		is(on('terrainpulse').dealt[0].type, 'Fire', 'Terrain Pulse');
		is(once('terrainpulse').dealt.find(h => h.by === 'p1').type, 'Normal', 'as ever without it');
	},
	igneousburst() {
		const on = (terrain, species = 'Mew') => damage(plain(species), 'igneousburst', target(), { before: b => { if (terrain) b.field.setTerrain('volcanicterrain', b.me); } });
		near(on(true) / on(false), 1.5, 'on the terrain');
		near(on(true, 'Corviknight') / on(false, 'Corviknight'), 1, 'not in the air');
		spread('igneousburst', FOES);
	},
	oscillate() {
		const b = battle(me(['oscillate']), target());
		b.me.sethp(100);
		turn(b);
		is([b.me.hp - 100, !!b.me.volatiles.focusenergy], [Math.round(b.me.maxhp / 3), true], 'a third, and Focus Energy');
		is(state(once('oscillate', 99, target()), 'me'), { focusenergy: true }, 'at full HP too');
	},
	clearlight() { const b = battle(me(['clearlight']), target()); b.me.setStatus('brn'); turn(b); is(state(b, 'me'), { accuracy: 1 }, 'cured, and accuracy +1'); },
	snowslide() {
		const at = weather => goesFirst(plain('Shuckle', ['snowslide']), plain('Ninjask', ['tackle']), { weather });
		is([at('snowscape'), at('hail'), at('raindance'), at('')], [true, true, false, false], 'first in snow');
	},
	anticyclone() {
		const at = weather => { const { b, hits } = use(me([]), 'anticyclone', target(), { weather }); return [hits.map(h => h.type).join(), b.field.weather]; };
		is(['sunnyday', 'raindance', 'sandstorm', 'snowscape', 'hail', 'acidrain', 'newmoon'].map(at), [['Fire', ''], ['Water', ''], ['Rock', ''], ['Ice', ''], ['Ice', ''], ['Poison', ''], ['Dark', '']], 'the type of the weather, which ends');
		is(at(''), ['', ''], 'nothing without one');
		is(at('desolateland')[1], 'desolateland', "not Groudon's");
	},
	kistorm() { is(use(me([]), 'kistorm', target(), { weather: 'raindance' }).b.field.weather, '', 'the weather ends'); is(use(me([]), 'kistorm', target(), { weather: 'primordialsea' }).b.field.weather, 'primordialsea', "not Kyogre's"); only('kistorm'); },
	purge() {
		const left = (species, roll) => { const b = once('purge', roll, plain(species)); return b.foe.getTypes(); };
		const one = left('Slowbro', 29);
		ok(one.length === 1 && ['Water', 'Psychic'].includes(one[0]), 'one of two');
		is(left('Blissey', 29), ['???'], 'the only one');
		is(left('Slowbro', 30), ['Water', 'Psychic'], 'not at more than 30%');
		const b = once('purge', 29, plain('Slowbro'));
		is(b.dealt.length > 0, true, 'after its damage');
	},
	reboundlaser() {
		const at = boosts => { const b = battle(me(['reboundlaser']), target()); Object.assign(b.me.boosts, boosts); turn(b); return [total(b.dealt), state(b, 'me')]; };
		const [none] = at({});
		const [some, after] = at({ def: 2, spe: -1 });
		near(some / none, 3, '30, and 20 more for each', 0.06);
		is(after, {}, 'and they are gone');
		is(at({ def: -1 })[1], {}, 'the lowered ones too');
	},
	retinabeam() {
		const b = rig(battle(me(['retinabeam', 'splash']), wall(['recover'])), 99);
		const asked = [1, 2, 3, 4, 5].map(() => { b.asked.length = 0; b.randomChance = (a, of) => { b.asked.push(`${a}/${of}`); return of === 100 || (of === 4 && a > 0); }; turn(b); return [b.asked.filter(x => x.endsWith('/4')).join(), b.dealt.length]; });
		is(asked, [['', 1], ['3/4', 1], ['2/4', 1], ['1/4', 1], ['0/4', 0]], '75, 50, 25% and never');
		turn(b);
		is(b.dealt.length, 1, 'from the start after a failure');
		turn(b, 'move 2');
		b.asked.length = 0;
		turn(b);
		is(b.asked.filter(x => x.endsWith('/4')), [], 'and after another move');
	},
	twintrunkwallop() {
		const heal = roll => { const b = rig(battle(me(['twintrunkwallop']), target()), roll); b.me.sethp(50); turn(b); is(b.dealt.length, 2, 'two hits'); return b.me.hp - 50; };
		const tenth = Math.floor(once('splash').me.maxhp / 10);
		is([heal(29), heal(30)], [2 * tenth, 0], 'a tenth for each');
	},
	bellyflop() {
		const weigh = foe => dex.species.get(foe).weightkg;
		const base = (mine, foe) => { const move = dex.moves.get('bellyflop'); return move.basePowerCallback({ getWeight: () => mine }, { getWeight: () => foe }); };
		is([[10, 10], [20, 10], [30, 10], [40, 10], [50, 10], [5, 10]].map(([a, b]) => base(a, b)), [40, 60, 80, 100, 120, 40], 'by weight');
		ok(weigh('Snorlax') > 5 * weigh('Pikachu') && damage(plain('Snorlax'), 'bellyflop', plain('Shaymin')) > 2 * damage(plain('Snorlax'), 'bellyflop', plain('Shaymin', ['splash'], {}, 'Iron Ball'), { before: b => { b.foe.weighthg = 9000; } }), 'in a battle');
	},
	boltbreaker() { only('boltbreaker'); priority('boltbreaker', 'quickattack'); through('boltbreaker'); },
	jab() {
		const b = battle(plain('Shuckle', ['jab']), plain('Ninjask', ['tackle']));
		const who = () => turn(b).split('\n').find(line => line.startsWith('|move|')).slice(6, 9);
		is([who(), who()], ['p1a', 'p2a'], 'first on its first turn alone');
		ok(b.log.filter(line => line.startsWith('|move|p1a: Shuckle|Jab')).length === 2 && b.dealt.some(h => h.by === 'p1'), 'and it works later');
	},
	astralfist() { drains('astralfist', 1 / 3); is(use(me([]), 'astralfist', plain('Clefable')).hits[0].mod, 0, 'hits a Fairy type'); },
	blindingshadow() { is(['Slowbro', 'Dragapult', 'Umbreon', 'Blissey', 'Gengar'].map(name => use(me([]), 'blindingshadow', plain(name)).hits[0].mod), [1, 2, 0, 0, 0], 'Fairy and Ghost, and nothing immune'); },
	countershock() {
		const at = (roll, charged) => { const b = rig(battle(me(['countershock']), target()), roll); if (charged) b.me.addVolatile('charge'); turn(b); return b.foe.status; };
		is([at(49, true), at(50, true), at(0, false)], ['par', '', ''], '50% when charged');
	},
	scare() {
		gives('scare', 10, 'foe', { flinch: true });
		near(damage(me([]), 'scare', target()) / damage(me([]), 'scare', target(), { before: b => b.me.sethp(b.me.maxhp - 1) }), 2, 'double at full HP', 0.05);
	},
	puritypulse() { is(use(me([]), 'puritypulse', target(), { before: b => b.foe.setStatus('par') }).b.foe.status, '', 'cures it'); near(damage(me([], { ability: 'Mega Launcher' }), 'puritypulse') / damage(me([]), 'puritypulse'), 1.5, 'a pulse'); },
	quarantine() {
		const b = battle(me(['quarantine']), [target(), plain('Blissey')]);
		turn(b);
		is([b.p2.active[0].species.name, b.dealt.length], ['Blissey', 0], 'the target goes');
		const c = battle([me(['quarantine']), plain('Blissey')], [target(['splash'], { ability: 'Magic Bounce' }), plain('Blissey')]);
		turn(c);
		is(c.p1.active[0].species.name, 'Blissey', 'Magic Bounce sends it back');
	},
	burningrubber() {
		const at = (foe, roll) => once('burningrubber', roll, foe).foe.status;
		is([at(plain('Ninjask'), 39), at(plain('Ninjask'), 40), at(target(), 0)], ['brn', '', ''], '40% on one that has moved');
	},
	doubledribble() {
		const base = (a, b) => dex.moves.get('doubledribble').basePowerCallback({ getStat: () => a }, { getStat: () => b });
		is([[50, 100], [100, 100], [200, 100], [300, 100], [400, 100], [1000, 100]].map(([a, b]) => base(a, b)), [40, 60, 80, 120, 150, 150], 'by Speed');
		ok(damage(plain('Ninjask'), 'doubledribble', plain('Shuckle')) > 2 * damage(plain('Ninjask'), 'doubledribble', plain('Shuckle'), { before: b => { b.me.boosts.spe = -6; } }), 'in a battle');
	},
	elastackle() {
		const b = battle([me(['elastackle']), plain('Blissey')], [target(), plain('Snorlax')]);
		turn(b);
		is([b.p2.active[0].species.name, b.requestState, total(b.dealt) > 0], ['Snorlax', 'switch', true], 'the target goes, and its user can');
		b.choose('p1', 'switch 2');
		is(b.p1.active[0].species.name, 'Blissey', 'out');
	},
	rubberbullet() {
		near(damage(me([]), 'rubberbullet', plain('Shuckle', ['quickattack'])) / damage(me([]), 'rubberbullet', plain('Shuckle')), 1.5, 'after the target');
		is(use(me([]), 'rubberbullet', target(['splash'], { ability: 'Bulletproof' })).hits.length, 0, 'Bulletproof stops it');
	},
	polymerization() { const n = seed => use(me([]), 'polymerization', target(), { seed: [seed, 2, 3, 4] }).hits.length; const seen = new Set(Array.from({ length: 40 }, (_, i) => n(i + 1))); is([...seen].sort(), [2, 3, 4, 5], 'two to five hits'); },
	featherdust() { is(use(me([], { ability: 'Skill Link' }), 'featherdust', target()).hits.length, 5, 'up to five hits'); },
	ricochetshot() { is(use(me([]), 'ricochetshot', target(['splash'], { ability: 'Bulletproof' })).hits.length, 1, 'ignores Abilities'); ok(b1('ricochetshot').foe.hp < b1('ricochetshot').foe.maxhp, 'however evasive'); },
	ashestoashes() {
		const b = battle(me(['ashestoashes', 'splash']), wall(['splash'], {}), {});
		b.foe.setItem('leftovers');
		ok(turn(b).includes('|-enditem|p2a: Blissey|Leftovers|[from] move: Ashes To Ashes'), 'the item burns');
		is(b.foe.item, '', 'gone');
		ok(!b.choose('p1', 'move 1'), 'not twice in a row');
		const berry = battle(me(['ashestoashes']), wall());
		berry.foe.setItem('eviolite');
		turn(berry);
		is(berry.foe.item, '', 'any item');
		spread('ashestoashes', ALL);
	},
	exfoliate() { gives('exfoliate', 100, 'foe', { spa: 1, spd: 1 }); const b = battle([me(['exfoliate']), me(['splash'])], [target(), target()], { doubles: true }); turn(b, 'move 1 -2, move 1', 'move 1, move 1'); is(b.p1.active[1].boosts.spa, 1, 'or an ally'); },
	wipe() {
		const b = battle(me(['wipe']), plain('Ninjask', ['leechseed', 'splash']));
		for (const id of ['spikes', 'stealthrock', 'reflect', 'lightscreen']) { b.p1.addSideCondition(id, b.me); b.p2.addSideCondition(id, b.foe); }
		turn(b);
		is(hazardsOf(b), [{}, { spikes: 1, stealthrock: 1, reflect: 1, lightscreen: 1 }], 'its own side, all of it');
		ok(!b.me.volatiles.leechseed, 'and Leech Seed');
		ok(turn(b, 'move 1', 'move 2').includes('|-fail|'), 'nothing to wipe');
	},
	toxinwithdrawal() {
		const at = status => { const { b, damage: d } = use(me([]), 'toxinwithdrawal', target(), { before: c => { if (status) c.foe.setStatus(status); } }); return [d, b.me.status, b.foe.status]; };
		near(at('par')[0] / at('')[0], 2, 'double on a status');
		is([at('par').slice(1), at('').slice(1)], [['par', 'par'], ['', '']], 'and its user gets it');
	},
	soapyslide() {
		const at = weather => goesFirst(plain('Shuckle', ['soapyslide']), plain('Ninjask', ['tackle']), { weather });
		is([at('raindance'), at('primordialsea'), at('sunnyday'), at('')], [true, true, false, false], 'first in rain');
	},
	holytear() {
		const b = battle(me(['holytear']), target());
		b.me.sethp(50);
		turn(b);
		is([b.me.hp - 50, total(b.dealt) > 0], [Math.floor(b.me.maxhp / 4), true], 'a quarter, and damage');
		const c = battle(me(['holytear']), target(['protect']));
		c.me.sethp(50);
		turn(c);
		is(c.me.hp, 50, 'Protect stops it');
	},
	gatlinggum() { is(use(me([]), 'gatlinggum', target()).hits.length, 3, 'three hits'); },
	gumspray() {
		const b = battle([me(['gumspray', 'splash']), me(['splash'])], [target(), plain('Blissey')]);
		turn(b);
		is([b.foe.trapped, state(b, 'foe')], [true, { spe: -1 }], 'trapped and slower');
		turn(b, 'move 2');
		is(state(b, 'foe'), { spe: -2 }, 'each turn');
		turn(b, 'switch 2');
		is([!!b.foe.trapped, state(b, 'foe')], [false, { spe: -2 }], 'until its user goes');
		const g = battle(me(['gumspray']), [plain('Gengar'), plain('Blissey')]);
		turn(g);
		is([!!g.foe.trapped, state(g, 'foe')], [false, { spe: -1 }], 'a Ghost type can go');
	},
	ignitionsand() {
		const b = battle(me(['ignitionsand']), plain('Shuckle', ['ember']));
		const log = turn(b);
		ok(log.includes('|-activate|p2a: Shuckle|move: Powder'), 'it blows up');
		is([b.me.hp, b.foe.maxhp - b.foe.hp - total(b.dealt)], [b.me.maxhp, Math.round(b.foe.maxhp / 4)], 'a quarter');
	},
	rubbertongue() { gives('rubbertongue', 5, 'foe', { status: 'par' }); is(use(me([]), 'rubbertongue', target()).hits.length, 2, 'two hits'); },
	saharashroud() {
		const up = (foeMove, weather = 'sandstorm', lucky = true) => { const b = battle(me(['saharashroud', 'tackle', 'recover']), target(['splash', foeMove]), { weather, lucky }); turn(b); return b; };
		ok(!up('tackle', '').p1.sideConditions.saharashroud, 'only in a sandstorm');
		for (const [move, what] of [['willowisp', 'burns'], ['growl', 'Growl'], ['confuseray', 'confusion'], ['yawn', 'Yawn'], ['nuzzle', 'Nuzzle']]) {
			const b = up(move);
			turn(b, 'move 3', 'move 2');
			is([state(b, 'me'), !!b.me.volatiles.yawn], [{}, false], what);
		}
		const hurt = (boosts, side) => { const b = up('tackle', 'sandstorm', false); Object.assign(b.foe.boosts, boosts); turn(b, 'move 2', 'move 2'); return total(b.dealt.filter(h => h.by === side)); };
		is(hurt({ atk: 2 }, 'p2'), hurt({}, 'p2'), "a foe's raised Attack does not count");
		ok(hurt({ atk: -2 }, 'p2') < hurt({}, 'p2'), 'a lowered one does');
		is(hurt({ def: 2 }, 'p1'), hurt({}, 'p1'), 'nor its raised Defense');
		const b = up('splash');
		for (let i = 0; i < 4; i++) turn(b, 'move 3');
		ok(!b.p1.sideConditions.saharashroud, 'over after five turns');
	},
	aquaimpact() {
		const b = battle(plain('Shuckle', ['aquaimpact']), plain('Ninjask', ['quickattack']));
		ok(turn(b).includes('|cant|p2a: Ninjask|flinch') && b.dealt.length === 1, 'first, and they flinch');
		turn(b);
		is(b.dealt.filter(h => h.by === 'p1').length, 0, 'on its first turn alone');
		near(damage(me([]), 'aquaimpact', target(), { before: c => c.foe.setStatus('psn') }) / damage(me([]), 'aquaimpact', target()), 2, 'double on a poisoned one', 0.06);
	},
	fractureblitz() { is(use(me([]), 'fractureblitz', target()).hits.length, 2, 'two hits'); recoil('fractureblitz', 0.25); },
	tailsweep() {
		const b = battle(me(['tailsweep', 'splash']), target());
		for (const id of ['spikes', 'spikes', 'stealthrock']) { b.p1.addSideCondition(id, b.foe); b.p2.addSideCondition(id, b.me); }
		turn(b);
		is(hazardsOf(b).map(h => Object.keys(h).length), [1, 2], 'one of its own side');
		turn(b);
		is(hazardsOf(b).map(h => Object.keys(h).length), [0, 2], 'and the next');
		const c = battle(me(['tailsweep']), target(['protect']));
		c.p1.addSideCondition('spikes', c.foe);
		turn(c);
		is(hazardsOf(c)[0], { spikes: 1 }, 'not without a hit');
	},
	blossomingblast() { const b = battle([me(['blossomingblast']), me(['splash'])], target()); b.me.setStatus('brn'); b.p1.pokemon[1].setStatus('par'); turn(b); is(b.p1.pokemon.map(p => p.status), ['', ''], 'the party is cured'); },
	liquifyingburst() { gives('liquifyingburst', 10, 'foe', { status: 'brn' }); is(['Registeel', 'Corviknight', 'Magnezone', 'Blissey'].map(name => use(me([]), 'liquifyingburst', plain(name)).hits[0].mod), [1, 1, 0, 0], 'strong against Steel'); },
	brainfreeze() { gives('brainfreeze', 10, 'foe', { status: 'frz' }, target(['splash'])); is(['Machamp', 'Garchomp', 'Blissey', 'Toxicroak'].map(name => use(me([]), 'brainfreeze', plain(name)).hits[0].mod), [1, 2, 0, 2], 'Ice and Psychic'); },
	dryingcurse() {
		const types = species => use(me([]), 'dryingcurse', plain(species)).b.foe.getTypes();
		is([types('Slowbro'), types('Milotic'), types('Snorlax')], [['Ghost', 'Psychic'], ['Ghost'], ['Normal']], 'Water becomes Ghost');
	},
	syrupshield() {
		const b = battle(me(['syrupshield']), target(['tackle', 'surf', 'growl'], {}, 'Sitrus Berry'));
		turn(b);
		is([b.me.hp, b.foe.status, b.foe.item], [b.me.maxhp, 'brn', ''], 'protected, burned, and the Berry eaten');
		const c = battle(me(['syrupshield']), target(['surf'], {}, 'Leftovers'));
		turn(c);
		is([c.me.hp, c.foe.status, c.foe.item], [c.me.maxhp, '', 'leftovers'], 'only a touch does that');
		const d = battle(me(['syrupshield']), target(['growl']));
		turn(d);
		is(state(d, 'me'), { atk: -1 }, 'not against status moves');
		const e = rig(battle(me(['syrupshield']), target(['tackle'])), 99);
		turn(e);
		e.asked.length = 0;
		turn(e);
		ok(e.asked.includes('1/3'), 'a third the next time');
	},
	magnetpulse() {
		const b = battle(me(['magnetpulse', 'splash']), target(['thunderbolt', 'splash']));
		ok(turn(b).includes('|cant|p2a: Slowbro|move: Magnet Pulse'), 'no Electric move');
		const cant = () => b.foe.getMoves().find(m => m.id === 'thunderbolt').disabled;
		const seen = [];
		for (let i = 0; i < 4; i++) { seen.push(!!cant()); turn(b, 'move 2', 'move 2'); }
		is(seen, [true, true, true, false], 'for four turns');
		spread('magnetpulse', FOES);
	},
	motherswarmth() {
		const b = battle([me(['motherswarmth']), me(['splash'])], target(['tackle', 'growl']));
		b.me.setStatus('par'); b.p1.pokemon[1].setStatus('brn');
		turn(b);
		is([b.me.hp, b.p1.pokemon.map(p => p.status)], [b.me.maxhp, ['', '']], 'protected, the party cured');
		const c = battle(me(['motherswarmth']), target(['growl']));
		turn(c);
		is(state(c, 'me'), {}, 'from status moves too');
	},
	interstellarrays() {
		const b = use(me([]), 'interstellarrays', target(['splash'], { ability: 'Regenerator' })).b;
		ok(b.foe.volatiles.gastroacid && b.foe.ignoringAbility(), 'its Ability is gone');
		ok(!use(me([]), 'interstellarrays', mon('Aegislash')).b.foe.volatiles.gastroacid, 'not one that cannot be');
		spread('interstellarrays', FOES);
	},
	regrowth() { const b = battle(me(['regrowth']), target()); b.me.sethp(50); turn(b); is([b.me.hp - 50, state(b, 'me')], [Math.round(b.me.maxhp / 4), { spa: 1 }], 'a quarter and Sp. Atk +1'); is(state(once('regrowth', 99, target()), 'me'), { spa: 1 }, 'at full HP too'); },
	tribaltoxins() {
		const at = species => state(once('tribaltoxins', 99, target(), plain(species)), 'foe');
		is([at('Machamp'), at('Alakazam'), at('Mew')], [{ def: -2, status: 'psn' }, { spd: -2, status: 'psn' }, { status: 'psn' }], 'by the higher attacking stat');
		is(state(once('tribaltoxins', 99, plain('Venusaur')), 'foe'), {}, 'not a Grass type: a powder');
	},
	danceoff() { const b = once('danceoff', 99, target(['splash', 'tackle'])); ok(b.foe.volatiles.taunt, 'taunted'); ok(!b.choose('p2', 'move 1'), 'attacks only'); },
	beaconbarrage() {
		const power = species => { const b = battle(me(['beaconbarrage']), plain(species)); let seen; const own = b.runEvent; b.runEvent = function (id, ...rest) { const out = own.call(this, id, ...rest); if (id === 'BasePower') seen = out; return out; }; turn(b); return seen; };
		is([power('Slowbro'), power('Blissey'), power('Machamp')], [146, 110, 110], '1.33x where it is resisted');
	},
	lethargicwhap() {
		const power = species => { const b = battle(me(['lethargicwhap']), plain(species)); let seen; const own = b.runEvent; b.runEvent = function (id, ...rest) { const out = own.call(this, id, ...rest); if (id === 'BasePower') seen = out; return out; }; turn(b); return seen; };
		is([power('Registeel'), power('Blissey')], [150, 75], 'double where it is resisted');
	},
	volcanicslide() { is(['Garchomp', 'Registeel', 'Blissey', 'Charizard', 'Lucario'].map(name => use(me([]), 'volcanicslide', plain(name)).hits[0].mod), [0, 0, 0, 2, 0], 'never resisted'); spread('volcanicslide', FOES); },
	debrisburst() {
		const b = battle(me(['debrisburst']), plain('Blissey', ['softboiled']));
		turn(b);
		const [whole] = [total(b.dealt)];
		is(hazardsOf(b), [{}, { toxicspikes: 1 }], 'one layer');
		turn(b);
		near(total(b.dealt) / whole, 0.5, 'half as strong then', 0.04);
		is(hazardsOf(b)[1], { toxicspikes: 2 }, 'another');
		near(damage(me([]), 'debrisburst', target(), { before: c => c.p1.addSideCondition('toxicspikes', c.foe) }) / damage(me([]), 'debrisburst', target()), 0.5, 'on either side', 0.04);
	},
	jetstreamblast() {
		const b = battle(me(['jetstreamblast']), target());
		b.field.setTerrain('grassyterrain', b.me);
		b.p1.addSideCondition('spikes', b.foe); b.p2.addSideCondition('stealthrock', b.me); b.p2.addSideCondition('reflect', b.foe);
		turn(b);
		is([b.field.terrain, hazardsOf(b)], ['', [{}, { reflect: 1 }]], 'terrain and hazards');
		crits('jetstreamblast', 8);
	},
	tectonicshock() { is(['Slowbro', 'Blastoise', 'Registeel', 'Blissey', 'Swampert'].map(name => use(me([]), 'tectonicshock', plain(name)).hits[0].mod), [1, 1, 1, 0, 1], 'Ground and Electric'); },
	burstingsalve() { is(use(me([], { ability: 'Skill Link' }), 'burstingsalve', target()).hits.length, 5, 'up to five hits'); priority('burstingsalve', 'tackle', 'extremespeed'); },
	automatonmight() {
		const at = terrain => { const { b } = use(me([]), 'automatonmight', [target(), plain('Blissey')], { before: c => { if (terrain) c.field.setTerrain(terrain, c.me); } }); return !!b.foe.trapped; };
		is([at('grassyterrain'), at('')], [true, false], 'traps on Grassy Terrain');
	},
	sobashot() {
		gives('sobashot', 100, 'foe', { spe: -1 });
		const base = weight => dex.moves.get('sobashot').basePowerCallback({}, { getWeight: () => weight });
		is([99, 100, 249, 250, 500, 1000, 2000].map(base), [20, 40, 40, 60, 80, 100, 120], 'by weight');
		ok(b1('sobashot').foe.hp < b1('sobashot').foe.maxhp, 'however evasive');
	},
	airpurify() {
		const b = battle([me(['airpurify']), me(['splash'])], [target(), target()], { doubles: true });
		b.p1.active[1].setStatus('par'); b.foe.setStatus('brn');
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([b.getAllActive().map(p => p.status), state(b, 'me'), !!b.p1.sideConditions.tailwind], [['', '', '', ''], { spa: 2 }, true], 'all of them, a stage for each, and Tailwind');
		is(state(once('airpurify', 99, target()), 'me'), {}, 'nobody to cure');
	},
	heartbreak() {
		const sex = gender => target(['splash'], { gender });
		const at = (roll, foe) => { const b = rig(battle(plain('Machamp', ['heartbreak'], { gender: 'M' }), foe), roll); turn(b); return !!b.foe.volatiles.attract; };
		is([at(9, sex('F')), at(10, sex('F')), at(9, sex('M'))], [true, false, false], '10%, of the opposite gender');
		const d = attract => damage(plain('Machamp', [], { gender: 'M' }), 'heartbreak', sex('F'), { before: b => { if (attract) b.foe.addVolatile('attract', b.me); } });
		near(d(true) / d(false), 2, 'double on an infatuated one');
	},
	blimpinggumption() {
		const b = battle(me(['blimpinggumption']), target());
		ok(turn(b).includes('|-fail|') && !b.dealt.length, 'fails with none');
		b.p1.addSideCondition('spikes', b.foe); b.p1.addSideCondition('spikes', b.foe); b.p2.addSideCondition('spikes', b.me); b.p2.addSideCondition('stealthrock', b.me);
		b.me.sethp(10);
		turn(b);
		is([b.me.hp - 10, total(b.dealt) > 0], [Math.floor(b.me.maxhp / 5 * 3), true], 'a fifth for each kind on each side');
	},
	crimsonsap() {
		const b = battle(me(['crimsonsap', 'splash']), [plain('Ninjask', ['quickattack']), plain('Blissey')]);
		turn(b);
		const f = battle(plain('Shuckle', ['splash', 'crimsonsap']), plain('Ninjask', ['tackle']));
		turn(f, 'move 2');
		is(turn(f).split('\n').find(line => line.startsWith('|move|')).slice(6, 9), 'p1a', 'its moves come one lower');
		turn(b, 'move 2', 'switch 2'); turn(b, 'move 2', 'switch 2');
		ok(!b.p2.active[0].volatiles.crimsonsap, 'until it switches');
	},
	spinysalvo() {
		is(use(me([], { ability: 'Skill Link' }), 'spinysalvo', target()).hits.length, 5, 'up to five hits');
		const kind = species => { const vest = item => total(use(plain(species, [], { ability: 'Skill Link' }), 'spinysalvo', target(['splash'], {}, item)).hits); return vest('Assault Vest') < 0.8 * vest('') ? 'Special' : 'Physical'; };
		is([kind('Machamp'), kind('Alakazam'), kind('Mew')], ['Physical', 'Special', 'Physical'], 'with the higher stat');
	},
	ancienthunt() {
		const base = name => dex.moves.get('ancienthunt').basePowerCallback({ species: dex.species.get(name) });
		is(['Dracostomp', 'Dracostomp-Dream', 'Mew'].map(base), [100, 100, 50], "Dracostomp's");
		only('ancienthunt');
	},
	fortify() {
		const b = battle([me(['fortify']), me(['splash'])], target());
		turn(b);
		is([state(b, 'me'), b.me.trapped], [{ def: 4 }, true], 'Defense +4, and it stays');
		ok(turn(b).includes('|-fail|'), 'not twice');
	},
	mistjet() { recoil('mistjet', 0.3, plain('Blissey')); near(statOf('mistjet', 'me', 'spe'), 2, 'with Speed'); near(statOf('mistjet', 'me', 'atk'), 1, 'not Attack'); },
	burningweb() {
		const b = battle(me(['burningweb', 'splash']), [target(), plain('Blissey')]);
		turn(b);
		is(b.foe.trapped, true, 'trapped the next turn');
		turn(b, 'move 2');
		is(!!b.foe.trapped, false, 'and not after');
	},
	swarmblind() {
		is(state(use(me([]), 'swarmblind', plain('Scizor')).b, 'foe'), { confusion: true }, 'confuses a Bug type');
		is(state(use(me([]), 'swarmblind', target()).b, 'foe'), {}, 'no other');
		through('swarmblind');
		const b = battle([plain('Ninjask', ['swarmblind']), plain('Scizor', ['tackle'])], [plain('Blissey'), plain('Snorlax')], { doubles: true });
		turn(b, 'move 1 1, move 1 2', 'move 1, move 1');
		is(b.dealt.filter(h => h.id === 'tackle').map(h => h.to.species.name), ['Blissey'], "a Bug type's move goes to it");
		const c = battle([plain('Ninjask', ['swarmblind']), plain('Mew', ['tackle'])], [plain('Blissey'), plain('Snorlax')], { doubles: true });
		turn(c, 'move 1 1, move 1 2', 'move 1, move 1');
		is(c.dealt.filter(h => h.id === 'tackle').map(h => h.to.species.name), ['Snorlax'], 'no other');
	},
	riftbreaker() {
		const b = battle(me(['riftbreaker']), target(['protect']));
		ok(turn(b).includes('|-activate|p2a: Slowbro|move: Riftbreaker|[broken] Protect') || total(b.dealt) > 0, 'through Protect');
		ok(total(b.dealt) > 0 && !b.foe.volatiles.protect, 'and breaks it');
	},

	// ---- The Z-Moves, and the Silver Round's.
	luminarflare() { zMove('Invadar', 'Invadium Z', 'interstellarrays', 'Luminar Flare'); is(hitBy('luminarflare', ['Machamp', 'Registeel', 'Blissey', 'Slowbro']), [1, 0, 0, -2], 'Psychic and Fire'); },
	alltostone() { const b = zMove('Petripent', 'Petripentium Z', 'piercingeyes', 'All to Stone'); is(b.foe.getTypes(), ['Rock'], 'they become Rock'); },
	churningchainsaw() {
		const b = zMove('Sawcodil', 'Sawcodilium Z', 'gyroball', 'Churning Chainsaw');
		is(hazardsOf(b), [{}, { gmaxsteelsurge: 1 }], 'steel on the other side');
	},
	silverbullet() {
		only('silverbullet');
		const kind = species => { const vest = item => damage(plain(species), 'silverbullet', target(['splash'], {}, item)); return vest('Assault Vest') < 0.8 * vest('') ? 'Special' : 'Physical'; };
		is([kind('Machamp'), kind('Alakazam'), kind('Mew')], ['Physical', 'Special', 'Special'], 'with the higher stat');
	},
};
/** Against a very evasive one, with a die that misses whatever can. */
const b1 = move => {
	const b = battle(me([move]), target());
	b.foe.boosts.evasion = 6;
	b.randomChance = (a, of) => a >= of;
	turn(b);
	return b;
};
const hitBy = (move, names) => names.map(name => { const b = battle(me(['splash']), plain(name)); b.actions.useMove(move, b.me, { target: b.foe }); return b.dealt[0].mod; });
/** The Pokemon turns this move into that one with its crystal, and nobody else does. */
const zMove = (species, item, from, to) => {
	const b = battle(plain(species, [from], {}, item), wall());
	is(b.me.side.activeRequest.active[0].canZMove[0].move, to, 'is offered');
	const log = turn(b, 'move 1 zmove');
	ok(log.includes(`|move|p1a: ${species}|${to}|`) && total(b.dealt) > 0, 'and hits');
	is(battle(me([from], {}, item), wall()).me.side.activeRequest.active[0].canZMove, undefined, 'for nobody else');
	return b;
};
kit.run(TESTS, Object.keys(MOVES), 'moves');

/** How much more a move does with the Ability than without. */
const ratio = (move, ability = kit.now, foe = target(), options = {}, species = 'Mew') => {
	const at = a => damage(plain(species, [], { ability: a }), move, foe, options);
	return at(ability) / at('No Ability');
};
/** The same for what its holder takes. */
const taken = (move, species = 'Mew', by = 'No Ability', ability = kit.now) => {
	const at = a => damage(me([], { ability: by }), move, plain(species, ['splash'], { ability: a }));
	return at(ability) / at('No Ability');
};
const raises = (moves, by, others = ['surf']) => () => {
	for (const move of moves) near(ratio(move), by, move);
	for (const move of others) near(ratio(move), 1, move);
};
/** The -sphere ones: for itself and its ally. */
const aura = (move, other) => () => {
	raises([move], 1.2, [other])();
	const at = ability => { const b = battle([me([move]), me(['splash'], { ability })], [target(), target()], { doubles: true }); turn(b, 'move 1 1, move 1', 'move 1, move 1'); return total(b.dealt); };
	near(at(kit.now) / at('No Ability'), 1.2, "its ally's");
	const foes = ability => { const b = battle(me([move]), target(['splash'], { ability })); turn(b); return total(b.dealt); };
	near(foes(kit.now), foes('No Ability'), "not the foe's");
};
const drawn = (move, boosts) => () => {
	const b = battle(me([move]), target(['splash'], { ability: kit.now }));
	const log = turn(b);
	is([b.foe.hp, state(b, 'foe'), log.includes('|-immune|')], [b.foe.maxhp, boosts, !Object.keys(boosts).length], 'nothing from it');
	const d = battle([me([move]), me(['splash'])], [target(), target(['splash'], { ability: kit.now })], { doubles: true });
	turn(d, 'move 1 1, move 1', 'move 1, move 1');
	is(d.p2.active.map(p => p.hp === p.maxhp), [true, true], "and it takes its ally's");
	ok(damage(me([], { ability: 'Mold Breaker' }), move, target(['splash'], { ability: kit.now })) > 0, 'but for Mold Breaker');
};
const crit = (mine, move, turns = 1) => { const b = battle({ ...mine, moves: [move] }, wall(['splash'])); rig(b, 99); for (let i = 0; i < turns; i++) { b.asked.length = 0; b.dealt.length = 0; turn(b); } return b.dealt.some(h => h.crit) && !b.asked.some(x => /^1\/(24|8|2)$/.test(x)) ? 1 : +(b.asked.find(x => /^1\/(24|8|2|1)$/.test(x)) || '/0').split('/')[1]; };

const AB = {
	orbital() {
		const b = battle([me(['harden', 'earthquake'], { ability: 'Orbital' }), me(['splash'])], plain('Corviknight', ['harden']));
		ok(b.log.includes('|-ability|p1a: Mew|Orbital') && b.field.pseudoWeather.gravity, 'Gravity');
		for (let i = 0; i < 7; i++) turn(b);
		ok(b.field.pseudoWeather.gravity, 'for as long as it stays');
		turn(b, 'move 2');
		ok(b.dealt.length, 'Earthquake hits a Flying type');
		turn(b, 'switch 2');
		ok(!b.field.pseudoWeather.gravity, 'gone with it');
		const two = battle([me(['harden'], { ability: 'Orbital' }), me(['splash'])], plain('Slowbro', ['harden'], { ability: 'Orbital' }));
		turn(two, 'switch 2');
		ok(two.field.pseudoWeather.gravity, 'not while another has it');
	},
	rooted() {
		const b = battle([plain('Corviknight', ['splash'], { ability: 'Rooted' }), me(['splash'])], target(['splash', 'whirlwind', 'earthquake']));
		b.me.sethp(100);
		turn(b);
		is([b.me.hp - 100, !!b.me.trapped], [Math.floor(b.me.maxhp / 16), true], 'a sixteenth, and it stays');
		turn(b, 'move 1', 'move 2');
		is(b.p1.active[0].species.name, 'Corviknight', 'Whirlwind too');
		turn(b, 'move 1', 'move 3');
		ok(b.dealt.length, 'and is on the ground');
	},
	dynamo() {
		const at = (move, lucky) => use(me([], { ability: 'Dynamo' }), move, target(), { lucky }).b.foe.status;
		is([at('tackle', true), at('tackle', false), at('swift', true)], ['par', '', ''], 'by a touch');
		const b = rig(battle(me(['tackle'], { ability: 'Dynamo' }), target()), 99);
		turn(b);
		ok(b.asked.includes('3/10'), '30%');
	},
	specialist() {
		const fast = me([], { ability: 'Specialist' });
		is([crit(fast, 'tackle'), crit(me([]), 'tackle'), crit(fast, 'quickattack')], [2, 24, 24], 'two stages, not with priority');
		is(crit(plain('Shuckle', [], { ability: 'Specialist' }), 'tackle'), 24, 'not after the foe');
	},
	turbogenerator() {
		const at = (move, foe = target()) => { const b = battle(me([move], { ability: 'Turbogenerator' }), foe); b.me.sethp(50); turn(b); return b.me.hp - 50; };
		is([at('thunderbolt'), at('charge'), at('surf'), at('thunderbolt', plain('Garchomp'))], [Math.floor(once('splash').me.maxhp / 6), Math.floor(once('splash').me.maxhp / 6), 0, 0], 'a sixth for an Electric move that works');
	},
	darkarts: raises(['shadowball', 'nightslash'], 1.25),
	snowpacking() {
		near(ratio('tackle', kit.now, target(), { weather: 'snowscape' }), 1.5, 'in snow');
		near(ratio('tackle', kit.now, target(), { weather: 'hail' }), 1.5, 'in hail');
		near(ratio('tackle'), 1, 'not without');
		near(ratio('surf', kit.now, target(), { weather: 'snowscape' }), 1, 'Attack alone');
	},
	exoskeleton() {
		near(taken('rockslide'), 0.5, 'Rock'); near(taken('powergem'), 0.5, 'a special one'); near(taken('closecombat'), 1.5, 'Fighting'); near(taken('surf'), 1, 'the others');
		const b = battle(me(['stealthrock']), [target(), me(['splash'], { ability: 'Exoskeleton' })]);
		turn(b); turn(b, 'move 1', 'switch 2');
		is(b.p2.active[0].maxhp - b.p2.active[0].hp, Math.floor(b.p2.active[0].maxhp / 16), 'half from Stealth Rock');
	},
	breakneck() {
		const first = move => goesFirst(plain('Shuckle', [move], { ability: 'Breakneck' }), plain('Ninjask', ['tackle']));
		is(['tackle', 'aerialace', 'bodyslam', 'lowkick', 'growl'].map(first), [true, true, false, false, false], '60 power or less, but no status move nor one that varies');
	},
	nullspace() {
		const at = (mine, theirs, a, side) => { const b = battle(me(['tackle'], { ability: a }), target(['tackle'])); Object.assign(b.me.boosts, mine); Object.assign(b.foe.boosts, theirs); turn(b); return total(b.dealt.filter(h => h.by === side)); };
		is(at({}, { def: 2 }, 'Null Space', 'p1'), at({}, {}, 'Null Space', 'p1'), "a foe's Defense");
		is(at({}, { atk: 2 }, 'Null Space', 'p2'), at({}, {}, 'Null Space', 'p2'), "and its Attack");
		near(at({ atk: 2 }, {}, 'Null Space', 'p1') / at({}, {}, 'Null Space', 'p1'), 2, 'not its own', 0.06);
	},
	dualinjection() {
		const at = (move, status, lucky = true) => use(me([], { ability: kit.now }), move, target(), { lucky, before: b => { if (status) b.foe.setStatus(status); } }).b.foe.status;
		is([at('tackle', ''), at('tackle', 'par'), at('swift', ''), at('tackle', '', false), at('doublekick', '')], ['psn', '', '', '', 'psn'], 'poison, or a cure');
		const b = rig(battle(me(['tackle'], { ability: kit.now }), target()), 99);
		turn(b);
		ok(b.asked.includes('1/2'), '50%');
	},
	contraction() { near(ratio('tackle'), 1.5, 'first'); near(ratio('surf'), 1, 'Attack alone'); near(ratio('tackle', kit.now, plain('Ninjask'), {}, 'Shuckle'), 1, 'not after the foe'); },
	stonegaze() {
		const at = (move, roll) => { const b = rig(battle(me([move], { ability: kit.now }), target()), roll); turn(b); return b.foe.status; };
		is([at('tackle', 9), at('tackle', 10), at('surf', 9), at('growl', 9)], ['par', '', 'par', ''], '10%');
		is(at('bodyslam', 29), 'par', 'Body Slam keeps its own');
	},
	gritandgrind() {
		const at = (move, foeMove = 'tackle') => { const b = battle(me([move, 'splash'], { ability: kit.now }), target([foeMove])); turn(b); return [b, state(b, 'me')]; };
		const [b, once_] = at('tackle');
		is([once_, at('swift')[1], at('tackle', 'splash')[1]], [{ atk: 1 }, {}, {}], 'hit after a contact move');
		turn(b, 'move 2');
		is(state(b, 'me'), { atk: 1 }, 'until its next move');
	},
	initialfury() {
		const at = (moves, a) => { const b = battle([me(['tackle', 'splash', 'surf'], { ability: a }), me(['splash'])], target()); for (const m of moves) turn(b, m); return total(b.dealt); };
		const is15 = (moves, by, what) => near(at(moves, kit.now) / at(moves, 'No Ability'), by, what);
		is15(['move 1'], 1.5, 'its first move'); is15(['move 3'], 1.5, 'a special one'); is15(['move 1', 'move 1'], 1, 'not the second'); is15(['move 2', 'move 1'], 1, 'nor after another move');
		is15(['move 1', 'switch 2', 'switch 2', 'move 1'], 1.5, 'again after a switch');
	},
	chainstriker() {
		const b = battle(me(['nightslash', 'splash'], { ability: kit.now }), wall(['recover'], { ability: 'No Ability' }));
		b.foe.setAbility('noability');
		const hits = Array.from({ length: 7 }, () => { turn(b); return total(b.dealt); });
		is(hits.map(n => Math.round(n / hits[0] * 10) / 10), [1, 1.1, 1.2, 1.3, 1.5, 2, 2], 'more each time');
		turn(b, 'move 2'); turn(b);
		is(b.dealt[0].damage, hits[0], 'from the start after another move');
	},
	germaphobe: raises(['fatalsyringe', 'cleansingblast'], 1.5),
	tempestwinds: raises(['hurricane', 'windscythe'], 1.2, ['airslash']),
	relentless() {
		const at = hp => { const b = battle(me(['hyperbeam', 'splash'], { ability: kit.now }), [target(), target()]); if (hp) b.foe.sethp(hp); assert_ok(b); return !!b.me.volatiles.mustrecharge; };
		const assert_ok = b => { b.choose('p1', 'move 1'); b.choose('p2', 'move 1'); };
		is([at(1), at(0)], [false, true], 'after a knock-out alone');
	},
	gordianknot() {
		const at = move => { const b = battle(me(['splash'], { ability: kit.now }), [target([move, 'splash']), plain('Blissey')]); turn(b); return b; };
		const b = at('tackle');
		is([b.foe.trapped, !!at('swift').foe.trapped], [true, false], 'after a touch');
		turn(b, 'move 1', 'move 2');
		is(!!b.foe.trapped, false, 'for a turn');
	},
	epidemic() {
		const spe = n => { const b = battle(me(['splash'], { ability: kit.now }), target()); b.p1.totalFainted = n; return b.me.getStat('spe') / b.me.storedStats.spe; };
		near(spe(0), 1, 'none'); near(spe(3), 1.3, 'three'); near(spe(9), 1.5, 'five at most');
	},
	conditioning() {
		const b = battle(me(['tackle', 'swift'], {}), wall(['softboiled'], { ability: kit.now }));
		const hits = [1, 1, 1, 1, 1, 2, 1].map(m => { turn(b, `move ${m}`); return total(b.dealt); });
		is(hits.slice(0, 5).map(n => Math.round(n / hits[0] * 20) / 20), [1, 0.75, 0.5, 0.25, 0.25], 'less each time');
		is(hits[6], hits[0], 'from the start after another');
		near(taken('tripleaxel', 'Blissey'), 1, 'not within one move');
	},
	thornybody() {
		const at = move => { const { b } = use(me([]), move, target(['splash'], { ability: kit.now })); return b.me.maxhp - b.me.hp; };
		is([at('tackle'), at('swift')], [Math.floor(once('splash').me.maxhp / 8), 0], 'an eighth for a touch');
	},
	whiteknight() {
		const b = battle([plain('Snorlax', ['splash'], { ability: kit.now }), me(['splash'])], target(['splash']));
		turn(b, 'switch 2');
		is(b.p1.active[0].species.name, 'Mew', 'not above half');
		b.p1.active[0].sethp(b.p1.active[0].maxhp / 2 - 1);
		turn(b);
		is(b.p1.active[0].species.name, 'Snorlax', 'comes in for it');
		turn(b, 'switch 2'); turn(b);
		is(b.p1.active[0].species.name, 'Mew', 'once');
		const c = battle([me(['splash']), plain('Snorlax', ['splash'], { ability: kit.now })], target());
		c.me.sethp(10);
		turn(c);
		is(c.p1.active[0].species.name, 'Mew', 'not if it was never out');
	},
	adept() {
		near(ratio('tackle', kit.now, plain('Mew')), 1.2, '1.2x'); near(ratio('rockslide'), 1, 'not without contact');
		ok(damage(me([], { ability: kit.now }), 'tackle', target(['splash'], {}, 'Assault Vest')) < 0.7 * damage(me([], { ability: kit.now }), 'tackle', target()), 'special');
	},
	mythicarcher() {
		near(ratio('rockslide', kit.now, plain('Mew')), 1.3, '1.3x'); near(ratio('tackle'), 1, 'not with contact');
		ok(damage(me([], { ability: kit.now }), 'rockslide', target(['splash'], {}, 'Assault Vest')) < 0.7 * damage(me([], { ability: kit.now }), 'rockslide', target()), 'special');
	},
	pantheon() {
		const at = (species, foe) => { const b = battle(plain(species, ['splash'], { ability: kit.now }), plain('Blissey', ['splash'], { ability: foe })); return ['atk', 'def', 'spa', 'spd', 'spe'].filter(s => b.me.getStat(s) / b.me.storedStats[s] > 1.45); };
		is([at('Machamp', kit.now), at('Shuckle', kit.now), at('Ninjask', kit.now), at('Machamp', 'No Ability')], [['atk'], ['def'], ['spe'], []], 'the highest, with another one out');
	},
	frontloadassault() {
		const b = rig(battle([me(['tackle', 'splash'], { ability: kit.now }), me(['splash'])], wall(['splash'])), 99);
		const crits_ = moves => { for (const m of moves) turn(b, m); return b.dealt.some(h => h.crit); };
		is([crits_(['move 2', 'move 1']), crits_(['move 1'])], [true, true], 'from its first attack');
		is(crits_(['switch 2', 'switch 2', 'move 1']), false, 'until it switches, for good');
	},
	phytogenetic: raises(['energyball', 'leafblade'], 1.5),
	malintent() {
		const at = ability => { const b = battle(me(['toxicspikes'], { ability }), target()); turn(b); return hazardsOf(b)[1]; };
		is([at(kit.now), at('No Ability')], [{ toxicspikes: 2 }, { toxicspikes: 1 }], 'both layers');
	},
	symphony: raises(['hypervoice', 'darkmelody'], 1.3),
	envious() {
		const at = boosts => { const b = battle([me(['splash']), plain('Machamp', ['splash'], { ability: kit.now })], target()); Object.assign(b.foe.boosts, boosts); turn(b, 'switch 2'); return b.p1.active[0].boosts.atk; };
		is([at({ spe: 1 }), at({ atk: -1 }), at({})], [1, 0, 0], 'for a raised stat');
	},
	elementacles() {
		const types = move => use(me([], { ability: kit.now }), move).b.me.getTypes();
		is([types('firepunch'), types('icepunch'), types('surf')], [['Fire'], ['Ice'], ['Psychic']], 'a punch of its own type');
		near(ratio('firepunch'), 1.5, 'with STAB');
	},
	electrosphere: aura('thunderbolt', 'surf'),
	volcanicsurge() { is(battle(me(['splash'], { ability: kit.now }), target()).field.terrain, 'volcanicterrain', 'the terrain'); },
	forestsprotection() {
		const at = move => damage(me([]), move, plain('Parasect', ['splash'], { ability: kit.now }));
		is([at('flamethrower'), at('airslash'), at('icebeam') > 0, at('surf') > 0], [0, 0, true, true], 'four times alone');
		is(use(me([]), 'willowisp', plain('Parasect', ['splash'], { ability: kit.now })).b.foe.status, 'brn', 'attacks alone');
		ok(damage(me([], { ability: 'Mold Breaker' }), 'flamethrower', plain('Parasect', ['splash'], { ability: kit.now })) > 0, 'but for Mold Breaker');
	},
	sterilize() {
		is([use(me([], { ability: kit.now }), 'hypervoice').hits[0].type, use(me([], { ability: kit.now }), 'surf').hits[0].type], ['Clean', 'Water'], 'Normal ones are Clean');
		near(ratio('hypervoice'), 1.2, '1.2x'); near(ratio('surf'), 1, 'the others');
	},
	bubblearmor() { const at = move => state(use(me([]), move, target(['splash'], { ability: kit.now })).b, 'foe'); is([at('surf'), at('tackle')], [{ def: 1, spd: 1 }, {}], 'after Water'); },
	insulation() { for (const [move, by] of [['thunderbolt', 0.75], ['flamethrower', 0.75], ['icepunch', 0.75], ['surf', 1]]) near(taken(move), by, move); near(taken('flamethrower', 'Mew', 'Mold Breaker'), 1, 'Mold Breaker'); },
	hydrosphere: aura('waterfall', 'thunderbolt'),
	recoilingrecovery() {
		const at = (move, roll = 0) => { const b = rig(battle(me([move]), target(['splash'], { ability: kit.now })), roll); b.foe.sethp(300); turn(b); return [state(b, 'foe'), b.foe.hp - 300 + total(b.dealt)]; };
		const part = Math.floor(once('splash').foe.maxhp * 0.16);
		is([at('growl'), at('splash'), at('energyball')], [[{}, part], [{}, 0], [{}, part]], 'no drop, and 16%');
		const own = battle(me(['closecombat'], { ability: kit.now }), target());
		turn(own);
		is(state(own, 'me'), { def: -1, spd: -1 }, 'its own drops');
		const i = battle(target(['splash'], { ability: kit.now }), plain('Gyarados', ['splash'], { ability: 'Intimidate' }));
		is(state(i, 'me'), {}, 'Intimidate');
	},
	boostingblessing() {
		const at = (move, hp = 50) => { const b = battle(me([move], { ability: kit.now }), target()); b.me.sethp(hp || b.me.maxhp); turn(b); return state(b, 'me'); };
		is([at('recover'), at('recover', 0), at('gigadrain'), at('swordsdance')], [{ atk: 1, spa: 1 }, {}, {}, { atk: 2 }], 'a status move that heals');
		const b = battle([me(['healpulse'], { ability: kit.now }), me(['splash'])], [target(), target()], { doubles: true });
		b.p1.active[1].sethp(50);
		turn(b, 'move 1 -2, move 1', 'move 1, move 1');
		is(b.p1.active[1].boosts.atk, 1, 'an ally too');
		const c = battle(me(['splash'], { ability: kit.now }), target(['recover']));
		c.foe.sethp(50);
		turn(c);
		is(state(c, 'foe'), {}, "not another's healing");
	},
	dominus() {
		const b = battle(me(['tackle'], { ability: kit.now }), [target(), target()]);
		b.foe.sethp(1);
		b.choose('p1', 'move 1'); b.choose('p2', 'move 1');
		is(Object.values(state(b, 'me')), [2], 'one stat, two stages');
	},
	toxinabsorb: drawn('sludgebomb', { spa: 1 }),
	deepbreath() {
		const b = battle(me(['tackle', 'splash', 'swift'], { ability: kit.now }), [plain('Gengar'), wall(['splash'])]);
		turn(b);
		turn(b, 'move 2', 'switch 2');
		turn(b);
		is(b.dealt[0].crit, true, 'after a failure');
		turn(b);
		is(b.dealt[0].crit, false, 'once');
		const c = battle(me(['tackle'], { ability: kit.now }), plain('Blissey'));
		c.randomChance = (a, of) => a >= of && of !== 100;
		turn(c);
		is(c.dealt.length, 0, 'missed');
		c.randomChance = (a, of) => of === 100;
		turn(c);
		is(c.dealt[0].crit, true, 'after a miss');
	},
	detritivore() {
		const b = battle([me(['splash']), plain('Corviknight', ['splash'], { ability: kit.now })], target());
		for (const id of ['spikes', 'spikes', 'toxicspikes']) b.p1.addSideCondition(id, b.foe);
		b.p2.addSideCondition('stickyweb', b.me); b.p2.addSideCondition('reflect', b.foe);
		b.p1.pokemon[1].sethp(50);
		turn(b, 'switch 2');
		is([hazardsOf(b), b.p1.active[0].hp - 50], [[{}, { reflect: 1 }], Math.floor(b.p1.active[0].maxhp * 0.06 * 4)], 'both sides, 6% a layer');
	},
	lightprojection() {
		const b = battle(mon('Panikyu', '', ['surf', 'splash']), target(['splash', 'tackle']));
		const o = battle(plain('Panikyu', ['surf', 'splash']), target());
		turn(b); turn(o);
		near(total(b.dealt) / total(o.dealt), 1.5, '1.5x');
		is(b.me.species.name, 'Panikyu', 'still whole');
		turn(b, 'move 2', 'move 2');
		is([b.me.species.name, b.me.hp < b.me.maxhp], ['Panikyu-Busted', true], 'busted by a hit that hurt it');
		is(b.me.ability, 'lightprojection', 'keeps the Ability');
	},
	flowstate() {
		const b = battle([me(['splash']), me(['splash'], { ability: kit.now })], target(['growl', 'tackle']));
		turn(b, 'switch 2');
		is(b.p1.active[0].boosts.atk, 0, 'not on its first turn');
		turn(b);
		is(b.p1.active[0].boosts.atk, -1, 'after it');
		const c = battle([me(['splash']), me(['splash'], { ability: kit.now })], target(['tackle']));
		turn(c, 'switch 2');
		ok(total(c.dealt) > 0, 'attacks hit');
	},
	greedygullet() {
		const b = battle(me(['splash', 'spitup', 'swallow'], { ability: kit.now }), target());
		for (let i = 0; i < 4; i++) turn(b);
		is([b.me.volatiles.stockpile.layers, state(b, 'me')], [3, {}], 'three, and no stats');
		turn(b, 'move 2');
		ok(total(b.dealt) > 0, 'Spit Up');
		is(state(b, 'me'), {}, 'nothing lost after');
		is(b.me.volatiles.stockpile.layers, 1, 'and it goes on');
		b.me.sethp(50);
		turn(b, 'move 3');
		ok(b.me.hp > 50, 'Swallow');
		const c = battle(me(['stockpile'], { ability: kit.now }), target());
		turn(c);
		is([c.me.volatiles.stockpile.layers, state(c, 'me')], [2, { def: 1, spd: 1 }], "Stockpile's own still are");
	},
	kicker: raises(['blazekick', 'highjumpkick'], 1.2, ['tackle']),
	cureall() {
		const b = battle([me(['splash'], { ability: kit.now }), plain('Blissey'), plain('Snorlax')], target(['tackle']));
		const [knight, sick, dead] = b.p1.pokemon;
		knight.sethp(1);
		sick.sethp(100); sick.setStatus('brn');
		b.choose('p1', 'move 1'); b.choose('p2', 'move 1');
		is([knight.fainted, sick.hp - 100, sick.status, dead.hp === dead.maxhp], [true, Math.floor(sick.maxhp / 4), '', true], 'the party');
	},
	pioneer() {
		const b = battle([me(['splash'], { ability: kit.now }), me(['splash'])], target());
		const all = () => ['atk', 'def', 'spa', 'spd', 'spe'].map(s => Math.round(b.p1.active[0].getStat(s) / b.p1.active[0].storedStats[s] * 100) / 100);
		is(all(), [1.2, 1.2, 1.2, 1.2, 1.2], 'all of them');
		turn(b);
		is(all()[0], 1.2, 'and stays');
		turn(b, 'switch 2'); turn(b, 'switch 2');
		is(all(), [1, 1, 1, 1, 1], 'until it switches');
	},
	beefguard() {
		drawn('closecombat', {})();
		const heal = ability => { const b = battle([me(['recover']), me(['splash'], { ability })], [target(), target()], { doubles: true }); b.me.sethp(10); turn(b, 'move 1, move 1', 'move 1, move 1'); return b.me.hp - 10; };
		near(heal(kit.now) / heal('No Ability'), 1.2, "its ally's healing");
	},
	pyrosphere: aura('flamethrower', 'surf'),
	elastic() {
		const b = battle(me(['tackle', 'splash'], { ability: kit.now }), wall());
		const slot = b.me.moveSlots[0];
		slot.pp = 1;
		turn(b);
		is(slot.pp, slot.maxpp, 'all of it back');
		slot.pp = 1;
		turn(b);
		is(slot.pp, 0, 'once');
	},
	adaptiveskin() { const at = move => state(use(me([]), move, target(['splash'], { ability: kit.now })).b, 'foe'); is([at('tackle'), at('surf'), at('psyshock')], [{ def: 1 }, { spd: 1 }, { spd: 1 }], 'by the kind of attack'); },
	punchify: raises(['closecombat', 'aurasphere'], 1.5),
	daunt() {
		is(state(battle(me(['splash'], { ability: kit.now }), target()), 'foe'), { spa: -1 }, 'Sp. Atk -1');
		is(state(battle(me(['splash'], { ability: kit.now }), target(['splash'], { ability: 'Clear Body' })), 'foe'), {}, 'not Clear Body');
	},
	intuition() {
		const at = (move, wait) => { const b = rig(battle([me(['splash']), me(['splash'], { ability: kit.now })], target([move, 'splash'])), 0); turn(b, 'switch 2', wait ? 'move 2' : 'move 1'); if (wait) turn(b); const p = b.p1.active[0]; return [p.status, p.boosts.atk]; };
		is([at('growl'), at('nuzzle'), at('growl', true), at('nuzzle', true)], [['', 0], ['', 0], ['', -1], ['par', 0]], 'on its first turn');
	},
	frigid() {
		const at = (move, lucky) => use(me([]), move, target(['splash'], { ability: kit.now }), { lucky }).b.me.status;
		is([at('tackle', true), at('tackle', false), at('swift', true)], ['frz', '', ''], 'by a touch');
		const b = rig(battle(me(['tackle']), target(['splash'], { ability: kit.now })), 99);
		turn(b);
		ok(b.asked.includes('3/10'), '30%');
	},
	scourging: raises(['aquatail', 'elasticwhip', 'powerwhip'], 1.2, ['tackle']),
	harbinger() {
		const at = (move, ability = kit.now) => use(me([], { ability }), move, target(), { lucky: true }).b.foe.status;
		is([at('sludgebomb'), at('poisonpowder'), at('sludgebomb', 'No Ability'), at('willowisp')], ['tox', 'tox', 'psn', 'brn'], 'bad poison');
		const b = battle(me(['toxicspikes', 'splash'], { ability: kit.now }), [target(), plain('Blissey')]);
		turn(b); turn(b, 'move 2', 'switch 2');
		is(b.p2.active[0].status, 'psn', 'not from Toxic Spikes');
		is(use(me(['tackle']), 'tackle', target(['splash'], { ability: 'Poison Point' }), { lucky: true }).b.me.status, 'psn', "nor another's");
	},
	devouringluster: drawn('bugbuzz', { atk: 1, spa: 1 }),
	voidarbiter() {
		near(1 / taken('tackle', 'Blissey'), 1.1, 'Defense', 0.04); near(1 / taken('surf'), 1.1, 'Sp. Def');
		const at = (ability, set) => damage(me([]), 'surf', plain('Mew', ['splash'], { ability }), { before: set });
		for (const set of [b => b.field.setWeather('sandstorm', b.me), b => b.field.setTerrain('grassyterrain', b.me), b => b.field.addPseudoWeather('trickroom', b.me)]) is(at(kit.now, set), at('No Ability', set), 'not with something there');
	},
	pinecloak() {
		const mod = (species, move, by = 'No Ability') => use(me([], { ability: by }), move, plain(species, ['splash'], { ability: kit.now })).hits[0].mod;
		is(['Blissey', 'Garchomp', 'Dragonite', 'Slowbro', 'Dewgong'].map(name => mod(name, 'icebeam')), [-1, -1, -1, -1, -2], 'resisted by any type');
		is([mod('Garchomp', 'icebeam', 'Mold Breaker'), mod('Garchomp', 'dragonclaw')], [2, 1], 'but for Mold Breaker, and Ice alone');
	},
	ignition() {
		const b = battle(me(['flamethrower']), target(['splash'], { ability: kit.now }));
		b.foe.sethp(50);
		turn(b);
		is(b.foe.hp - 50, Math.floor(b.foe.maxhp / 4), 'a quarter');
		ok(turn(battle(me(['flamethrower']), target(['splash'], { ability: kit.now }))).includes('|-immune|'), 'immune at full HP');
	},
	vicarious() {
		const lost = (move, foe = target(), item = '') => { const { b } = use(me([], { ability: kit.now }, item), move, foe); return b.me.maxhp - b.me.hp; };
		is([lost('doubleedge'), lost('highjumpkick', plain('Gengar')), lost('tackle', target(['splash'], { ability: 'Rough Skin' }))], [0, 0, 0], 'recoil, crash and touch');
		ok(lost('struggle') > 0 && lost('tackle', target(), 'Life Orb') > 0, 'Struggle and Life Orb hurt');
	},
	boundlessjoy() {
		const at = (mine, theirs) => { const b = battle(me([mine], { ability: kit.now }), target([theirs])); b.me.sethp(50); turn(b); return b.me.hp - 50; };
		const third = Math.floor(once('splash').me.maxhp / 3);
		is([at('splash', 'growl'), at('splash', 'tickle'), at('swordsdance', 'splash'), at('closecombat', 'splash')], [third, third, 0, third], 'a third for a drop');
		const b = battle([me(['splash'], { ability: kit.now }), me(['splash'])], [target(['featherdance']), target()], { doubles: true });
		b.p1.active[1].sethp(50);
		turn(b, 'move 1, move 1', 'move 1 2, move 1');
		is(b.p1.active[1].hp - 50, third, "an ally's");
	},
};
kit.run(AB, Object.keys(ABILITIES), 'abilities');

// ---- Its items.
const everyItem = items(dex.data.Items);
const holding = (move, item, foe = target(), species = 'Mew', options = {}) => damage(plain(species, [], {}, item), move, foe, options) / damage(plain(species), move, foe, options);
const zStatus = (item, move) => {
	const b = battle(me([move], {}, item), target());
	is(b.me.side.activeRequest.active[0].canZMove[0].move, `Z-${dex.moves.get(move).name}`, 'is offered');
	b.me.boosts.def = -2;
	turn(b, 'move 1 zmove');
	return b;
};
const arceus = (type, item) => { is(battle(mon('Arceus', item, ['splash']), wall()).me.getTypes(), [type], 'Arceus changes with it'); };
const plate = (type, move, item) => () => {
	near(holding(move, item), 1.2, '1.2x'); near(holding('surf', item), 1, 'nothing else');
	is(use(mon('Arceus', item, []), 'judgment').hits[0].type, type, 'Judgment');
	arceus(type, item);
	is(use(me([]), 'knockoff', mon('Arceus', item)).b.foe.item, Dex.toID(item), 'and it keeps it');
};
const memory = (type, item) => () => {
	const { b, hits } = use(mon('Silvally', item, []), 'multiattack');
	is([hits[0].type, b.me.getTypes()], [type, [type]], 'Multi-Attack and its own type');
	is(use(me([]), 'knockoff', mon('Silvally', item)).b.foe.item, Dex.toID(item), 'and it keeps it');
};
const IT = {
	stretchplate: plate('Elastic', 'elasticwhip', 'Stretch Plate'),
	sterileplate: plate('Clean', 'fatalsyringe', 'Sterile Plate'),
	elastiumz() { const b = zStatus('Elastium Z', 'contract'); is(state(b, 'me'), { def: 1, spe: 1 }, 'the drop goes first'); arceus('Elastic', 'Elastium Z'); is(battle(me(['elasticwhip'], {}, 'Elastium Z'), wall()).me.side.activeRequest.active[0].canZMove, undefined, 'no attack'); },
	cleaniumz() { is(state(zStatus('Cleanium Z', 'clearlight'), 'me'), { accuracy: 1 }, 'the drop goes first'); arceus('Clean', 'Cleanium Z'); },
	elasticmemory: memory('Elastic', 'Elastic Memory'),
	cleanmemory: memory('Clean', 'Clean Memory'),
	disinfectingspray() { near(holding('fatalsyringe', 'Disinfecting Spray'), 1.2, 'Clean'); near(holding('surf', 'Disinfecting Spray'), 1, 'nothing else'); },
	bouncyball() { near(holding('elasticwhip', 'Bouncy Ball'), 1.2, 'Elastic'); near(holding('surf', 'Bouncy Ball'), 1, 'nothing else'); },
	stealthew() {
		for (const name of ['Latias-Sanctified', 'Latios-Sanctified']) is(['dragonpulse', 'darkpulse', 'surf'].map(move => Math.round(holding(move, 'Stealth - E.W.', target(), name) * 10)), [12, 12, 10], name);
		near(holding('darkpulse', 'Stealth - E.W.', target(), 'Latias'), 1, 'not another Latias');
	},
	dreamrelic() {
		const b = battle([mon('Dracostomp', 'Dream Relic', ['splash']), me(['splash'])], target(['knockoff']));
		is([b.me.species.name, b.me.ability, b.me.getTypes()], ['Dracostomp-Dream', Dex.toID(dex.species.get('Dracostomp-Dream').abilities[0]), dex.species.get('Dracostomp-Dream').types], 'the Dream form');
		turn(b);
		is(b.me.item, 'dreamrelic', 'which keeps it');
		turn(b, 'switch 2'); turn(b, 'switch 2');
		is(b.p1.active[0].species.name, 'Dracostomp-Dream', 'for good');
		is(battle(me(['splash'], {}, 'Dream Relic'), target()).me.species.name, 'Mew', 'nobody else');
	},
	sawcodiliumz() { TESTS.churningchainsaw(); },
	petripentiumz() { TESTS.alltostone(); },
	invadiumz() { TESTS.luminarflare(); },
	fluffypillow() {
		const at = status => { const b = battle(me(['splash'], {}, 'Fluffy Pillow'), target()); b.me.sethp(50); if (status) b.me.setStatus(status); b.me.statusState.time = 4; const { hp } = b.me; turn(b); return b.me.hp - hp; };
		is([at('slp'), at('')], [Math.floor(once('splash').me.maxhp / 10), 0], 'a tenth, asleep');
	},
	rebixberry() {
		const b = battle([me(['splash'], {}, 'Rebix Berry'), me(['splash'])], target());
		b.me.sethp(50);
		const p = b.me;
		turn(b, 'switch 2');
		is([p.hp - 50, p.item], [Math.floor(p.maxhp / 3), ''], 'a third as it leaves');
		const c = battle([me(['splash'], {}, 'Rebix Berry'), me(['splash'])], target());
		turn(c, 'switch 2');
		is(c.p1.pokemon[1].item, 'rebixberry', 'not at full HP');
	},
	auberberry() {
		const at = (mine, theirs) => { const b = battle(me([mine], {}, 'Auber Berry'), target([theirs])); turn(b); return [state(b, 'me'), b.me.item]; };
		is([at('splash', 'growl'), at('swordsdance', 'splash')], [[{ atk: 1 }, ''], [{ atk: 2 }, 'auberberry']], "another's change alone");
	},
	volcanicseed() {
		const b = battle(me(['volcanicterrain'], {}, 'Volcanic Seed'), target());
		is(b.me.item, 'volcanicseed', 'waits');
		turn(b);
		is([state(b, 'me'), b.me.item], [{ accuracy: 1 }, ''], 'accuracy +1');
		const c = battle([plain('Snorlax', ['volcanicterrain']), me(['splash'], {}, 'Volcanic Seed')], target());
		turn(c); turn(c, 'switch 2');
		is(c.p1.active[0].item, '', 'and as it comes in');
	},
	lavacake() {
		const at = species => { const b = battle(plain(species, ['volcanicterrain'], {}, 'Lava Cake'), target()); b.me.sethp(50); turn(b); return (b.me.hp - 50) / Math.floor(b.me.maxhp / 16); };
		is([at('Mew'), at('Arcanine'), at('Corviknight')], [1, 1, 0], 'a sixteenth on the terrain, on the ground');
	},
	ngunishield() {
		const at = (move, item) => damage(me([]), move, target(['tackle', 'splash'], {}, item));
		near(at('tackle', 'Nguni Shield') / at('tackle', ''), 1 / 1.5, 'Defense', 0.05); near(at('surf', 'Nguni Shield') / at('surf', ''), 1, 'alone');
		const b = battle(me(['splash', 'tackle'], {}, 'Nguni Shield'), target());
		ok(!b.choose('p1', 'move 1') && b.choose('p1', 'move 2'), 'attacks only');
	},
	bagofcaltrops() {
		const b = battle([me(['splash'], {}, 'Bag of Caltrops'), me(['splash'])], target(['tackle']));
		b.me.sethp(1);
		b.choose('p1', 'move 1'); b.choose('p2', 'move 1');
		is(hazardsOf(b), [{}, { spikes: 1 }], 'Spikes');
	},
	toughcandy() {
		const at = move => { const b = battle(plain('Shuckle', ['splash'], {}, 'Tough Candy'), plain('Machamp', [move])); b.me.sethp(60); turn(b); return b; };
		const b = at('dualwingbeat');
		b.me.sethp(60);
		const c = battle(me(['splash'], {}, 'Tough Candy'), plain('Machamp', ['doublehit'], { evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 0, spe: 0 } }));
		c.me.sethp(60);
		const log = turn(c);
		is([c.me.hp, c.me.item, log.includes('|-enditem|p1a: Mew|Tough Candy')], [1, '', true], 'survives the second hit');
		const d = battle(me(['splash'], {}, 'Tough Candy'), plain('Machamp', ['closecombat']));
		d.me.sethp(1);
		d.choose('p1', 'move 1'); d.choose('p2', 'move 1');
		is(d.me.fainted, true, 'not the first');
	},
	meatonbone() {
		const plus = (move, level = 100) => damage(me([], { level }, 'Meat on Bone'), move) - damage(me([], { level }), move);
		is([plus('tackle'), plus('surf'), plus('tackle', 52), plus('doublekick')], [20, 20, 10, 0], '1 for every 5 levels');
	},
	chewyfat() {
		const at = move => { const b = battle(me([move], {}, 'Chewy Fat'), target()); b.me.sethp(50); turn(b); return b.me.hp - 50; };
		is([at('crunch'), at('tackle')], [Math.floor(once('splash').me.maxhp / 8), 0], 'an eighth for a bite');
	},
	rechargepolicy() { const b = battle(me(['hyperbeam', 'tackle'], {}, 'Recharge Policy'), wall()); turn(b); is([state(b, 'me'), b.me.item], [{ def: 2, spd: 2 }, ''], 'both defenses +2'); const c = battle(me(['hyperbeam', 'tackle'], {}, 'Recharge Policy'), wall()); turn(c, 'move 2'); is(c.me.item, 'rechargepolicy', 'not without'); },
	speedometer() {
		const b = rig(battle([me(['tackle', 'splash'], {}, 'Speedometer'), me(['splash'])], [target(), target()]), 99);
		const at = n => { for (let i = 0; i < n; i++) turn(b, 'move 2', 'switch 2'); b.asked.length = 0; b.dealt.length = 0; turn(b); return b.dealt[0].crit || +b.asked.find(x => /^1\/(24|8|2)$/.test(x)).slice(2); };
		is([at(0), at(1), at(1), at(1)], [24, 8, 2, true], 'a stage each');
		turn(b, 'switch 2'); turn(b, 'switch 2');
		is(at(0), 24, 'until it switches');
	},
	silverround() {
		const b = battle(plain('Spionee', ['spinysalvo', 'tackle'], { ability: 'Skill Link' }, 'Silver Round'), wall());
		turn(b);
		is([b.dealt.map(h => h.id), b.me.item], [[...Array(5).fill('spinysalvo'), 'silverbullet'], ''], 'after its Spiny Salvo');
		turn(b);
		is(b.dealt.length, 5, 'once');
		const c = battle(plain('Spionee', ['tackle'], {}, 'Silver Round'), wall());
		turn(c);
		is([c.dealt.length, c.me.item], [1, 'silverround'], 'not after others');
	},
};
kit.run(IT, Object.keys(everyItem), 'items');

// ---- The Megas.
const MEGAS = Object.fromEntries(Object.entries(STONES).map(([id, { name, of }]) => [id, () => {
	const mega = `${of}-Mega`;
	const b = battle(mon(of, name, ['splash']), target(['knockoff']));
	ok(b.me.canMegaEvo, 'can');
	turn(b, 'move 1 mega');
	const s = dex.species.get(mega);
	is([b.me.species.name, b.me.getTypes(), b.me.ability, b.me.item], [mega, s.types, Dex.toID(s.abilities[0]), id], 'does, and keeps its stone');
	ok(ABILITIES[b.me.ability] || dex.abilities.get(b.me.ability).exists, `${b.me.ability} works`);
	ok(!battle(me(['splash'], {}, name), target()).me.canMegaEvo, 'nobody else');
}]));
kit.run(MEGAS, Object.keys(STONES), 'Megas');

// ---- Its two types.
kit.now = 'the types';
{
	const { species } = dex;
	const of = type => partner.speciesOf('sanctified').map(id => species.get(id)).filter(s => s.types.includes(type)).length;
	ok(of('Clean') > 10 && of('Elastic') > 10, `${of('Clean')} Clean and ${of('Elastic')} Elastic ones`);
	const mod = (move, type) => { if (!dex.getImmunity(dex.moves.get(move).type, type)) return 'x'; return dex.getEffectiveness(dex.moves.get(move).type, type); };
	const official = Dex.types.names().filter(type => type !== 'Stellar');
	is([...new Set(official.flatMap(type => ['cleansingblast', 'elasticwhip'].map(move => mod(move, type))))], [0], 'neutral against the official ones');
	console.log(`  ${['Clean', 'Elastic'].map(type => `${type} takes ${[...official, 'Clean', 'Elastic'].map(by => [by, !dex.getImmunity(by, type) ? 0 : 2 ** dex.getEffectiveness(by, type)]).filter(([, x]) => x !== 1).map(x => x.join(' ')).join(', ')}`).join('\n  ')}`);
}

// ---- Who they are.
kit.now = 'the Pokemon';
const validateSet = (set, format = GAME) => { const s = { ...set, evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }; return [s, TeamValidator.get(format).validateSet(s, {})]; };
const theirs = Object.keys(dex.data.Pokedex).filter(id => dex.species.get(id).game === 'sanctified');
{
	is([theirs.length, partner.speciesOf('sanctified').length], [276, 265], '276 of them, 265 to pick');
	is(theirs.filter(id => /-Mega$/.test(dex.species.get(id).name)).length, 9, 'nine Megas');
	is(new Set(theirs.map(id => dex.species.get(id).num + dex.species.get(id).forme)).size, 276, 'each its own number, or a form');
	for (const id of theirs) {
		const s = dex.species.get(id);
		for (const ability of Object.values(s.abilities)) ok(dex.abilities.get(ability).exists && !dex.abilities.get(ability).isNonstandard?.startsWith('Future'), `${s.name}: ${ability}`);
		if (s.battleOnly || s.isMega || s.requiredItem) continue;
		const pool = [...dex.species.getMovePool(id, true)].filter(m => dex.moves.get(m).exists);
		ok(pool.length || s.prevo || s.baseSpecies !== s.name, `${s.name} learns something`);
	}
	for (const name of ['Scarcane-Mega', 'Scarmata-Mega', 'Golurk-Sanctified-Flying']) ok(!dex.species.get(name).exists, `${name} is left out`);
	for (const [table, own] of [['Moves', MOVES], ['Abilities', ABILITIES], ['Items', { ...everyItem, ...STONES }]]) for (const id of Object.keys(own)) for (const d of [Dex, Dex.mod('gen9rp')]) ok(!d.data[table][id], `${id} is not in ${d.currentMod}`);
	for (const id of ['naturepower', 'secretpower', 'camouflage', 'terrainpulse', 'paleowave']) ok(Dex.data.Moves[id] !== dex.data.Moves[id], `${id} elsewhere is as it was`);
	for (const id of ['rebound', 'mountaineer', 'persistent']) is(Dex.data.Abilities[id].isNonstandard, 'CAP', `${id} elsewhere too`);
	for (const type of ['Clean', 'Elastic']) is([dex.types.get(type).exists, Dex.types.get(type).exists, Dex.mod('gen9rp').types.get(type).exists], [true, false, false], `${type} is only here`);
	const set = mon('Panikyu', '', ['protect'], { ability: 'Light Projection' });
	for (const format of ['gen9nationaldex', 'gen9rpou', 'gen9partnerinfinity']) ok(validateSet(set, format)[1], `not for ${format}`);
	const [busted, wrong] = validateSet(mon('Panikyu-Busted', '', ['protect']));
	is([wrong, busted.species], [null, 'Panikyu'], 'Panikyu-Busted goes back to Panikyu, as Mimikyu does');
	for (const name of ['Pikachu', 'Dracostomp-Dream', 'Mewtwo', 'Rampharos-Mega']) ok(validateSet(mon(name, '', ['protect']))[1], `${name} is not picked`);
	for (const id of theirs) {
		const { name } = dex.species.get(id);
		is(dex.species.get(Teams.unpack(Teams.pack([{ name: 'A nickname', species: name, ability: '', item: '', moves: [], nature: '' }]))[0].species).name, name, `${name} packed`);
	}
}

// ---- The server's player reckons with them (src/ai.js).
kit.now = 'the AI';
{
	const { BattleAI } = require('../src/ai');
	const ai = new BattleAI({ difficulty: 'champion' });
	ai.setFormat('[Gen 9] Partner: Sanctified');
	const calc = require('@smogon/calc');
	const gen = new (require('@pkmn/data').Generations)(require('@pkmn/dex').Dex).get(9);
	const one = (name, ability = 'No Ability') => Object.assign(new calc.Pokemon(gen, name, { level: 100, nature: 'Serious', evs: {} }), { ability });
	const does = (from, move, to, a, b) => ai.damagePct(gen, one(from, a), one(to, b), move, new calc.Field()) * one(to).maxHP() / 100;
	const known = (from, move, to, a = 'No Ability', b = 'No Ability') => near(does(from, move, to, a, b), use(mon(from, '', [move], { ability: a }), move, mon(to, '', ['splash'], { ability: b })).damage * 0.925, `${from} (${a})'s ${move} on ${to} (${b})`, 0.06);
	for (const move of ['Mana Strike', 'ES-Punch', 'Twin Trunk Wallop', 'Belly Flop', 'Double Dribble', 'Blinding Shadow', 'Scare', 'Gatling Gum', 'Rubber Tongue', 'Fracture Blitz', 'Beacon Barrage', 'Tectonic Shock', 'Soba Shot', 'Shield Beam', 'Mist Jet', 'Cleansing Blast', 'Elastic Whip']) known('Mew', move, 'Slowbro');
	for (const move of ['Liquifying Burst', 'Brain Freeze', 'Lethargic Whap', 'Volcanic Slide']) known('Mew', move, 'Corviknight');
	for (const [ability, move] of [['Germaphobe', 'Fatal Syringe'], ['Sterilize', 'Hyper Voice'], ['Adept', 'Tackle'], ['Mythic Archer', 'Rock Slide'], ['Contraction', 'Tackle'], ['Dark Arts', 'Shadow Ball'], ['Symphony', 'Hyper Voice']]) known('Mew', move, 'Slowbro', ability);
	for (const [ability, move] of [['Insulation', 'Thunderbolt'], ['Exoskeleton', 'Close Combat'], ['Pine Cloak', 'Ice Beam']]) known('Mew', move, 'Breloom', 'No Ability', ability);
	for (const [ability, move] of [['Ignition', 'Flamethrower'], ['Toxin Absorb', 'Sludge Bomb'], ['Beef Guard', 'Aura Sphere'], ['Devouring Luster', 'Bug Buzz'], ["Forest's Protection", 'Air Slash']]) is(does('Mew', move, 'Breloom', 'No Ability', ability), 0, `no ${move} on ${ability}`);
}
kit.done('partner-sanctified');
process.exit();
