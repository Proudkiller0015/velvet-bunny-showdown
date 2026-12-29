'use strict';
/**
 * Partner: Fields (data/velvet/partner-fields.js): how a field is chosen, and every effect of every field
 * in a real battle.  node test/partner-fields.test.js [field]
 */

const kit = require('./partner-kit.js');
const { ok, is, near, mon, wall, PLAIN, Dex, TeamValidator } = kit;
const FORMAT = 'gen9partnerfields';
const F = require('pokemon-showdown/dist/data/velvet/partner-fields.js');

let here = '';
/** `field` null: the same battle where there are no fields. */
const on = (field, options = {}) => (field === null ? options : { format: FORMAT, preview: b => b.choose('p1', `field ${field}`), ...options });
/** A battle, one use of a move, as in the kit, on the field being tested (or on `field`). */
const battle = (mine, theirs, { field = here, ...options } = {}) => kit.battle(mine, theirs, on(field, options));
const use = (mine, move, foe = wall(), { field = here, ...options } = {}) => kit.use(mine, move, foe, on(field, options));
const turn = kit.turn;
/** The damage here against the damage without a field. */
const times = (mine, move, factor, foe, options, what) => {
	const plain = use(mine, move, foe, { ...options, field: null }).damage;
	ok(plain > 0, `${move} does damage elsewhere`);
	near(use(mine, move, foe, options).damage / plain, factor, what || `${move} deals ${factor}x`);
};
const holder = (extra = {}) => mon('Snorlax', '', ['splash'], { ...PLAIN, ...extra });
const seeded = (extra = {}) => holder({ item: 'Prism Scale', ...extra });
const lost = pokemon => 1 - pokemon.hp / pokemon.maxhp;
const boosts = (pokemon, want, what) => is(Object.fromEntries(Object.entries(pokemon.boosts).filter(([, n]) => n)), want, what);

/** What all fields have: checked from the field's own table, so that the text and the effect agree. */
function basics(id) {
	const field = F.FIELDS[id];
	const types = [field.type].flat();
	const b = battle(holder({ moves: ['naturepower'] }), wall());
	ok(b.log.includes(`|-fieldstart|move: ${field.name}`) && b.log.includes(`|-message|${field.says}`), 'announced');
	ok(turn(b).includes(`|${Dex.moves.get(field.nature).name}|`), 'Nature Power');
	ok(!!b.field.pseudoWeather[id], 'still there');
	const { log, b: after } = use(holder(), 'camouflage');
	ok(types.includes(after.me.getTypes().join()) && log.includes('typechange'), 'Camouflage');
	ok(types.includes(battle(holder({ ability: 'Mimicry' }), wall()).me.getTypes().join()), 'Mimicry');
	ok(use(holder(), 'secretpower').log.includes(`|-anim|p1a: Snorlax|${field.secret.anim}|`), 'Secret Power looks right');
	ok(Dex.moves.get(field.secret.anim).exists, 'a real move to look like');
	ok(F.describe(id).length > 300, 'described');
}
const secret = (foe = wall(), options = {}) => use(holder({ evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }), 'secretpower', foe, { lucky: true, ...options }).b;

