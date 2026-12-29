'use strict';
/**
 * Pokémon Infinity (data/velvet/partner-infinity.js): every move and ability of its Pokemon and of its
 * guest Digimon doing in a battle what its text says, its two types, and who may play where.
 *
 *   node test/partner-infinity.test.js
 */

const kit = require('./partner-kit');
const { Dex, TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use, total } = kit;
const GAME = 'gen9partnerinfinity';
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const { MOVES, ABILITIES } = require('pokemon-showdown/dist/data/velvet/partner-infinity.js');

/** Faster than the wall, and nothing about it matters. */
const me = (moves, extra = {}) => mon('Mew', '', moves, { ...PLAIN, ...extra });
/** One that no type of theirs is lost on. */
const target = (moves = ['splash'], extra = {}) => mon('Slowbro', '', moves, { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 }, ...extra });
const hit = (move, options = {}, foe = target()) => {
	const out = use(me([move]), move, foe, options);
	ok(out.hits.length > 0 && out.damage > 0, 'it hits');
	return out;
};

// ---- The kinds of effect most of them have: it happens when chance has it, and only then.
// (By the log: one frozen by luck thaws by luck.)
const given = log => (/\|-status\|p2a: Slowbro\|(\w+)/.exec(log) || ['', ''])[1];
const status = (move, what) => { is([given(hit(move, { lucky: true }).log), given(hit(move).log)], [what, ''], what); };
const always = (move, check, what) => { const out = hit(move); ok(check(out.b, out), what); };
const sometimes = (move, check, what) => {
	ok(check(hit(move, { lucky: true }).b), what);
	ok(!check(hit(move).b), `not always: ${what}`);
};
const flinch = move => {
	const flinched = lucky => hit(move, { lucky }).log.includes('|cant|p2a: Slowbro|flinch');
	is([flinched(true), flinched(false)], [true, false], 'flinches by chance');
};
/** One stage up is one in eight. */
const crits = move => {
	const crit = id => {
		const b = battle(me([id]), target());
		b.randomChance = (a, of) => of === 100 || of <= 8;
		turn(b);
		return b.dealt[0].crit;
	};
	is([crit(move), crit('swift')], [true, false], 'a high critical hit ratio');
};
const plain = move => {
	const out = hit(move, { lucky: true });
	is([out.b.foe.status, out.b.me.hp], ['', out.b.me.maxhp], 'no status, and nothing lost');
	for (const side of ['me', 'foe']) stages(out.b, side, {}, 'no stat moves');
};
const recoil = (move, part) => { const out = hit(move); near(out.b.me.maxhp - out.b.me.hp, out.damage * part, 'recoil', 0.05); };
const neverMisses = move => { const b = battle(me([move]), target()); b.randomChance = () => false; turn(b); ok(b.dealt.length, 'it does not check accuracy'); };
const misses = move => { const b = battle(me([move]), target()); b.randomChance = () => false; turn(b); ok(!b.dealt.length, 'it can miss'); };
/** What they all are in the mod, where the partner server's data has no entry (partner.test.js has the others). */
const numbers = (move, type, category, basePower, accuracy, pp) => {
	const m = dex.moves.get(move);
	is([m.type, m.category, m.basePower, m.accuracy, m.pp], [type, category, basePower, accuracy, pp], 'its numbers');
};
/** Whom it hits in doubles, in the order of p1a p1b p2a p2b. */
const spread = (move, who) => {
	const b = battle([me([move]), me(['splash'])], [target(), target()], { doubles: true });
	turn(b, `move 1${dex.moves.get(move).target === 'normal' ? ' 1' : ''}, move 1`, 'move 1, move 1');
	is([...b.p1.active, ...b.p2.active].map(p => b.dealt.some(h => h.to === p)), who, 'whom it hits');
	return b;
};
const ALL = [false, true, true, true];
const FOES = [false, false, true, true];
const stages = (b, side, want, what) => is(Object.fromEntries(Object.entries(b[side].boosts).filter(([, n]) => n)), want, what);
/** Its user at the end of the turn. */
const self = (move, want) => { const b = battle(me([move]), target()); turn(b); stages(b, 'me', want, 'its user'); };
/** Doubled against Dig, halved on Grassy Terrain, and it reaches the hole. */
const quake = move => {
	const against = (before, foe = target()) => { const b = battle(me([move, 'splash']), foe); before(b); b.dealt.length = 0; b.choose('p1', 'move 1'); b.choose('p2', 'default'); return total(b.dealt.filter(h => h.by === 'p1')); };
	const base = against(() => {});
	// Dig's user has to be under the ground when the faster one moves: a turn later.
	near(against(b => turn(b, 'move 2', 'move 1'), target(['dig'])) / base, 2, 'Dig');
	near(against(b => b.field.setTerrain('grassyterrain', b.foe)) / base, 0.5, 'Grassy Terrain', 0.04);
	if (dex.moves.get(move).type !== 'Ground') near(against(b => b.field.setTerrain('grassyterrain', b.foe), target(['splash'], { ability: 'Levitate' })) / base, 1, 'not on one that floats');
	spread(move, ALL);
};

