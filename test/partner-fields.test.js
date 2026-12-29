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
	thunderingplateau() {
		const spark = mon('Jolteon', '', ['thunderbolt'], PLAIN);
		const quake = mon('Golem', '', ['splash'], PLAIN);
		ok(!!battle(seeded(), wall()).me.volatiles.charge, 'the seed');
		// Charge goes through Ground: 2x for Charge, 2x on Rock, 0.25x here.
		let b = battle({ ...spark, item: 'Prism Scale' }, mon('Hippowdon', '', ['splash'], PLAIN));
		turn(b);
		const charged = b.dealt[0].damage;
		const plain = use(spark, 'thunderbolt', mon('Hippowdon', '', ['splash'], PLAIN), { field: null, before: x => { x.foe.setType('Normal'); } }).damage;
		near(charged / plain, 0.5, 'Charge on Ground');
		ok(!use(spark, 'thunderbolt', quake).damage, 'not without Charge');
		// Lightning Strike: three turns in a row, whoever does it.
		b = battle(mon('Jolteon', '', ['thundershock', 'splash'], PLAIN), mon('Jolteon', '', ['thundershock', 'splash'], PLAIN));
		turn(b); turn(b, 'move 2', 'move 1');
		ok(!b.me.volatiles.charge, 'not after two');
		ok(turn(b, 'move 1', 'move 2').includes('Lightning strikes') && b.me.volatiles.charge && b.foe.volatiles.charge, 'after three');
		b = battle(mon('Jolteon', '', ['thundershock', 'splash'], PLAIN), quake);
		turn(b); turn(b, 'move 2'); turn(b); turn(b);
		ok(!b.me.volatiles.charge, 'in a row');
		// Abilities.
		times(holder({ ability: 'Plus' }), 'swift', 1.5);
		times(holder({ ability: 'Minus' }), 'swift', 1.5);
		boosts(battle(holder({ ability: 'Motor Drive' }), wall()).me, { spe: 1 }, 'Motor Drive');
		boosts(battle(holder({ ability: 'Lightning Rod' }), wall()).me, { spa: 1 }, 'Lightning Rod');
		const zapped = (options, move = 'tackle') => use(holder(), move, wall(['splash'], { ability: 'Static' }), options).b.me.status;
		is([zapped({}), zapped({ lucky: true }), zapped({ lucky: true }, 'swift')], ['', 'par', ''], 'Static paralyzes');
		is(use(mon('Jolteon', '', ['splash'], PLAIN), 'tackle', wall(['splash'], { ability: 'Static' }), { lucky: true }).b.me.status, 'brn', 'or burns');
		is(use(holder({ ability: 'Volt Absorb' }), 'thunderbolt', mon('Jolteon', '', ['splash'], PLAIN)).hits[0].mod, 1, 'Volt Absorb');
		is(use(holder(), 'thunderbolt', mon('Jolteon', '', ['splash'], PLAIN)).hits[0].mod, -1, 'only it');
		// Moves.
		is([accuracyOf('boltbeak'), accuracyOf('zapcannon')], [true, 75], 'accuracy');
		b = battle([holder({ moves: ['voltswitch'] }), holder()], wall());
		turn(b);
		b.choose('p1', 'switch 2');
		ok(b.p1.active[0].volatiles.charge, 'Volt Switch');
		b = use(holder(), 'shockwave').b;
		ok(b.foe.volatiles.healblock, 'Shock Wave blocks healing');
		times(holder(), 'shockwave', 1.3);
		times(holder(), 'supercellslam', 1.3);
		is(secret().foe.status, 'par', 'Secret Power');
	},

	starlightarena() {
		let b = battle(seeded({ moves: ['tackle'] }), wall(['tackle']));
		ok(b.log.some(l => l.startsWith('|move|p1a: Snorlax|Wish')) && b.p1.slotConditions[0].wish, 'the seed');
		ok(b.me.volatiles.starpressure, 'and Pressure with it');
		turn(b);
		is(b.foe.moveSlots[0].pp, b.foe.moveSlots[0].maxpp - 2, 'Pressure');
		is(use(holder(), 'tackle').hits[0].type, 'Fairy', 'Normal moves');
		is(use(holder(), 'ember').hits[0].type, 'Fire', 'no other');
		// Starstruck.
		b = battle(holder({ moves: ['bodyslam', 'splash'] }), mon('Registeel', '', ['splash'], PLAIN));
		turn(b);
		const before = b.dealt[0];
		b.foe.setStatus('');
		turn(b, 'move 2');
		b.dealt.length = 0;
		turn(b);
		is(before.mod, -1, 'resisted');
		near(b.dealt[0].damage / before.damage, 2, 'Starstruck');
		ok(b.log.some(l => l.includes('is starstruck')), 'and said');
		// Abilities.
		b = use(mon('Sylveon', '', ['splash'], { ability: 'Pixilate' }), 'moonblast', [wall(), wall()], { before: x => { x.foe.hp = 1; } }).b;
		is(b.me.terastallized, 'Stellar', 'Pixilate');
		boosts(b.me, { spa: 1 }, 'on a knock out');
		is(battle(mon('Victini', '', ['splash'], { ability: 'Victory Star' }), wall()).me.getTypes(), ['Fairy', 'Fire'], 'Victory Star');
		for (const ability of ['Aroma Veil', 'Pastel Veil', 'Sweet Veil']) boosts(battle(holder({ ability }), wall()).me, { spd: 1 }, ability);
		// Moves. (Aromatic Mist needs a partner.)
		b = battle([holder({ moves: ['aromaticmist'] }), holder()], [wall(), wall()], { doubles: true });
		b.p1.active[1].setStatus('par');
		turn(b, 'move 1 -2, move 1', 'move 1, move 1');
		boosts(b.p1.active[1], { spa: 1, spd: 1 }, 'Aromatic Mist');
		is(b.p1.active[1].status, '', 'cures');
		for (const move of ['meteorassault', 'meteorbeam', 'meteormash', 'dracometeor']) {
			b = battle(holder({ moves: [move], item: 'Power Herb' }), wall());
			turn(b);
			is(b.foe.status, 'brn', move);
		}
		b = battle(holder({ moves: ['cosmicpower', 'closecombat'] }), wall(['growl']));
		turn(b); turn(b);
		boosts(b.me, { atk: -1, def: 2, spd: 2 }, 'Cosmic Power keeps the stats');
		turn(b, 'move 2');
		boosts(b.me, { atk: -1, def: 1, spd: 1 }, 'but for what the user does itself');
		boosts(secret().foe, { spa: -1 }, 'Secret Power');
	},

	ringarena() {
		const gritty = n => ({ before: x => { x.me.addVolatile('grit'); x.me.volatiles.grit.stage = n; } });
		const stage = b => b.me.volatiles.grit?.stage || 0;
		is(stage(battle(seeded(), wall())), 2, 'the seed');
		// The five stages.
		const guarded = wall(['splash'], { ability: 'No Ability' });
		const wallUp = n => ({ before: x => { gritty(n).before(x); x.foe.boosts.def = 2; } });
		near(use(holder(), 'tackle', guarded, wallUp(1)).damage / use(holder(), 'tackle', guarded, wallUp(0)).damage, 2, '1: stat changes');
		let b = use(holder(), 'tackle', guarded, { before: x => { gritty(2).before(x); x.me.hp = 100; } }).b;
		near(b.me.hp - 100, b.dealt[0].damage / 6, '2: drains', 0.1);
		is([2, 3].map(n => use(holder(), 'tackle', guarded, gritty(n)).hits[0].crit), [false, true], '3: critical');
		is([3, 4].map(n => accuracyOf('dynamicpunch', holder(), wall(), gritty(n))), [50, true], '4: accurate');
		near(use(holder(), 'tackle', guarded, gritty(5)).damage / use(holder(), 'tackle', guarded, gritty(4)).damage, 1.5, '5: stronger');
		// Where it comes from.
		is(stage(use(holder(), 'focusenergy').b), 2, 'Focus Energy');
		ok(!use(holder(), 'focusenergy').b.me.volatiles.focusenergy, 'instead of critical hits');
		b = use(holder({ item: 'Lansat Berry' }), 'splash', wall(['tackle']), { before: x => { x.me.hp = 60; } }).b;
		is([stage(b), b.me.item], [2, ''], 'Lansat Berry');
		for (const [name, id] of [['Guts'], ['Huge Power'], ['Iron Fist'], ['Limber'], ['Pure Power'], ['Sheer Force'], ['Super Luck']]) is(stage(battle(holder({ ability: name }), wall())), 1, name, id);
		for (const move of ['aerialace', 'brickbreak', 'bulldoze', 'darkestlariat', 'doubleedge', 'flyingpress', 'gigaimpact', 'hammerarm', 'heatcrash', 'heavyslam', 'poweruppunch',
			'revenge', 'slam', 'skyuppercut', 'strength', 'submission', 'superpower', 'takedown', 'workup', 'bellydrum']) is(stage(use(holder(), move).b), 1, move);
		is(stage(use(holder(), 'tackle').b), 0, 'no other');
		b = battle(holder({ moves: ['focusenergy'] }), wall());
		turn(b); turn(b); turn(b);
		is(stage(b), 5, 'no more than 5');
		near(battle(holder({ item: 'Protective Pads' }), wall()).runEvent('ModifySpD', battle(holder({ item: 'Protective Pads' }), wall()).me, null, null, 1000), 1300, 'Protective Pads');
		// Abilities.
		boosts(battle(mon('Ninjask', '', ['splash'], { ability: 'Steadfast' }), wall()).me, { spe: 1 }, 'Steadfast');
		boosts(battle(holder({ ability: 'Steadfast' }), mon('Ninjask', '', ['splash'], PLAIN)).me, {}, 'not when slower');
		b = battle(holder({ ability: 'Guts' }), wall());
		is(b.runEvent('ModifySpD', b.me, null, null, 1000), 1000, 'Guts healthy');
		b.me.setStatus('par');
		is(b.runEvent('ModifySpD', b.me, null, null, 1000), 1500, 'Guts');
		b = battle([holder({ ability: 'Justified' }), holder()], wall());
		boosts(b.me, { def: 1 }, 'Justified');
		turn(b, 'switch 2'); turn(b, 'switch 2');
		boosts(b.me, {}, 'once');
		times(holder({ item: 'Leftovers' }), 'acrobatics', 2);
		b = use(holder(), 'encore', wall(['tackle']), { before: x => { x.foe.lastMove = x.dex.getActiveMove('tackle'); } }).b;
		const elsewhere = use(holder(), 'encore', wall(['tackle']), { field: null, before: x => { x.foe.lastMove = x.dex.getActiveMove('tackle'); } }).b;
		is(b.foe.volatiles.encore.duration, elsewhere.foe.volatiles.encore.duration + 3, 'Encore');
		boosts(secret().foe, { def: -1 }, 'Secret Power');
	},

	volcanictop() {
		boosts(battle(seeded(), wall()).me, { spa: 1 }, 'the seed');
		for (const move of ['bulldoze', 'earthquake', 'eruption', 'lavaplume', 'magmastorm', 'magnitude', 'stompingtantrum']) {
			const { b, log } = use(mon('Blastoise', '', ['splash'], PLAIN), move, mon('Snorlax', '', ['splash'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 } }));
			ok(log.includes('caused the volcano to erupt'), move);
			near(lost(b.me), 1 / 16, `${move}: the user, a Water type`, 0.1);
		}
		ok(!use(holder(), 'flamethrower').log.includes('erupt'), 'no other move');
		is(battle(holder(), wall(), { weather: 'sunnyday' }).field.weatherState.duration, 7, 'the sun');
		is(use(holder({ item: 'Heat Rock' }), 'sunnyday').b.field.weatherState.duration, 7, 'with a Heat Rock, 8');
		is(battle(holder(), wall(), { weather: 'raindance' }).field.weatherState.duration, 5, 'not the rain');
		const hot = options => use(holder(), 'tackle', wall(['splash'], { ability: 'Flame Body' }), options).b;
		is([hot({}).me.status, hot({ lucky: true }).me.status], ['', 'brn'], 'Flame Body');
		// Its own 3 in 10 fails, then 3 in 7.
		is(use(holder(), 'tackle', wall(['splash'], { ability: 'Flame Body' }), { before: x => { x.randomChance = (a, of) => of === 100 || of === 7; } }).b.me.status, 'brn', 'twice as often');
		times(holder({ ability: 'Solar Power' }), 'swift', 1.5);
		times(holder({ ability: 'Blaze' }), 'ember', 1, wall(), {}, 'Blaze is not active');
		boosts(battle(holder({ ability: 'Magma Armor' }), wall()).me, { def: 1, spd: 1 }, 'Magma Armor');
		is(use(holder(), 'firespin').b.foe.status, 'brn', 'Fire Spin');
		let b = battle(holder({ moves: ['bulldoze', 'temperflare'] }), wall());
		turn(b, 'move 2');
		const cold = b.dealt[0].damage;
		turn(b);
		turn(b, 'move 2');
		near(b.dealt[0].damage / cold, 2, 'Temper Flare');
		turn(b, 'move 2');
		near(b.dealt[0].damage / cold, 1, 'only the turn after');
		b = secret();
		ok(b.foe.volatiles.partiallytrapped?.sourceEffect.id === 'magmastorm', 'Secret Power');
		// Doubles: everybody feels it, once.
		b = battle([holder({ moves: ['lavaplume'] }), holder()], [wall(), wall()], { doubles: true });
		const log = turn(b, 'move 1, move 1', 'move 1, move 1');
		is(log.split('caused the volcano to erupt').length, 2, 'one eruption');
		near(lost(b.p1.active[0]), 1 / 8, 'the user', 0.05);
		// Crests: Typhlosion's second hit is no second eruption, and Entei's Fire moves are not either.
		const crest = use(mon('Typhlosion', 'Typhlosion Crest', ['splash'], PLAIN), 'stompingtantrum');
		is(crest.log.split('caused the volcano to erupt').length, 2, 'Typhlosion Crest');
	},

	skyfield() {
		let b = battle(seeded(), wall());
		is(b.p1.sideConditions.tailwind?.duration, 5, 'the seed: Tailwind for 5 turns');
		boosts(b.me, { def: -1, spd: -1 }, 'and its price');
		for (const weather of ['sunnyday', 'raindance', 'sandstorm', 'snowscape', 'hail']) is(battle(holder(), wall(), { weather }).field.weatherState.duration, 8, weather);
		const first = (mine, foe, before) => { const x = battle(mine, foe); if (before) before(x); const said = turn(x); return said.indexOf('|move|p1a') < said.indexOf('|move|p2a'); };
		const hurt = x => { x.me.hp -= 50; };
		ok(first(holder({ ability: 'Gale Wings', moves: ['peck'] }), mon('Ninjask', '', ['tackle'], PLAIN), hurt), 'Gale Wings');
		is(use(holder({ ability: 'Pressure' }), 'splash', wall(['tackle'])).b.foe.moveSlots[0].pp, 56 - 1, 'Pressure fails');
		boosts(battle(holder({ ability: 'Early Bird' }), wall()).me, { spe: 1 }, 'Early Bird');
		times(holder({ ability: 'Defeatist' }), 'tackle', 2, wall(), { before: x => { x.me.hp = 100; } }, 'Defeatist does no harm');
		b = use(holder(), 'gust', wall(['splash'], { ability: 'Defeatist' })).b;
		ok(!b.dealt.some(hit => hit.by === 'p1' && hit.damage), 'Defeatist: immune to wind');
		boosts(b.foe, { atk: 1 }, 'which raises its Attack');
		boosts(use(holder({ ability: 'Defeatist' }), 'tailwind').b.me, { atk: 1 }, 'and so does Tailwind');
		for (const move of ['bounce', 'fly', 'razorwind']) ok(use(holder(), move).damage > 0, `${move} in one turn`);
		b = use(holder(), 'dualwingbeat', wall(), { lucky: true }).b;
		boosts(b.foe, { def: -2 }, 'Dual Wingbeat');
		is(accuracyOf('dualwingbeat'), true, 'never misses');
		b = use(holder(), 'pluck', wall(['splash'], { item: 'Leftovers' })).b;
		is([b.me.item, b.foe.item], ['leftovers', ''], 'Pluck steals');
		b = use(holder({ item: 'Charcoal' }), 'pluck', wall(['splash'], { item: 'Sitrus Berry' })).b;
		is([b.me.item, b.foe.item], ['charcoal', ''], 'or eats a Berry');
		const dropper = species => mon(species, '', ['skydrop'], { ...PLAIN, nature: 'Serious' });
		b = battle(dropper('Snorlax'), wall());
		turn(b);
		ok(b.foe.volatiles && b.me.volatiles.skydrop, 'Sky Drop carries');
		b.dealt.length = 0;
		turn(b);
		const kept = b.dealt.find(hit => hit.id === 'skydrop').damage;
		const x = battle(dropper('Snorlax'), wall(), { field: null });
		turn(x); x.dealt.length = 0; turn(x);
		near(kept / x.dealt.find(hit => hit.id === 'skydrop').damage, 1.5, 'Sky Drop');
		for (const move of ['icywind', 'silverwind', 'ominouswind', 'fairywind']) is(use(holder(), move, mon('Slowbro', '', ['splash'], PLAIN)).b.me.boosts.spe, 1, move);
		is(use(holder(), 'weatherball').hits[0].type, 'Normal', 'Weather Ball');
		is(use(seeded(), 'weatherball').hits[0].type, 'Flying', 'in Tailwind');
		is(use(seeded(), 'weatherball', wall(), { weather: 'raindance' }).hits[0].type, 'Water', 'in the rain');
		for (const move of ['gust', 'twister']) is([use(holder(), move).hits.length, use(seeded(), move).hits.length], [2, 3], move);
		const swift = mon('Ninjask', '', ['splash'], PLAIN);
		b = battle(swift, wall());
		near(use(swift, 'airslash').damage / use(swift, 'airslash', wall(), { field: null }).damage, 1 + b.me.getStat('spe') / 4 / b.me.storedStats.spa, 'Air Slash', 0.05);
		b = secret(wall(['splash'], {}), { before: y => { y.p1.addSideCondition('spikes', y.foe); } });
		ok(!b.p1.sideConditions.spikes && b.log.some(l => l.startsWith('|move|p1a: Snorlax|Defog')), 'Secret Power uses Defog');
		// Crests: Suicune's Tailwind is for one turn, here too.
		b = battle(mon('Suicune', 'Suicune Crest', ['splash'], PLAIN), wall());
		turn(b);
		ok(!b.p1.sideConditions.tailwind, "Suicune Crest's own Tailwind");
	},

	hauntedgraveyard() {
		ok(battle(seeded(), wall()).foe.volatiles.doom, 'the seed');
		for (const ability of ['Cursed Body', 'Insomnia', 'Perish Body']) ok(battle(holder({ ability }), wall()).foe.volatiles.doom, ability);
		boosts(battle(holder({ ability: 'Rattled' }), wall()).me, { spe: 1 }, 'Rattled');
		// The foe, doomed, knocks out one after another.
		const weak = holder();
		const killer = mon('Mewtwo', '', ['psychic'], { ability: 'Unnerve' });
		let b = battle([seeded(), ...Array(5).fill(weak)], [killer, wall()]);
		const say = [];
		for (let i = 1; i <= 5; i++) {
			b.p1.active[0].hp = 1;
			b.foe.hp = b.foe.maxhp;
			turn(b);
			ok(b.choose('p1', `switch ${i + 1}`), 'the next one');
			const { foe } = b;
			is([!!foe.volatiles.gastroacid, foe.boosts.spa < 0 || foe.boosts.spe < 0, !!foe.volatiles.doomweight, !!foe.volatiles.curse && !!foe.volatiles.healblock], [i >= 1, i >= 2, i >= 3, i >= 4], `Doom ${i}`);
			boosts(b.p1.active[0], i === 5 ? { atk: 1, spa: 1, spe: 1, accuracy: 1 } : {}, `Doom ${i}: the one that came in`);
			say.push(foe.boosts.spe);
		}
		ok(say[4] < say[2], 'its Speed falls every turn');
		b = battle([holder(), holder()], [killer, wall()]);
		b.me.hp = 1;
		turn(b);
		b.choose('p1', 'switch 2');
		ok(!b.foe.volatiles.gastroacid, 'nothing without Doom');
		// Moves.
		is(use(holder(), 'nightshade', mon('Alakazam', '', ['splash'], PLAIN)).damage, 150, 'Night Shade');
		for (const move of ['dazzlinggleam', 'drainingkiss', 'darkpulse', 'spiritbreak', 'hex', 'scaryface', 'shadowclaw']) {
			ok(use(holder(), move, mon('Alakazam', '', ['splash'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 } })).b.foe.volatiles.doom, move);
		}
		for (const move of ['trickortreat', 'forestscurse']) {
			b = battle(holder({ moves: [move] }), wall());
			turn(b);
			ok(b.foe.volatiles.gastroacid && b.foe.getTypes().length === 2, move);
			boosts(b.foe, {}, `${move}: Doom 1`);
			turn(b);
			ok(Object.values(b.foe.boosts).some(n => n < 0), `${move}: Doom 2`);
		}
		ok(use(holder(), 'dreameater').damage > 0, 'Dream Eater');
		const doomed = { before: x => { x.foe.addVolatile('doom', x.me); } };
		b = use(holder(), 'nightmare', wall(), doomed).b;
		ok(b.foe.status === 'slp' && b.foe.volatiles.nightmare, 'Nightmare');
		ok(!use(holder(), 'nightmare').b.foe.status, 'not without Doom');
		const ghost = mon('Dusknoir', '', ['splash'], PLAIN);
		b = use(ghost, 'curse', wall(), doomed).b;
		ok(b.me.hp === b.me.maxhp && b.foe.volatiles.curse, 'Curse for free');
		near(lost(use(ghost, 'curse').b.me), 1 / 2, 'or not');
		for (const move of ['phantomforce', 'shadowforce']) ok(use(holder(), move, mon('Alakazam', '', ['splash'], PLAIN)).damage > 0, move);
		const cluttered = { before: x => { doomed.before(x); x.p1.addSideCondition('spikes', x.foe); x.p2.addSideCondition('stealthrock', x.me); x.field.setTerrain('grassyterrain', x.me); } };
		const psychic = mon('Slowbro', '', ['splash'], PLAIN);
		b = use(holder(), 'ominouswind', psychic, cluttered).b;
		ok(!b.p1.sideConditions.spikes && !b.p2.sideConditions.stealthrock && !b.field.terrain, 'Ominous Wind');
		b = battle(holder({ moves: ['astonish'] }), mon('Lugia', '', ['extremespeed'], PLAIN));
		const log = turn(b);
		ok(log.includes('|cant|p2a: Lugia|flinch'), 'Astonish at +3');
		ok(!turn(b).includes('|cant|p2a: Lugia|flinch'), 'the first turn only');
		ok(secret(psychic).foe.volatiles.curse, 'Secret Power');
		// Doubles: both foes are doomed.
		b = battle([seeded(), holder()], [wall(), wall()], { doubles: true });
		ok(b.p2.active.every(p => p.volatiles.doom), 'both foes');
		// Crests: Spiritomb counts fainted foes as always, and its Hex dooms.
		ok(use(mon('Spiritomb', 'Spiritomb Crest', ['splash'], PLAIN), 'hex', psychic).b.foe.volatiles.doom, 'Spiritomb Crest');
	},

	flowergarden() {
		let b = battle(seeded(), wall());
		ok(b.me.volatiles.ingrain, 'the seed');
		b.me.hp = 1;
		turn(b);
		near(b.me.hp - 1, b.me.maxhp / 8, 'Ingrain');
		b = battle(holder(), mon('Venusaur', '', ['splash'], PLAIN));
		b.field.setTerrain('grassyterrain', b.me);
		b.me.hp = b.foe.hp = 1;
		turn(b);
		is(b.me.hp, 1, 'Grassy Terrain: no Normal type');
		near(b.foe.hp - 1, b.foe.maxhp / 16, 'but a Grass type', 0.1);
		times(holder({ ability: 'Overgrow' }), 'vinewhip', 1.5);
		const cherrim = mon('Cherrim', '', ['splash'], { ability: 'Flower Gift' });
		b = battle(cherrim, wall());
		is(b.me.species.name, 'Cherrim-Sunshine', 'Flower Gift: in bloom');
		is([b.runEvent('ModifyAtk', b.me, b.foe, null, 1000), b.runEvent('ModifySpD', b.me, null, null, 1000)], [1500, 1500], 'Flower Gift');
		b.field.setWeather('raindance', b.foe);
		is(b.me.species.name, 'Cherrim-Sunshine', 'in the rain too');
		b.field.setWeather('sunnyday', b.foe);
		is(b.runEvent('ModifyAtk', b.me, b.foe, null, 1000), 1500, 'once in the sun');
		times(holder(), 'tackle', 1 / 2, wall(['splash'], { ability: 'Grass Pelt' }));
		b = battle(holder({ ability: 'Chlorophyll' }), wall());
		const speed = b.me.getStat('spe');
		b.me.setStatus('par');
		near(b.me.getStat('spe') / speed, 1.5, 'Chlorophyll');
		b.me.setStatus('');
		const jet = mon('Ninjask', '', ['tackle'], PLAIN);
		const log = turn(battle(holder({ moves: ['grassyglide'] }), jet));
		ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'Grassy Glide');
		boosts(use(holder(), 'growth').b.me, { atk: 2, spa: 2 }, 'Growth');
		boosts(use(holder(), 'growth', wall(), { weather: 'sunnyday' }).b.me, { atk: 2, spa: 2 }, 'in the sun');
		boosts(use(mon('Venusaur', '', ['splash'], PLAIN), 'rototiller').b.me, { atk: 2, spa: 2 }, 'Rototiller');
		for (const move of ['leafage', 'leafblade', 'magicalleaf', 'razorleaf', 'hornleech', 'seedbomb']) times(holder(), move, 1.2, wall(), { before: x => { x.random = () => 99; } });
		b = use(holder(), 'leaftornado').b;
		near(lost(b.foe) - b.dealt[0].damage / b.foe.maxhp, 1 / 8, 'Leaf Tornado', 0.05);
		ok(b.p2.activeRequest && b.foe.volatiles.partiallytrapped, 'traps');
		b = use(holder(), 'sweetscent', wall(), { before: x => { x.p1.addSideCondition('spikes', x.foe); x.p2.addSideCondition('reflect', x.foe); x.field.setTerrain('mistyterrain', x.me); } }).b;
		ok(!b.p1.sideConditions.spikes && !b.p2.sideConditions.reflect && !b.field.terrain, 'Sweet Scent');
		boosts(b.foe, { evasion: -2 }, 'and what it always does');
		is(['poisonpowder', 'sleeppowder', 'stunspore'].map(move => accuracyOf(move)), [90, 90, 90], 'powders');
		is(secret().foe.status, 'slp', 'Secret Power');
		// Doubles: Flower Gift is for the partner too, and only once.
		b = battle([cherrim, cherrim], [wall(), wall()], { doubles: true });
		is(b.runEvent('ModifyAtk', b.me, b.foe, null, 1000), 1500, 'two Flower Gifts');
		// Crests: Cherrim's gives Flower Gift by itself, Leafeon's gives Chlorophyll.
		b = battle({ ...cherrim, item: 'Cherrim Crest' }, wall());
		is(b.runEvent('ModifyAtk', b.me, b.foe, null, 1000), 1500, 'Cherrim Crest: once');
	},

	desertfield() {
		boosts(battle(seeded(), wall()).me, { atk: 1 }, 'the seed');
		is(['sandstorm', 'sunnyday', 'snowscape'].map(weather => battle(holder(), wall(), { weather }).field.weatherState.duration), [7, 7, 5], 'weathers');
		for (const move of ['aquaring', 'soak', 'raindance']) {
			const { b, log } = use(holder(), move);
			ok(log.includes('|-fail|') && !b.field.weather && !b.me.volatiles.aquaring && b.foe.hasType('Normal'), move);
		}
		ok(!battle(holder({ ability: 'Drizzle' }), wall()).field.weather, 'Drizzle');
		const sand = { weather: 'sandstorm' };
		const rock = (extra = {}) => wall(['splash'], { ability: 'Solid Rock', ...extra });
		near(use(holder(), 'swift', rock(), sand).damage / use(holder(), 'swift', rock()).damage, 2 / 3, 'Solid Rock');
		near(use(holder(), 'tackle', rock(), sand).damage / use(holder(), 'tackle', rock()).damage, 1, 'special only');
		times(holder(), 'tackle', 1 / 1.5, wall(['splash'], { ability: 'Sand Veil' }), sand);
		let b = use(holder(), 'tackle', wall(['splash'], { ability: 'Sand Spit' })).b;
		ok(b.field.isWeather('sandstorm') && b.p2.sideConditions.arenitewall, 'Sand Spit');
		times(holder({ ability: 'Sand Force' }), 'highhorsepower', 1.3);
		times(holder({ ability: 'Sand Force' }), 'highhorsepower', 1, wall(), sand, 'once in a sandstorm');
		b = use(holder(), 'sandattack', wall(), sand).b;
		ok(b.p1.sideConditions.arenitewall && !b.foe.boosts.accuracy, 'Sand Attack');
		ok(!use(holder(), 'sandattack').b.p1.sideConditions.arenitewall, 'not without a sandstorm');
		is(b.me.moveSlots[0].pp, b.me.moveSlots[0].maxpp - 1, 'its own PP');
		times(holder(), 'dig', 1.25, wall(), { before: x => { if (!x.field.pseudoWeather.desertfield) { x.me.addVolatile('twoturnmove', x.foe, x.dex.getActiveMove('dig')); x.me.addVolatile('dig'); } } });
		b = battle(holder({ moves: ['sandtomb', 'splash'] }), wall());
		turn(b); turn(b, 'move 2');
		boosts(b.foe, { def: -2, spd: -2 }, 'Sand Tomb');
		b = use(holder(), 'sandsearstorm').b;
		ok(b.foe.volatiles.partiallytrapped, 'Sandsear Storm traps');
		boosts(b.foe, { def: -1, spd: -1 }, 'as Sand Tomb');
		const jet = mon('Aerodactyl', '', ['tackle'], PLAIN);
		const quick = options => { const x = battle(holder({ moves: ['bulldoze'] }), jet, options); const log = turn(x); return [log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), x.me.boosts.atk]; };
		is([quick({}), quick(sand)[0]], [[false, 0], true], 'Bulldoze is quick in the sand');
		is(use(holder(), 'bulldoze', wall(), sand).b.me.boosts.atk, -1, 'and lowers Attack');
		b = battle(holder({ moves: ['scorchingsands'] }), mon('Pidgeot', '', ['splash'], PLAIN));
		turn(b);
		ok(b.dealt[0].mod === 0 && b.foe.volatiles.smackdown, 'Scorching Sands');
		times(holder(), 'scald', 2, wall(), { weather: 'sunnyday' });
		times(holder(), 'steameruption', 2, wall(), { weather: 'sunnyday' });
		ok(secret().foe.volatiles.partiallytrapped?.sourceEffect.id === 'sandtomb', 'Secret Power');
		// Crests: Phione's Aqua Ring is no move, and stays.
		ok(battle(mon('Phione', 'Phione Crest', ['splash'], PLAIN), wall()).me.volatiles.aquaring, 'Phione Crest');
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