const TESTS = {
	junglefield() {
		// The seed: not for the leads, but for whoever comes in later.
		let b = battle([seeded(), seeded()], wall(['tackle']));
		ok(b.me.item === 'prismscale' && !b.me.volatiles.silktrap, 'nothing on turn 0');
		let log = turn(b, 'switch 2');
		ok(log.includes('Prism Scale') && b.p1.active[0].hp === b.p1.active[0].maxhp, 'Silk Trap protects');
		boosts(b.foe, { spe: -1 }, 'Silk Trap slows');
		// Parasite.
		b = battle(holder({ item: 'Binding Band' }), wall());
		turn(b);
		near(lost(b.foe), 0.06, 'Parasite');
		ok(b.me.hp === b.me.maxhp, 'the holder is spared');
		// Falling Foliage: Water takes twice 1/8, and it comes once.
		b = use(holder(), 'nightslash', mon('Blastoise', '', ['splash'], PLAIN)).b;
		near(lost(b.foe) - b.dealt[0].damage / b.foe.maxhp, 1 / 4, 'Falling Foliage');
		// Synapomorphy.
		const bug = (name, extra) => mon(name, '', ['tackle'], { ...PLAIN, ...extra });
		b = battle(bug('Scizor'), wall(), { weather: 'sunnyday' });
		near(b.runEvent('ModifyAtk', b.me, b.foe, null, 1000), 1300, 'the highest stat');
		is(b.runEvent('ModifyDef', b.me, b.foe, null, 1000), 1000, 'only that one');
		b = battle(bug('Ninjask'), wall(), { weather: 'sunnyday' });
		near(b.me.getStat('spe') / b.me.storedStats.spe, 1.5, 'Speed');
		b = battle(bug('Scizor'), wall());
		is(b.runEvent('ModifyAtk', b.me, b.foe, null, 1000), 1000, 'not without the sun');
		// Abilities.
		times(holder({ ability: 'Swarm' }), 'xscissor', 1.5, wall());
		const slow = { before: x => { x.foe.boosts.spe = -1; } };
		times(holder({ ability: 'Tinted Lens' }), 'tackle', 1.3, wall(), slow);
		times(holder({ ability: 'Tinted Lens' }), 'tackle', 1, wall(), {});
		b = battle(holder({ ability: 'Shield Dust' }), wall(['toxic']));
		turn(b);
		ok(b.me.status === 'tox' && b.me.hp === b.me.maxhp, 'Shield Dust is Magic Guard');
		b = battle(mon('Galvantula', '', ['splash'], { ability: 'Compound Eyes' }), wall(['tickle']));
		turn(b);
		boosts(b.me, { atk: -1, def: -1, spa: 4 }, 'Compound Eyes');
		// Emergency Exit: stay, or go.
		for (const [choice, stays] of [['pass', true], ['switch 2', false], ['default', false]]) {
			b = battle([mon('Golisopod', '', ['splash'], { ability: 'Emergency Exit' }), holder()], mon('Snorlax', '', ['seismictoss', 'splash'], PLAIN));
			b.me.hp = Math.floor(b.me.maxhp / 2) + 50;
			turn(b);
			is(b.requestState, 'switch', 'asked');
			is(b.p1.activeRequest.mayStay, [true], 'the request says so');
			ok(b.choose('p1', choice), choice);
			is([b.requestState, b.p1.active[0].species.name], ['move', stays ? 'Golisopod' : 'Snorlax'], choice);
			turn(b, 'move 1', 'move 2');
			is(b.requestState, 'move', 'and not asked again');
		}
		// Moves.
		b = battle([holder(), mon('Pidgeot', '', ['splash'], PLAIN)], wall(['stickyweb', 'splash']));
		turn(b);
		turn(b, 'switch 2', 'move 2');
		boosts(b.p1.active[0], { spe: -1 }, 'Sticky Web in the air');
		b = use(holder(), 'junglehealing', wall(), { before: x => { x.me.hp = 10; x.me.setStatus('brn'); } }).b;
		ok(!b.me.status, 'Jungle Healing cures');
		near(b.me.hp, b.me.maxhp / 2 + 10, 'Jungle Healing');
		b = use(holder(), 'twineedle', mon('Registeel', '', ['splash'], PLAIN), { lucky: true }).b;
		ok(b.p2.sideConditions.spikes?.layers === 1 && b.foe.status === 'tox', 'Twineedle');
		b = use(holder(), 'twineedle', mon('Registeel', '', ['splash'], PLAIN)).b;
		ok(!b.foe.status, 'Twineedle may, not must');
		b = use(holder(), 'spiderweb', [wall(), wall()]).b;
		boosts(b.foe, { def: -1, spd: -1 }, 'Spider Web is Octolock');
		ok(b.p2.activeRequest.active[0].trapped, 'and traps');
		for (const move of ['fellstinger', 'silverwind', 'bugbite', 'skittersmack', 'steamroller']) {
			b = battle(holder({ moves: [move] }), [wall(), wall()]);
			turn(b, 'move 1', 'switch 2');
			const fresh = b.dealt[0].damage;
			turn(b);
			near(fresh / b.dealt[0].damage, 2, move, 0.08);
		}
		const beam = use(holder(), 'signalbeam');
		ok(beam.hits.length === 2, 'Signal Beam hits twice');
		near(beam.hits[0].damage / use(holder(), 'signalbeam', wall(), { field: null }).damage, 50 / 75, 'at 50');
		ok(!!secret().foe.volatiles.partiallytrapped, 'Secret Power traps');
	},

	eclipsefield() {
		// The seed: a faster foe goes after a slower one, until it leaves.
		const quick = mon('Ninjask', '', ['tackle'], PLAIN);
		let b = battle(seeded({ moves: ['tackle'] }), [quick, quick]);
		is(b.me.item, '', 'used up');
		let log = turn(b);
		ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'the foe comes later');
		turn(b, 'move 1', 'switch 2');
		log = turn(b);
		ok(log.indexOf('|move|p1a') > log.indexOf('|move|p2a'), 'not the next one');
		// The sun.
		ok(!use(holder(), 'sunnyday').b.field.weather, 'no sun');
		ok(!battle(mon('Ninetales', '', ['splash'], { ability: 'Drought' }), wall()).field.weather, 'nor by Drought');
		ok(use(holder(), 'raindance').b.field.weather === 'raindance', 'rain is fine');
		for (const move of ['morningsun', 'solarbeam', 'solarblade']) {
			const { b: x, log: said } = use(holder(), move, wall(), { before: y => { y.me.hp = 50; } });
			ok(said.includes('|-fail|p1a') && x.me.hp === 50 && !x.dealt.length && !x.me.volatiles.twoturnmove, move);
		}
		const dark = mon('Umbreon', '', ['splash'], PLAIN);
		times(dark, 'tackle', 1.3, wall(), { before: x => { x.foe.boosts.def = 0; x.foe.boosts.spa = -1; } });
		times(dark, 'tackle', 1, wall(), {});
		// Abilities.
		const first = (mine, foe) => { const said = turn(battle(mine, foe)); return said.indexOf('|move|p1a') < said.indexOf('|move|p2a'); };
		const jet = mon('Ninjask', '', ['aquajet'], PLAIN);
		ok(first(holder({ ability: 'Prankster', moves: ['growl'] }), jet), 'Prankster at +2');
		ok(!first(holder({ ability: 'Prankster', moves: ['tackle'] }), jet), 'status moves only');
		b = use(holder({ ability: 'Moxie' }), 'tackle', [wall(), wall()], { before: x => { x.foe.hp = 1; } }).b;
		boosts(b.me, { atk: 1, spa: 1 }, 'Moxie');
		b = use(holder({ ability: 'Pickpocket' }), 'tackle', wall(['splash'], { item: 'Rocky Helmet' })).b;
		ok(b.me.hp === b.me.maxhp && b.dealt.length === 1, 'Pickpocket has pads');
		// Moves.
		ok(use(holder(), 'nightslash').hits[0].crit, 'Night Slash');
		b = battle([holder({ moves: ['brutalswing'] }), wall()], wall());
		turn(b);
		is(b.requestState, 'switch', 'Brutal Swing');
		ok(first(holder({ moves: ['suckerpunch'] }), jet), 'Sucker Punch at +2');
		boosts(use(holder(), 'honeclaws').b.me, { atk: 2, accuracy: 1 }, 'Hone Claws');
		b = use(holder(), 'moonlight', wall(), { weather: 'sandstorm', before: x => { x.me.hp = 1; x.me.setStatus('brn'); } }).b;
		ok(!b.me.status, 'Moonlight cures');
		near(b.me.hp, b.me.maxhp / 2 - b.me.maxhp / 16, 'and heals half');
		const effective = (foe, extra) => use(holder(), 'thief', mon(foe, '', ['splash'], { ...PLAIN, ...extra })).hits[0].mod;
		is(effective('Snorlax'), 1, 'Thief on no item');
		is(effective('Lucario'), 1, 'even where Dark is weak');
		is(effective('Snorlax', { item: 'Leftovers' }), 0, 'not on an item');
		ok(!!use(holder(), 'beatup').b.foe.volatiles.embargo, 'Beat Up');
		ok(!!secret().foe.volatiles.taunt, 'Secret Power taunts');
	},

	dragonsden() {
		let b = battle(seeded(), wall());
		boosts(b.me, { spe: 1 }, 'the seed');
		is(b.me.item, '', 'used up');
		// Big Nugget: Body Slam has 24 PP. 23, then half.
		b = battle(holder({ moves: ['bodyslam', 'earthquake', 'splash'] }), [wall(), wall()]);
		const pp = () => { b.foe.hp = b.foe.maxhp; return b.me.moveSlots[0].pp; };
		turn(b);
		is([pp(), b.dealt[0].crit], [23, false], 'the first time');
		turn(b);
		is([pp(), b.dealt[0].crit], [11, true], 'again');
		turn(b, 'move 2');
		pp();
		turn(b);
		is([pp(), b.dealt[0].crit], [10, false], 'after another one');
		turn(b, 'move 3');
		turn(b);
		is([pp(), b.dealt[0].crit], [9, false], 'nor after a status move');
		// A critical hit takes the item, an ordinary one doesn't.
		b = battle(holder({ moves: ['wickedblow', 'tackle'] }), wall(['splash'], { item: 'Leftovers' }));
		turn(b, 'move 2');
		is(b.foe.item, 'leftovers', 'an ordinary hit');
		ok(turn(b).includes('|-enditem|p2a: Blissey|Leftovers|[from] move: Knock Off'), 'a critical hit');
		is(b.foe.item, '', 'gone');
		is(use(holder(), 'wickedblow', wall(['splash'], { item: 'Leftovers', ability: 'Sticky Hold' })).b.foe.item, 'leftovers', 'Sticky Hold');
		// Abilities.
		b = battle(mon('Drampa', '', ['splash'], { ability: 'Berserk' }), mon('Snorlax', '', ['seismictoss'], PLAIN));
		b.me.hp = Math.floor(b.me.maxhp / 2) + 50;
		turn(b);
		boosts(b.me, { spa: 2 }, 'Berserk');
		const scales = part => ({ before: x => { x.foe.hp = Math.floor(x.foe.maxhp * part); } });
		times(holder(), 'tackle', 0.5, wall(['splash'], { ability: 'Multiscale' }), scales(0.8), 'Multiscale at 80%');
		times(holder(), 'tackle', 1, wall(['splash'], { ability: 'Multiscale' }), scales(0.75), 'not at 75%');
		times(holder(), 'tackle', 1, wall(['splash'], { ability: 'Multiscale' }), {}, 'once at full HP');
		times(holder(), 'tackle', 1 / 1.5, wall(['splash'], { ability: 'Marvel Scale' }));
		times(holder(), 'tackle', 1, wall(['splash'], { ability: 'Marvel Scale' }), { before: x => x.foe.setStatus('par') }, 'and once with a status');
		const roar = use(holder({ ability: 'Intimidate' }), 'tackle').hits[0];
		is(roar.type, 'Dragon', 'Intimidate');
		// Snorlax loses its STAB (1.5) and has 1.2x power.
		times(holder({ ability: 'Intimidate' }), 'tackle', 1.2 / 1.5);
		// Moves.
		boosts(use(holder(), 'coil').b.me, { atk: 1, def: 2, accuracy: 1 }, 'Coil');
		boosts(use(holder(), 'dracometeor').b.me, { spa: -1 }, 'Draco Meteor');
		is(accuracyOf('dragonrush'), 85, 'Dragon Rush');
		const fairy = use(holder(), 'dragonpulse', mon('Clefable', '', ['splash'], PLAIN)).hits;
		ok(fairy.length === 1 && fairy[0].mod === 0, 'Dragon Pulse on Fairy');
		ok(!use(holder(), 'dragonclaw', mon('Clefable', '', ['splash'], PLAIN)).hits.length, 'other Dragon moves');
		b = secret(wall(), { before: x => { x.me.hp = 1; } });
		near(b.me.hp, b.me.maxhp / 2 + 1, 'Secret Power heals');
	},
};
/** The accuracy a move has here, before stages. */
function accuracyOf(move, mine = holder(), foe = wall(), options = {}) {
	let seen;
	use(mine, move, foe, {
		...options, before: x => {
			if (options.before) options.before(x);
			const { runEvent } = x;
			x.runEvent = function (event, target, source, effect, value, ...rest) {
				if (event === 'ModifyAccuracy' && effect.id === move) seen ??= value;
				return runEvent.call(this, event, target, source, effect, value, ...rest);
			};
		},
	});
	return seen;
}