const TESTS = {
	thornwhip() { numbers('thornwhip', 'Grass', 'Physical', 50, 95, 15); crits('thornwhip'); },
	dryneedles() {
		const b = battle(me(['dryneedles']), target());
		turn(b);
		ok(b.dealt.length >= 2 && b.dealt.length <= 5, `${b.dealt.length} hits`);
		is(use(me(['dryneedles'], { ability: 'Skill Link' }), 'dryneedles', target()).hits.length, 5, 'up to five');
	},
	barbedtackle() { status('barbedtackle', 'psn'); },
	cactussmash() { status('cactussmash', 'psn'); recoil('cactussmash', 0.33); },
	nostrilflare() {
		const b = battle(me(['nostrilflare'], { evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 0 } }), mon('Ninjask', '', ['quickattack'], PLAIN));
		turn(b);
		is(b.dealt[0].by, 'p1', 'before a Quick Attack');
	},
	nailflick() { crits('nailflick'); },
	dracoblitz() {
		status('dracoblitz', 'brn');
		recoil('dracoblitz', 0.33);
		const b = battle(me(['dracoblitz']), target());
		b.me.setStatus('frz');
		turn(b);
		ok(b.dealt.length && !b.me.status, 'thaws its user');
	},
	cinderbreath() { always('cinderbreath', b => b.foe.boosts.accuracy === -1, 'accuracy -1'); },
	foggystrike() { neverMisses('foggystrike'); },
	nimbusfist() {
		always('nimbusfist', b => b.foe.boosts.accuracy === -1, 'accuracy -1');
		near(use(me(['nimbusfist'], { ability: 'Iron Fist' }), 'nimbusfist', target()).damage / hit('nimbusfist').damage, 1.2, 'a punch', 0.08);
	},
	typhoon() { sometimes('typhoon', b => b.foe.boosts.accuracy === -1, 'accuracy -1'); },
	flashflood() {
		const b = battle(me(['flashflood']), mon('Ninjask', '', ['splash', 'tackle'], PLAIN));
		turn(b, 'move 1', 'move 2');
		is(b.dealt[0].by, 'p1', 'goes first');
	},
	focusedram() { recoil('focusedram', 0.25); },
	thunderslash() { crits('thunderslash'); },
	searingslashinfinity() { crits('searingslashinfinity'); status('searingslashinfinity', 'brn'); },
	venomswipe() { status('venomswipe', 'psn'); },
	faengrush() {
		flinch('faengrush');
		near(use(me(['faengrush'], { ability: 'Strong Jaw' }), 'faengrush', target()).damage / hit('faengrush').damage, 1.5, 'a bite');
	},
	ambush() {
		const b = battle(me(['ambush']), target());
		ok(turn(b).includes('|cant|p2a: Slowbro|flinch'), 'flinches');
		const log = turn(b);
		ok(!b.dealt.length && log.includes('|-fail|p1a'), 'only on the first turn out');
	},
	groomguard() { self('groomguard', { spd: 3 }); },
	tartantrum() { sometimes('tartantrum', b => b.foe.boosts.spe === -1, 'Speed -1'); },
	vanish() { numbers('vanish', 'Ghost', 'Status', 0, true, 5); self('vanish', { evasion: 2 }); },
	eevoboost() {
		self('eevoboost', { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 });
		const b = battle(me(['eevoboost']), target(['tackle']));
		turn(b);
		is(b.dealt.length, 1, 'it is hit');
		ok(b.log.findIndex(l => l.startsWith('|move|p2a')) < b.log.findIndex(l => l.startsWith('|move|p1a')), 'after the slower foe');
	},
	bonesweep() { spread('bonesweep', ALL); plain('bonesweep'); },
	brainfreezeinfinity() { numbers('brainfreezeinfinity', 'Psychic', 'Special', 85, 100, 10); status('brainfreezeinfinity', 'frz'); },
	pressurize() { self('pressurize', { spd: 2 }); },
	decapattack() {
		recoil('decapattack', 0.33);
		is(use(me(['decapattack']), 'decapattack', target(['splash'], { ability: 'Bulletproof' })).hits.length, 0, 'Bulletproof stops it');
	},
	kablow() {
		const b = battle([me(['kablow']), me(['splash']), me(['splash'])], [target(), target()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		ok(b.p1.pokemon.some(p => p.fainted), 'its user faints');
		is([b.p2.sideConditions['spikes'].layers, b.p2.sideConditions['toxicspikes'].layers], [1, 1], 'one layer of each, for all it hits');
		ok(!b.p1.sideConditions['spikes'], 'on the other side only');
		is(b.dealt.length, 3, 'everyone around it');
	},
	cosmicray() { flinch('cosmicray'); },
	dejavu() { numbers('dejavu', 'Psychic', 'Special', 105, true, 10); neverMisses('dejavu'); },
	brainstorm() { sometimes('brainstorm', b => b.me.boosts.spa === 1, 'Sp. Atk +1'); },
	astralshot() {
		const b = battle(me(['astralshot']), mon('Ninjask', '', ['tackle'], PLAIN));
		turn(b);
		is([b.dealt[0].by, b.dealt[0].type], ['p1', 'Cosmic'], 'goes first');
	},
	cometshower() { flinch('cometshower'); },
	bigbang() { three('bigbang'); spread('bigbang', ALL); },
	hm04() {
		numbers('hm04', '???', 'Physical', 58, 50, 19);
		const b = battle(me(['hm04', 'splash']), target());
		ok(!b.me.getMoveData('hm04') || b.me.getMoveData('hm04').maxpp === 19, 'no PP Ups');
		turn(b);
		ok(b.dealt.length, 'it hits');
		is(b.p1.activeRequest.active[0].moves[0].id, 'recharge', 'and recharges');
		misses('hm04');
	},
	hm05() { numbers('hm05', '???', 'Special', 102, 38, 9); plain('hm05'); misses('hm05'); noType('hm05'); },
	tm53() { numbers('tm53', '???', 'Special', 160, 53, 30); plain('tm53'); misses('tm53'); noType('tm53'); },

	vulcanshammer() {
		status('vulcanshammer', 'brn');
		const b = battle(me(['vulcanshammer']), target());
		b.foe.setStatus('frz');
		turn(b);
		is(b.foe.status, '', 'thaws the target');
	},
	boombubble() { flinch('boombubble'); },
	airslam() { status('airslam', 'par'); },
	heavensknuckle() { plain('heavensknuckle'); misses('heavensknuckle'); },
	poisonbubbles() { status('poisonbubbles', 'psn'); },
	fincutter() { crits('fincutter'); },
	evilwing() { status('evilwing', 'par'); },
	devilsdeed() { self('devilsdeed', { atk: 1, spe: 1 }); },
	pagefault() {
		const b = battle(me(['pagefault', 'splash']), target());
		b.sample = list => list[0];
		turn(b);
		ok(b.me.volatiles['lockedmove'], 'locked in');
		for (let i = 0; i < 3 && b.me.volatiles['lockedmove']; i++) { b.foe.sethp(b.foe.maxhp); turn(b); }
		ok(b.me.volatiles['confusion'] && !b.me.volatiles['lockedmove'], 'confused after');
	},
	cablecrusher() {
		neverMisses('cablecrusher');
		const b = battle(me(['cablecrusher', 'splash']), [target(), target()]);
		turn(b);
		is(b.foe.maxhp - b.foe.hp - b.dealt[0].damage, Math.floor(b.foe.maxhp / 8), 'bound for 1/8');
		ok(b.foe.trapped, 'and trapped');
	},
	bugblaster() { sometimes('bugblaster', b => b.foe.boosts.atk === -1, 'Attack -1'); },
	virusskater() { always('virusskater', b => b.me.boosts.spe === 1, 'Speed +1'); },
	webwrecker() { quake('webwrecker'); },
	blueblaster() { always('blueblaster', b => b.foe.boosts.spe === -1, 'Speed -1'); spread('blueblaster', FOES); },
	concertcrush() {
		const b = battle([me(['concertcrush']), me(['splash'])], [target(), target()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([...b.p1.active, ...b.p2.active].map(p => [p.boosts.atk, p.boosts.spa]), [[0, 0], [-1, -1], [-1, -1], [-1, -1]], 'everyone around it');
		const quiet = battle(me(['concertcrush']), target(['splash'], { ability: 'Soundproof' }));
		turn(quiet);
		is(quiet.foe.boosts.atk, 0, 'a sound');
	},
	darknetwork() { always('darknetwork', b => b.me.boosts.spa === -2, 'Sp. Atk -2'); },
	novablast() {
		status('novablast', 'brn');
		near(use(me(['novablast'], { ability: 'Mega Launcher' }), 'novablast', target()).damage / hit('novablast').damage, 1.5, 'a pulse');
	},
	iceslash() { crits('iceslash'); },
	excalibur() { neverMisses('excalibur'); },
	deathnail() {
		const b = battle(me(['deathnail']), target());
		for (const screen of ['reflect', 'lightscreen', 'auroraveil', 'arenitewall']) b.p2.addSideCondition(screen, b.foe);
		turn(b);
		is(Object.keys(b.p2.sideConditions), [], 'the screens are gone');
		near(total(b.dealt) / hit('deathnail').damage, 1, 'before the damage');
		const immune = battle(me(['deathnail']), wall());
		immune.p2.addSideCondition('reflect', immune.foe);
		turn(immune);
		ok(immune.p2.sideConditions['reflect'], 'not if the target is immune');
	},
	lionsword() { neverMisses('lionsword'); },
	mugencannon() { sometimes('mugencannon', b => b.foe.boosts.accuracy === -1, 'accuracy -1'); },
	beamshield() {
		const b = battle(me(['beamshield', 'splash']), target(['tackle', 'swift']));
		turn(b);
		is([b.me.hp, b.foe.maxhp - b.foe.hp], [b.me.maxhp, Math.floor(b.foe.maxhp / 8)], 'contact costs 1/8');
		turn(b, 'move 2', 'move 1');
		b.foe.sethp(b.foe.maxhp);
		b.me.sethp(b.me.maxhp);
		turn(b, 'move 1', 'move 2');
		is([b.me.hp, b.foe.hp], [b.me.maxhp, b.foe.maxhp], 'nothing without contact');
		b.randomChance = (a, of) => a >= of;
		turn(b, 'move 1', 'move 2');
		ok(b.me.hp < b.me.maxhp, 'not twice running');
	},
	darkshot() { neverMisses('darkshot'); },
	hornbuster() { always('hornbuster', b => b.me.boosts.spe === 1, 'Speed +1'); },
	iceblast() {
		status('iceblast', 'frz');
		const on = (species, move) => use(me([move]), move, mon(species, '', ['splash'], PLAIN)).hits[0].mod;
		is([on('Vaporeon', 'iceblast'), on('Vaporeon', 'icebeam'), on('Glaceon', 'iceblast')], [1, -1, -1], 'super effective on Water');
	},
	nuclearpunch() { sometimes('nuclearpunch', b => b.me.boosts.atk === 1, 'Attack +1'); },
	icewolfclaw() { is(use(me(['icewolfclaw'], { ability: 'Skill Link' }), 'icewolfclaw', target()).hits.length, 5, 'up to five'); spread('icewolfclaw', [false, false, true, false]); },
	garurukick() {
		const b = battle([me(['garurukick']), target()], target());
		b.choose('p1', 'move 1');
		b.choose('p2', 'move 1');
		ok(b.dealt.length && b.requestState === 'switch', 'its user goes');
	},
	gigadestroyer() { is(hit('gigadestroyer').hits.length, 2, 'two hits'); },
	hyperstinkshot() {
		const b = battle(me(['hyperstinkshot', 'swift']), target(['protect', 'splash', 'substitute']));
		turn(b);
		ok(b.foe.hp < b.foe.maxhp, 'through Protect');
		turn(b, 'move 2', 'move 3');
		const { hp } = b.foe;
		turn(b, 'move 1', 'move 2');
		ok(b.foe.hp < hp && b.foe.volatiles['substitute'], 'and past a substitute');
	},
	yuckytongue() { status('yuckytongue', 'par'); },
	nailcrusher() { sometimes('nailcrusher', b => b.foe.boosts.def === -1, 'Defense -1'); },
	omniblast() { three('omniblast'); is(dex.moves.get('omniblast').basePower, 100, 'its power'); },
	terraforce() { quake('terraforce'); },
	supremecannon() { status('supremecannon', 'frz'); spread('supremecannon', FOES); },
	transcendentsword() {
		const b = battle(me(['transcendentsword', 'splash']), target());
		for (const side of [b.p1, b.p2]) for (const what of ['reflect', 'safeguard', 'spikes', 'toxicspikes', 'stealthrock', 'stickyweb']) side.addSideCondition(what, b.foe);
		b.field.setTerrain('mistyterrain', b.foe);
		turn(b);
		is(Object.keys(b.p1.sideConditions).sort(), ['reflect', 'safeguard'], 'the hazards of its own side');
		is([Object.keys(b.p2.sideConditions), b.field.terrain, b.foe.boosts.evasion], [[], '', -1], 'all of the other, the terrain, evasion');
		is(b.me.getMoveData('transcendentsword').pp, 0, 'once');
	},
	infinityarrow() { always('infinityarrow', b => b.foe.status === 'par', 'paralysis'); },
	doublescissorclaw() { sometimes('doublescissorclaw', b => b.foe.boosts.def === -1, 'Defense -1'); },
	dinokick() {
		const with_ = (item, extra = {}) => use(me(['dinokick']), 'dinokick', target(['splash'], { item, ...extra }));
		const [held, none] = [with_('Leftovers'), with_('')];
		near(held.damage / none.damage, 1.5, 'harder on one with an item');
		is([held.b.foe.item, held.log.includes('|-enditem|p2a: Slowbro|Leftovers|[from] move: Dino Kick')], ['', true], 'which goes');
		is(with_('Leftovers', { ability: 'Sticky Hold' }).b.foe.item, 'leftovers', 'not from Sticky Hold');
	},
	compostbomber() { status('compostbomber', 'psn'); spread('compostbomber', ALL); },
	necromagic() {
		const b = battle(me(['necromagic']), target());
		b.me.sethp(50);
		turn(b);
		near(b.me.hp - 50, total(b.dealt) / 2, 'half of it back');
	},
	anvilsmash() { quake('anvilsmash'); },
	pepperbreath() { status('pepperbreath', 'brn'); },

	purefocus() {
		const with_ = (ability, move) => use(me([move], { ability }), move, target()).damage;
		near(with_('Pure Focus', 'swift') / with_('No Ability', 'swift'), 2, 'twice the Sp. Atk');
		near(with_('Pure Focus', 'tackle') / with_('No Ability', 'tackle'), 1, 'not the Attack');
	},
};

/** Burn, freeze or paralysis, each of them in its turn, by chance. */
function three(move) {
	const seen = new Set();
	for (let i = 1; i < 30; i++) seen.add(given(hit(move, { lucky: true, seed: [i, 2, 3, 4] }).log));
	is([...seen].sort(), ['brn', 'frz', 'par'], 'one of the three');
	is(given(hit(move).log), '', 'by chance');
}
/** Neutral to everyone, and no STAB for one of no type. */
function noType(move) {
	for (const species of ['Slowbro', 'Skarmory', 'Gengar', 'Clefable']) is(use(me([move]), move, mon(species, '', ['splash'], PLAIN)).hits[0].mod, 0, species);
}

kit.run(TESTS, [...Object.keys(MOVES), ...Object.keys(ABILITIES)], 'the moves and the ability');

// ---- Its two types.
kit.now = 'the types';
{
	const mod = (move, species) => { const [h] = use(me([move]), move, mon(species, '', ['splash'], PLAIN)).hits; return h ? h.mod : 'immune'; };
	is(['flamethrower', 'swift', 'psychic', 'astralshot'].map(move => mod(move, 'Arkhaos')), ['immune', -1, 0, 0], 'attacks on a Cosmic type');
	is(['Clefable', 'Blissey', 'Mewtwo', 'Skarmory', 'Oculeus'].map(species => mod('astralshot', species)), [1, 1, -1, 0, -1], 'its own on others');
	is(['flamethrower', 'shadowball', 'closecombat', 'earthquake', 'psychic', 'astralshot'].map(move => mod(move, 'Vareon')), [0, 0, 0, 0, 0, 0], 'attacks on a Neutral one');
	const b = battle(mon('Vareon', '', ['surf'], { ability: 'Protean' }), target());
	turn(b);
	is(b.me.getTypes(), ['Water'], 'which Protean changes as any other');
}

// ---- Who they are.
kit.now = 'the Pokemon';
const validateSet = (set, format) => TeamValidator.get(format).validateSet({ ...set, evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }, {});
const theirs = partner.speciesOf('infinity');
{
	is(theirs.length, 68, '68 of them');
	is(theirs.filter(id => dex.species.get(id).forme === 'Egho').length, 19, '19 Egho forms');
	is(dex.species.get('Tangrowth-Egho').abilities[1], 'Lightning Rod', 'spelled right');
	const missing = dex.species.get('MissingNo.-I');
	is([missing.baseSpecies, missing.forme, missing.num], ['MissingNo.-I', '', -8915], 'MissingNo.-I is one of its own');
	ok(!dex.species.getMovePool('missingnoi').has('tm24'), 'without the move that has no PP');
	ok(dex.species.get('Obsideon-I').types[0] === 'Rock' && dex.species.get('Obsideon').types[0] !== 'Rock', "Obsideon-I, and not Daybreak's Obsideon");
	is(new Set(theirs.map(id => dex.species.get(id).num)).size, 68, 'a number each');
	for (const id of theirs) {
		const s = dex.species.get(id);
		const moves = [...dex.species.getMovePool(id, true)].filter(m => MOVES[m]).slice(0, 4);
		const set = mon(s.name, '', moves.length ? moves : ['return'], { gender: s.gender });
		for (const format of [GAME, kit.FORMAT]) is(validateSet(set, format), null, `${s.name} with ${set.moves}`);
		for (const format of ['gen9nationaldex', 'gen9rpou', 'gen9partnerrejuvenationreborn']) ok(validateSet(set, format), `${s.name} is not for ${format}`);
	}
	ok(validateSet(mon('Pikachu', '', ['thunderbolt']), GAME), 'nor are the official ones for it');
	for (const id of [...Object.keys(MOVES), ...Object.keys(ABILITIES)]) for (const d of [Dex, Dex.mod('gen9rp')]) ok(!d.data.Moves[id] && !d.data.Abilities[id], `${id} is not in ${d.currentMod}`);
	// Dig and Grassy Terrain are this mod's own copies.
	for (const id of ['dig', 'grassyterrain']) ok(Dex.data.Moves[id] !== dex.data.Moves[id], `${id} elsewhere is as it was`);
}

// ---- The server's player reckons with them (src/ai.js).
kit.now = 'the AI';
{
	const { BattleAI } = require('../src/ai');
	const ai = new BattleAI({ difficulty: 'champion' });
	ai.setFormat('[Gen 9] Partner: Infinity');
	const calc = require('@smogon/calc');
	const gen = new (require('@pkmn/data').Generations)(require('@pkmn/dex').Dex).get(9);
	const one = name => new calc.Pokemon(gen, name, { level: 100, nature: 'Serious', ability: 'No Ability', evs: {} });
	const does = (from, move, to) => ai.damagePct(gen, one(from), one(to), move, new calc.Field()) * one(to).maxHP() / 100;
	const rolled = (from, move, to) => use(mon(from, '', [move], PLAIN), move, mon(to, '', ['splash'], PLAIN)).damage * 0.925;
	for (const [from, move, to] of [['Mew', 'Ice Blast', 'Vaporeon'], ['Arkhaos', 'Cosmic Ray', 'Clefable'], ['Oculeus', 'Deja-vu', 'Arkhaos'], ['MissingNo.-I', 'HM05', 'Lukagon'], ['Snosquatch', 'Brain Freeze-Infinity', 'Vareon']]) near(does(from, move, to), rolled(from, move, to), `${from}'s ${move} on ${to}`, 0.05);
	is(does('Charizard-Egho', 'Flamethrower', 'Arkhaos'), 0, 'no Fire on a Cosmic type');
}
kit.done('partner-infinity');
process.exit();