/** Choosing. */
kit.now = 'choosing';
const played = preview => kit.battle(holder(), wall(), { format: FORMAT, preview });
const up = b => Object.keys(b.field.pseudoWeather).filter(id => F.FIELDS[id]);
is(up(played(b => { ok(b.choose('p1', 'field eclipse'), 'p1 picks'); })), ['eclipsefield'], 'one pick counts');
is(up(played(b => { b.choose('p2', 'field dragonsden'); })), ['dragonsden'], 'whoever makes it');
{
	const seen = new Set();
	for (let i = 0; i < 40; i++) {
		const b = kit.battle(holder(), wall(), { format: FORMAT, seed: [i, 2, 3, 4], preview: x => { x.choose('p1', 'field jungle'); x.choose('p2', 'field dragon'); } });
		seen.add(up(b).join());
		ok(b.log.some(l => /picked Jungle Field/.test(l)) && b.log.some(l => /picked Dragon's Den/.test(l)) && b.log.some(l => /Drawn between them/.test(l)), 'who picked what');
	}
	is([...seen].sort(), ['dragonsden', 'junglefield'], 'two picks: one of them');
	const any = new Set();
	for (let i = 0; i < 300; i++) any.add(up(kit.battle(holder(), wall(), { format: FORMAT, seed: [i, 5, 6, 7] })).join());
	is([...any].sort(), Object.keys(F.FIELDS).sort(), 'no pick: any field');
	let b = played(x => { x.choose('p1', 'field jungle'); x.choose('p1', 'field none'); x.choose('p2', 'field eclipse'); });
	is(up(b), ['eclipsefield'], 'a pick can be taken back');
	ok(!b.choose('p1', 'field jungle'), 'not once the battle is on');
	is(up(b), ['eclipsefield'], 'so it stays');
	ok(!played(x => { ok(!x.choose('p1', 'field nowhere'), 'an unknown field'); }).p1.pickedField, 'is no pick');
	// The input log plays the battle again (a restart of the server does that).
	const again = new kit.Battle({ formatid: FORMAT, seed: b.prngSeed });
	for (const line of b.inputLog) {
		const [, who, what] = /^>(\w+) (.*)$/.exec(line) || [];
		if (who === 'player') again.setPlayer(what.slice(0, 2), JSON.parse(what.slice(3)));
		else if (/^p\d$/.test(who)) again.choose(who, what);
	}
	is(up(again), ['eclipsefield'], 'played again from its input log');
	// Nowhere else.
	for (const format of ['gen9partnereverything', 'gen9nationaldex', 'gen9ou']) {
		b = new kit.Battle({ formatid: format, seed: [1, 2, 3, 4] });
		b.setPlayer('p1', { team: [holder()] });
		b.setPlayer('p2', { team: [wall()] });
		ok(!b.choose('p1', 'field jungle'), `${format} takes no pick`);
		if (b.requestState === 'teampreview') { b.choose('p1', 'default'); b.choose('p2', 'default'); }
		is(up(b), [], `${format} has no field`);
	}
	ok(!Dex.conditions.get('junglefield').exists && !Dex.mod('gen9rp').conditions.get('junglefield').exists, 'other dexes know no field');
}
const team = set => TeamValidator.get(FORMAT).validateTeam([mon('Snorlax', 'Prism Scale', ['bodyslam'], { ability: 'Thick Fat', evs: { hp: 4 }, ...set })]);
is(team(), null, 'a Prism Scale is legal');

const only = process.argv[2];
const all = Object.keys(F.FIELDS).filter(id => !only || id === F.find(only));
kit.run(Object.fromEntries(Object.entries(TESTS).filter(([id]) => all.includes(id)).map(([id, test]) => [id, () => { here = id; basics(id); test(); }])), all, 'fields');
kit.done('partner fields');
