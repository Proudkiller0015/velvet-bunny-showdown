'use strict';
/**
 * Partner: Fields (data/velvet/partner-fields.js): how a field is chosen, and every effect of every field
 * in a real battle.  node test/partner-fields.test.js [field]
 */

const kit = require('./partner-kit.js');
const { ok, is, near, mon, wall, PLAIN, Dex, TeamValidator } = kit;
const FORMAT = 'gen9fields';
const F = require('pokemon-showdown/dist/data/velvet/partner-fields.js');

let here = '';
/** `field` null: the same battle where there are no fields. */
const on = (field, options = {}) => (field === null ? options : { format: FORMAT, preview: b => b.choose('p1', `field ${field}`), ...options });
/** A battle, one use of a move, as in the kit, on the field being tested (or on `field`). */
const battle = (mine, theirs, { field = here, ...options } = {}) => kit.battle(mine, theirs, on(field, options));
const use = (mine, move, foe = wall(), { field = here, ...options } = {}) => kit.use(mine, move, foe, on(field, options));
const turn = kit.turn;
/** The damage here against the damage without a field. */
const times = (mine, move, factor, foe, options, what, off) => {
	const plain = use(mine, move, foe, { ...options, field: null }).damage;
	ok(plain > 0, `${move} does damage elsewhere`);
	near(use(mine, move, foe, options).damage / plain, factor, what || `${move} deals ${factor}x`, off);
};
const holder = (extra = {}) => mon('Snorlax', '', ['splash'], { ...PLAIN, ...extra });
const seeded = (extra = {}) => holder({ item: 'Prism Scale', ...extra });
const lost = pokemon => 1 - pokemon.hp / pokemon.maxhp;
const boosts = (pokemon, want, what) => is(Object.fromEntries(Object.entries(pokemon.boosts).filter(([, n]) => n)), want, what);

/** What all fields have: checked from the field's own table, so that the text and the effect agree. */
function basics(id) {
	const field = F.FIELDS[id];
	const types = typeof field.type === 'function' ? ['Fighting'] : [field.type].flat();
	const b = battle(holder({ moves: ['naturepower'] }), wall());
	ok(b.log.includes(`|-fieldstart|move: ${field.name}`) && b.log.includes(`|-message|${field.says}`), 'announced');
	ok(turn(b).includes(`|${Dex.moves.get(field.nature).name}|`), 'Nature Power');
	ok(!!b.field.pseudoWeather[id], 'still there');
	const { log, b: after } = use(types.includes('Normal') ? mon('Mew', '', ['splash'], PLAIN) : holder(), 'camouflage');
	ok(types.includes(after.me.getTypes().join()) && log.includes('typechange'), 'Camouflage');
	ok(types.includes(battle(holder({ ability: 'Mimicry' }), wall()).me.getTypes().join()), 'Mimicry');
	ok(use(holder(), 'secretpower').log.includes(`|-anim|p1a: Snorlax|${field.secret.anim}|`), 'Secret Power looks right');
	ok(Dex.moves.get(field.secret.anim).exists, 'a real move to look like');
	ok(F.describe(id).length > 300, 'described');
}
const secret = (foe = wall(), options = {}) => use(holder({ evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }), 'secretpower', foe, { lucky: true, ...options }).b;

/** Secret Power from the faster one: does the target miss its turn? */
const flinches = () => {
	const b = secret(mon('Shuckle', '', ['tackle'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } }));
	return b.log.some(l => l.startsWith('|cant|p2a: Shuckle|flinch'));
};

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
		is(secret().foe.status, 'slp', 'Secret Power');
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
		b = use(holder(), 'beatup').b;
		boosts(b.me, { def: -1 }, 'Beat Up, once');
		b = battle([holder({ moves: ['beatup'] }), holder(), holder()], wall());
		turn(b);
		is([b.dealt.length, b.me.boosts.def], [3, -1], 'once for all its hits');
		ok(flinches(), 'Secret Power');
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
		boosts(secret().foe, { spd: -1 }, 'Secret Power');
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
		is(secret().foe.status, 'brn', 'Secret Power');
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
		for (const move of ['leafage', 'leafblade', 'leaftornado', 'magicalleaf', 'razorleaf', 'hornleech', 'seedbomb']) times(holder(), move, 1.2, wall(), { before: x => { x.random = () => 99; } });
		b = use(holder(), 'leaftornado').b;
		near(lost(b.foe) - b.dealt[0].damage / b.foe.maxhp, 1 / 8, 'Leaf Tornado', 0.05);
		ok(b.p2.activeRequest && b.foe.volatiles.partiallytrapped, 'traps');
		b = use(holder(), 'sweetscent', wall(), { before: x => { x.p1.addSideCondition('spikes', x.foe); x.p1.addSideCondition('permafrost', x.foe); x.p2.addSideCondition('reflect', x.foe); x.field.setTerrain('mistyterrain', x.me); } }).b;
		ok(!b.p1.sideConditions.spikes && !b.p1.sideConditions.permafrost && !b.p2.sideConditions.reflect && !b.field.terrain, "Sweet Scent, another fan game's hazard too");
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
		boosts(secret().foe, { accuracy: -1 }, 'Secret Power');
		// Crests: Phione's Aqua Ring is no move, and stays.
		ok(battle(mon('Phione', 'Phione Crest', ['splash'], PLAIN), wall()).me.volatiles.aquaring, 'Phione Crest');
	},

	snowypeaks() {
		let b = battle(seeded(), wall());
		ok(b.me.volatiles.torment, 'the seed torments');
		boosts(b.me, { spe: 2 }, 'and quickens');
		const snow = { weather: 'snowscape' };
		is(battle(holder(), wall(), snow).field.weatherState.duration, 8, 'snow');
		b = battle(holder(), mon('Glaceon', '', ['splash'], PLAIN), snow);
		turn(b);
		near(lost(b.me), 1 / 16, 'snow hurts');
		is(lost(b.foe), 0, 'not Ice types');
		b = battle(holder({ ability: 'Overcoat' }), wall(), snow);
		turn(b);
		is(lost(b.me), 0, 'nor under an Overcoat');
		for (const options of [{}, snow]) {
			b = battle(holder({ ability: 'Ice Body' }), wall(), options);
			b.me.hp = 100;
			turn(b);
			near(b.me.hp - 100, b.me.maxhp / 16, 'Ice Body', 0.06);
		}
		times(mon('Glaceon', '', ['splash'], { ability: 'Refrigerate' }), 'tackle', 1.25);
		times(mon('Glaceon', '', ['splash'], PLAIN), 'icebeam', 1);
		const rocks = species => { const x = battle([holder(), mon(species, '', ['splash'], PLAIN)], wall(['stealthrock', 'splash'])); turn(x); turn(x, 'switch 2', 'move 2'); return lost(x.p1.active[0]); };
		near(rocks('Glaceon'), 1 / 8, 'Stealth Rock on Ice', 0.05);
		near(rocks('Articuno'), 1 / 4, 'on Ice and Flying', 0.05);
		ok(use(holder(), 'auroraveil').b.p1.sideConditions.auroraveil, 'Aurora Veil');
		is(['iciclecrash', 'tripleaxel', 'blizzard', 'thunder'].map(move => accuracyOf(move)), [95, 95, true, true], 'accuracy');
		boosts(use(holder(), 'icehammer').b.me, {}, 'Ice Hammer');
		times(holder(), 'avalanche', 2);
		is(secret().foe.status, 'frz', 'Secret Power');
	},

	blessedsanctum() {
		let b = battle(seeded(), wall());
		is(b.p1.sideConditions.safeguard?.duration, 8, 'the seed');
		is(use(holder(), 'safeguard').b.p1.sideConditions.safeguard.duration, 7, 'Safeguard: 8 turns, one gone');
		for (const move of ['hypervoice', 'triattack', 'echoedvoice']) {
			const { hits, b: x } = use(holder({ item: 'Flame Plate' }), move);
			is([hits.length, hits[0].id, hits[0].type, x.me.moveSlots[0].pp], [1, 'judgment', 'Fire', x.me.moveSlots[0].maxpp - 1], move);
		}
		times(holder(), 'flamethrower', 0.5, wall(['splash'], { item: 'Flame Plate' }));
		times(holder(), 'surf', 1, wall(['splash'], { item: 'Flame Plate' }));
		for (const [ability, want] of [['Fluffy', { def: 1 }], ['Fur Coat', { def: 1 }], ['Run Away', { spe: 1 }]]) boosts(battle(holder({ ability }), wall()).me, want, ability);
		b = battle([holder({ ability: 'Healer' }), holder()], wall());
		b.me.setStatus('par');
		const { me } = b;
		turn(b, 'switch 2');
		is(me.status, '', 'Healer');
		times(mon('Regigigas', '', ['splash'], { ability: 'Slow Start' }), 'tackle', 2);
		b = battle(mon('Regigigas', '', ['splash'], { ability: 'Slow Start' }), wall());
		is(b.me.getStat('spe'), b.me.storedStats.spe, 'Slow Start does not slow');
		turn(b);
		near(lost(b.me), 1 / 16, 'but costs');
		const normal = holder({ ability: 'Normalize' });
		ok(use(normal, 'tackle', mon('Dusknoir', '', ['splash'], PLAIN)).damage > 0, 'Normalize hits Ghost');
		b = use(normal, 'splash', wall(['sandattack'])).b;
		boosts(b.me, {}, 'and keeps its accuracy');
		b = battle([holder({ moves: ['healbell'] }), holder()], wall());
		b.me.hp = b.p1.pokemon[1].hp = 100;
		b.p1.pokemon[1].setStatus('par');
		b.p1.pokemon[1].status = 'par';
		turn(b);
		is([b.me.hp, b.p1.pokemon[1].hp, b.p1.pokemon[1].status], [100, 100 + Math.floor(b.me.maxhp / 4), ''], 'Heal Bell');
		for (const move of ['multiattack', 'mysticalfire', 'sacredfire', 'ancientpower']) times(holder(), move, 1.2);
		b = use(holder(), 'confide', wall(), { before: x => x.me.setStatus('par') }).b;
		is([b.me.status, b.me.boosts.spa, b.foe.boosts.spa], ['', 1, -1], 'Confide');
		b = battle(mon('Porygon2', '', ['conversion'], PLAIN), wall());
		b.me.moveSlots.unshift({ ...b.me.moveSlots[0], id: 'thunderbolt', move: 'Thunderbolt' });
		const log = turn(b, 'move 2');
		ok(b.me.hasType('Electric') && log.includes('|move|p1a: Porygon2|Thunderbolt'), 'Conversion');
		// Healing Wish: with nobody down as always, with somebody down it also brings that one back.
		const third = mon('Pikachu', '', ['splash'], PLAIN);
		b = battle([holder({ moves: ['healingwish'] }), third], wall());
		turn(b);
		ok(b.p1.active[0].fainted && b.choose('p1', 'switch 2'), 'Healing Wish');
		b = battle([holder({ moves: ['healingwish'] }), mon('Eevee', '', ['splash'], PLAIN), third], wall());
		const [wisher, down, next] = b.p1.pokemon;
		down.hp = 0; down.fainted = true; b.p1.pokemonLeft--;
		next.hp = 5;
		turn(b);
		ok(!wisher.fainted && b.requestState === 'switch', 'whom to bring back');
		ok(b.choose('p1', 'switch 2'), 'a fainted one');
		is([down.fainted, wisher.fainted, b.requestState], [false, true, 'switch'], 'is back, and the user faints');
		near(down.hp, down.maxhp / 2, 'at half HP');
		ok(b.choose('p1', 'switch 3'), 'the next one');
		is([b.p1.active[0] === next, next.hp, b.requestState], [true, next.maxhp, 'move'], 'is healed');
		boosts(secret().foe, { spa: -1 }, 'Secret Power');
		// Crests: Castform's and the others have no say here; Silvally's Multi-Attack is stronger too.
		times(mon('Silvally', 'Silvally Crest', ['splash'], { ability: 'RKS System' }), 'multiattack', 1.2);
	},

	acidicwasteland() {
		let b = battle([seeded(), seeded()], wall(['tackle']));
		is(b.me.item, 'prismscale', 'no seed for the leads');
		turn(b, 'switch 2');
		const [came] = b.p1.active;
		ok(came.hp === came.maxhp && b.foe.status === 'psn', 'Baneful Bunker');
		const spat = (move, foe = wall()) => use(holder({ ability: 'No Ability' }), move, foe);
		b = spat('spikes', mon('Pidgeot', '', ['splash'], PLAIN)).b;
		near(lost(b.foe), 1 / 3, 'Spikes, on a Flying type');
		is(Object.keys(b.p2.sideConditions), [], 'swallowed');
		b = use(holder(), 'spikes', wall(), { before: x => x.foe.addVolatile('substitute') }).b;
		ok(b.foe.hp === b.foe.maxhp && !b.foe.volatiles.substitute, 'a Substitute takes it');
		near(lost(spat('stealthrock').b.foe), 1 / 4, 'Stealth Rock');
		near(lost(spat('stealthrock', mon('Pidgeot', '', ['splash'], PLAIN)).b.foe), 1 / 2, 'on a Flying type');
		is(spat('toxicspikes', mon('Registeel', '', ['splash'], PLAIN)).b.foe.status, 'psn', 'Toxic Spikes on Steel');
		b = spat('stickyweb').b;
		boosts(b.foe, { spe: -2 }, 'Sticky Web');
		ok(b.foe.volatiles.partiallytrapped, 'which traps');
		b = spat('ceaselessedge').b;
		near(lost(b.foe) - b.dealt[0].damage / b.foe.maxhp, 1 / 6, 'half from an attack');
		b = spat('stoneaxe').b;
		near(lost(b.foe) - b.dealt[0].damage / b.foe.maxhp, 1 / 8, 'half from an attack');
		// Abilities.
		ok(use(holder({ ability: 'Merciless' }), 'tackle', wall(), { lucky: true }).hits[0].crit && !use(holder({ ability: 'Merciless' }), 'swordsdance').hits.length, 'Merciless');
		for (const [ability, part] of [['Poison Heal', 1 / 8], ['Liquid Ooze', 1 / 16]]) {
			b = battle(holder({ ability }), wall());
			b.me.hp = 100;
			turn(b);
			near(b.me.hp - 100, b.me.maxhp * part, ability, 0.05);
		}
		b = battle(holder({ ability: 'Poison Heal' }), wall());
		b.me.hp = 100;
		b.me.setStatus('tox');
		turn(b);
		near(b.me.hp - 100, b.me.maxhp / 8, 'Poison Heal: once with the poison', 0.05);
		times(holder({ ability: 'Toxic Boost' }), 'tackle', 1.5);
		times(holder({ ability: 'Toxic Boost' }), 'swift', 1);
		// Which chances are asked for: 3 in 7 after the ability's own 3 in 10, and 6 in 10 for the other of the two.
		const chances = (mine, foe, move = 'tackle') => {
			const asked = [];
			const { b: x } = use(mine, move, foe, { before: y => { y.randomChance = (a, of) => { if (of !== 100 && of !== 24) asked.push(`${a}/${of}`); return of === 100; }; } });
			void x;
			return asked;
		};
		is(chances(holder(), wall(['splash'], { ability: 'Poison Point' })), ['3/10', '3/7'], 'Poison Point, touched');
		is(chances(holder(), wall(['splash'], { ability: 'Poison Touch' })), ['6/10'], 'Poison Touch, touched');
		is(chances(holder({ ability: 'Poison Touch' }), wall()).sort(), ['3/10', '3/7'], 'Poison Touch, touching');
		is(chances(holder({ ability: 'Poison Point' }), wall()), ['6/10'], 'Poison Point, touching');
		is(chances(holder({ ability: 'Poison Point' }), wall(), 'swift'), [], 'by contact only');
		is(chances(holder(), wall(['splash'], { ability: 'Effect Spore' })), ['3/7'], 'Effect Spore');
		is(chances(holder({ ability: 'Stench' }), wall()), ['1/9'], 'Stench');
		for (const move of ['mudbomb', 'mudshot', 'mudslap', 'muddywater']) times(holder(), move, 1.3, wall(), {}, move, 0.1);
		b = use(holder(), 'gastroacid', wall(['splash'], { item: 'Leftovers', ability: 'Natural Cure' })).b;
		ok(!b.foe.item && b.foe.volatiles.gastroacid, 'Gastro Acid');
		b = use(holder(), 'corrosivegas', wall(['splash'], { item: 'Leftovers' }), { before: x => { x.foe.boosts.def = 3; x.me.boosts.atk = -2; } }).b;
		boosts(b.foe, {}, 'Corrosive Gas'); boosts(b.me, {}, 'for all');
		is(b.foe.item, '', 'and the item is gone');
		is(secret().foe.status, 'psn', 'Secret Power');
		// Doubles: both Pokemon of the side.
		b = battle([holder({ moves: ['stealthrock'] }), holder()], [wall(), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		b.p2.active.forEach(p => near(lost(p), 1 / 4, 'both of them'));
		is(lost(b.me), 0, 'none of the others');
		// Crests: Samurott's Sacred Sword sets Spikes by an attack, so half; Zangoose heals once.
		b = use(mon('Samurott', 'Samurott Crest', ['splash'], PLAIN), 'sacredsword', mon('Slowbro', '', ['splash'], PLAIN)).b;
		near(lost(b.foe) - b.dealt[0].damage / b.foe.maxhp, 1 / 6, 'Samurott Crest');
		b = battle(mon('Zangoose', 'Zangoose Crest', ['splash'], PLAIN), wall());
		b.me.hp = 100;
		turn(b);
		near(b.me.hp - 100, b.me.maxhp / 8, 'Zangoose Crest', 0.05);
	},

	ancientruins() {
		let b = battle(seeded(), wall());
		is(b.field.pseudoWeather.wonderroom?.duration, 6, 'the seed');
		ok(battle([seeded(), holder()], seeded()).field.pseudoWeather.wonderroom, 'two of them do not undo it');
		for (const move of ['gravity', 'trickroom', 'magicroom', 'wonderroom']) is(use(holder(), move).b.field.pseudoWeather[move].duration, 5, `${move}: 6 turns, one gone`);
		for (const ability of ['Anticipation', 'Forewarn']) {
			boosts(battle(holder({ ability }), wall()).me, { spe: 1 }, ability);
			is(use(holder({ ability }), 'gravity').b.field.pseudoWeather.gravity.duration, 7, `${ability}: Gravity`);
			is(use(holder({ ability }), 'tailwind').b.p1.sideConditions.tailwind.duration, 5, `${ability}: Tailwind`);
			is(use(holder({ ability }), 'safeguard').b.p1.sideConditions.safeguard.duration, 6, `${ability}: Safeguard`);
			is(use(holder({ ability }), 'healblock').b.foe.volatiles.healblock.duration, 6, `${ability}: Heal Block`);
		}
		b = use(holder(), 'trickroom', wall(['splash'], { item: 'Room Service' })).b;
		boosts(b.foe, { spe: -2 }, 'Room Service');
		const power = mon('Alakazam', '', ['splash'], { ability: 'Huge Power' });
		times(power, 'psychic', 2);
		times(power, 'tackle', 1 / 2);
		times(holder({ ability: 'Pure Power' }), 'swift', 1);
		const jet = mon('Ninjask', '', ['aquajet'], PLAIN);
		const log = turn(battle(holder({ ability: 'Telepathy', moves: ['growl'] }), jet));
		ok(log.indexOf('|move|p1a') > 0 && turn(battle(holder({ ability: 'Telepathy', moves: ['growl'] }), mon('Ninjask', '', ['tackle'], PLAIN))).indexOf('|move|p1a') < 60, 'Telepathy');
		ok(!use(holder({ ability: 'Telepathy' }), 'growl', mon('Umbreon', '', ['splash'], PLAIN)).b.foe.boosts.atk, 'and Dark types are immune to it');
		for (const ability of ['Magician', 'Synchronize']) {
			const { b: x, log: said } = use(holder(), 'extremespeed', wall(['splash'], { ability }));
			ok(!x.dealt.length && said.includes('ability: Dazzling'), ability);
			ok(use(holder(), 'tackle', wall(['splash'], { ability })).damage > 0, `${ability}: priority only`);
		}
		is(battle(mon('Necrozma', '', ['splash'], { ability: 'Prism Armor' }), mon('Garchomp', '', ['splash'], PLAIN)).me.getTypes(), ['Dragon', 'Ground'], 'Prism Armor');
		for (const [move, factor] of [['aurasphere', 1.1], ['mysticalfire', 1.2], ['magicalleaf', 1.3]]) times(holder(), move, factor);
		boosts(use(holder(), 'calmmind').b.me, { spa: 1, spd: 2 }, 'Calm Mind');
		for (const move of ['miracleeye', 'mindreader']) {
			boosts(use(holder(), move).b.me, { atk: 2 }, move);
			boosts(use(mon('Alakazam', '', ['splash'], PLAIN), move).b.me, { spa: 2 }, move);
		}
		b = battle(holder({ moves: ['psychup', 'swordsdance'] }), wall());
		b.foe.boosts.def = 1;
		turn(b); turn(b, 'move 2');
		boosts(b.me, { def: 1, atk: 4 }, 'Psych Up');
		b = use(holder(), 'telekinesis').b;
		boosts(b.foe, { def: -1, spd: -1 }, 'Telekinesis');
		ok(b.foe.volatiles.telekinesis, 'and what it always does');
		ok(use(holder(), 'psychocut', wall(['splash'], { ability: 'Natural Cure' })).b.foe.volatiles.gastroacid, 'Psycho Cut');
		ok(use(holder(), 'synchronoise', mon('Pikachu', '', ['splash'], PLAIN)).damage > 0, 'Synchronoise');
		ok(secret().foe.volatiles.confusion, 'Secret Power');
		// Doubles: Dazzling is for the partner too, and nobody blocks a partner's move.
		b = battle([holder({ moves: ['extremespeed'] }), holder({ ability: 'Synchronize', moves: ['helpinghand'] })], [wall(), wall(['splash'], { ability: 'Magician' })], { doubles: true });
		const said = turn(b, 'move 1 1, move 1 -1', 'move 1, move 1');
		ok(!b.dealt.length && !said.includes('|cant|p1'), 'both foes, no friends');
		// Crests: Magcargo's swaps Defense and Speed, and it is the stat that Wonder Room swaps.
		b = battle(mon('Phione', 'Phione Crest', ['splash'], { ability: 'Huge Power' }), wall());
		ok(b.me.volatiles.aquaring, 'Phione Crest');
	},

	cave() {
		boosts(battle(seeded(), wall()).me, { def: 1 }, 'the seed');
		is(['sandstorm', 'snowscape', 'raindance', 'sunnyday'].map(weather => battle(holder(), wall(), { weather }).field.weatherState.duration), [8, 3, 3, 3], 'weathers');
		is(use(holder({ item: 'Damp Rock' }), 'raindance').b.field.weatherState.duration, 5, 'extended: 6, one gone');
		for (const move of ['smackdown', 'rockwrecker', 'earthquake', 'bulldoze', 'magnitude', 'stompingtantrum', 'rocktomb', 'precipiceblades', 'selfdestruct', 'explosion']) {
			const { b } = use(holder(), move, [wall(), wall()]);
			ok(b.sides.every(side => side.sideConditions.stealthrock), move);
		}
		ok(!use(holder(), 'rockslide').b.p2.sideConditions.stealthrock, 'no other');
		ok(!use(holder(), 'earthquake', mon('Pidgeot', '', ['splash'], PLAIN)).b.p1.sideConditions.stealthrock, 'nor one that does nothing');
		const golem = mon('Golem', '', ['splash'], PLAIN);
		near(use(holder(), 'tackle', golem, { weather: 'sandstorm' }).damage / use(holder(), 'tackle', golem).damage, 1 / 1.2, 'sand and Rock types', 0.05);
		times(holder(), 'hypervoice', 1.3);
		let b = battle(holder({ item: 'Float Stone' }), wall());
		near(b.me.getStat('spe') / b.me.storedStats.spe, 1.25, 'Float Stone');
		for (const ability of ['Battle Armor', 'Shell Armor']) boosts(battle(holder({ ability }), wall()).me, { def: 1 }, ability);
		const rocks = (species, extra) => { const x = battle([holder(), mon(species, '', ['splash'], { ...PLAIN, ...extra })], wall(['stealthrock', 'splash'])); turn(x); turn(x, 'switch 2', 'move 2'); return lost(x.p1.active[0]); };
		near(rocks('Regirock'), 1 / 16, 'Stealth Rock on Rock', 0.06);
		near(rocks('Aerodactyl'), 1 / 16, 'on Rock and Flying', 0.06);
		near(rocks('Lucario'), 1 / 8, 'on what resists it', 0.06);
		near(rocks('Charizard'), 1 / 2, 'on what does not', 0.06);
		is(rocks('Charizard', { ability: 'Sturdy' }), 0, 'Sturdy');
		ok(!use(holder(), 'earthquake', wall(['splash'], { ability: 'Magnet Pull' })).damage, 'Magnet Pull floats');
		ok(use(holder(), 'earthquake', wall(['splash'], { ability: 'Magnet Pull', item: 'Iron Ball' })).damage > 0, 'unless it is held down');
		is(finalAccuracy(holder({ ability: 'Rock Head' }), 'dynamicpunch', wall()), true, 'Rock Head');
		is(finalAccuracy(holder(), 'dynamicpunch', wall(['splash'], { ability: 'Rock Head' })), true, 'both ways');
		is(finalAccuracy(holder(), 'dynamicpunch', wall()), 50, 'no other');
		times(holder(), 'tackle', 0.5, wall(['splash'], { ability: 'Solid Rock' }));
		times(holder(), 'tackle', 1, wall(['splash'], { ability: 'Solid Rock' }), { before: x => { x.foe.hp -= 50; } });
		const soft = use(holder(), 'powergem', wall(['splash'], { evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 252, spe: 0 } }));
		ok(soft.damage > 2 * use(holder(), 'powergem', wall(['splash'], { evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 252, spe: 0 } }), { field: null }).damage, 'Power Gem');
		is([accuracyOf('stoneedge'), accuracyOf('rockslide')], [90, 100], 'accuracy');
		b = battle(holder({ moves: ['secretpower'] }), mon('Shuckle', '', ['splash'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } }), { lucky: true });
		ok(turn(b).includes('|cant|p2a: Shuckle|flinch'), 'Secret Power');
		// Doubles, and Crests: Electrode's explodes at 1 HP and brings the cave down; Rampardos has Rock Head.
		b = battle([mon('Electrode', 'Electrode Crest', ['explosion'], PLAIN), holder()], [wall(), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		ok(b.sides.every(side => side.sideConditions.stealthrock) && b.me.hp === 1, 'Electrode Crest');
		is(finalAccuracy(mon('Rampardos', 'Rampardos Crest', ['splash'], { ability: 'Mold Breaker' }), 'dynamicpunch', wall()), true, 'Rampardos Crest gives Rock Head');
	},

	factoryfield() {
		let b = battle(seeded(), wall(['earthquake']));
		ok(b.me.volatiles.magnetrise && b.p1.sideConditions.fieldmagnet?.duration === 4, 'the seed');
		turn(b);
		is(lost(b.me), 0, 'off the ground');
		b = battle([holder({ moves: ['magnetrise', 'splash'] }), holder()], wall());
		turn(b); turn(b, 'switch 2');
		ok(b.p1.active[0].volatiles.magnetrise, 'Magnet Rise stays with the side');
		turn(b); 
		ok(b.p1.active[0].volatiles.magnetrise, 'three turns');
		turn(b);
		ok(!b.p1.active[0].volatiles.magnetrise && !b.p1.sideConditions.fieldmagnet, 'four, and over');
		const tech = holder({ ability: 'Technician' });
		times(tech, 'tackle', 1, wall(), {});
		times(tech, 'nightslash', 1.5);
		times(tech, 'crunch', 1);
		boosts(battle(holder({ ability: 'Download' }), mon('Shuckle', '', ['splash'], { ...PLAIN, evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 252, spe: 0 } })).me, { atk: 2 }, 'Download');
		b = use(holder(), 'thunderbolt', wall(['splash'], { ability: 'Motor Drive' })).b;
		boosts(b.foe, { spe: 2 }, 'Motor Drive');
		boosts(battle(holder({ ability: 'Heavy Metal' }), wall()).me, { def: 1, spe: -1 }, 'Heavy Metal');
		boosts(battle(holder({ ability: 'Light Metal' }), wall()).me, { def: -1, spe: 1 }, 'Light Metal');
		b = use(holder(), 'flamethrower', wall(['splash'], { ability: 'Heatproof' })).b;
		is(lost(b.foe), 0, 'Heatproof');
		boosts(b.foe, { def: 2 }, 'Heatproof');
		is(finalAccuracy(holder({ ability: 'Clear Body' }), 'dynamicpunch', wall()), true, 'Clear Body');
		b = use(holder(), 'magnetbomb').b;
		ok(b.p2.sideConditions.gmaxsteelsurge, 'Magnet Bomb');
		near(use(mon('Alakazam', '', ['splash'], PLAIN), 'magnetbomb').damage / use(mon('Alakazam', '', ['splash'], PLAIN), 'steelbeam').damage, 60 / 140, 'is special', 0.05);
		b = battle(holder({ moves: ['lockon', 'tackle'] }), mon('Ninjask', '', ['splash'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } }));
		turn(b, 'move 2');
		const plain = b.dealt[0].damage;
		b.foe.hp = b.foe.maxhp;
		turn(b);
		const log = turn(b, 'move 2');
		near(b.dealt[0].damage / plain, 1.5, 'Lock-On');
		ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'and first');
		for (const move of ['discharge', 'geargrind', 'gyroball', 'flashcannon']) times(holder(), move, 1.1);
		boosts(use(holder(), 'gearup').b.me, { atk: 2, spa: 2 }, 'Gear Up');
		boosts(use(holder(), 'metalsound').b.foe, { spd: -3 }, 'Metal Sound');
		boosts(use(holder(), 'autotomize').b.me, { spe: 3 }, 'Autotomize');
		boosts(use(holder(), 'shiftgear').b.me, { spe: 3, atk: 2 }, 'Shift Gear');
		boosts(use(holder(), 'chargebeam', wall(), { lucky: true }).b.me, { spa: 2 }, 'Charge Beam');
		b = battle(holder(), wall());
		times(holder(), 'heavyslam', b.me.storedStats.def / b.me.storedStats.atk, wall(), {}, 'Heavy Slam');
		b = use(holder(), 'steelroller', wall(), { weather: 'raindance' }).b;
		ok(b.dealt.length === 1 && !b.field.weather, 'Steel Roller on weather');
		ok(!use(holder(), 'steelroller').hits.length, 'fails without either');
		near(lost(use(holder(), 'steelbeam').b.me), 1 / 3, 'Steel Beam');
		boosts(secret().foe, { atk: -1 }, 'Secret Power');
		// Doubles: the whole side floats, and Gear Up is for Plus and Minus and the user.
		b = battle([seeded({ moves: ['gearup'] }), holder()], [wall(), wall()], { doubles: true });
		ok(b.p1.active.every(p => p.volatiles.magnetrise), 'both float');
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.p1.active.map(p => p.boosts.atk), [2, 0], 'Gear Up');
		// Crests: Dusknoir's Technician.
		times(mon('Dusknoir', 'Dusknoir Crest', ['splash'], { ability: 'Pressure' }), 'nightslash', 1.5);
	},

	waterssurface() {
		let b = battle(seeded(), wall());
		ok(b.me.volatiles.aquaring, 'the seed');
		b.me.hp = 100;
		turn(b);
		near(b.me.hp - 100, b.me.maxhp / 8, 'Aqua Ring', 0.05);
		const rain = { weather: 'raindance' };
		is(battle(holder(), wall(), rain).field.weatherState.duration, 7, 'rain');
		times(holder(), 'surf', 1.6 / 1.5, wall(), rain);
		b = battle(holder(), wall());
		b.me.setStatus('brn');
		turn(b);
		near(lost(b.me), 1 / 32, 'a burn', 0.08);
		b = battle(mon('Wishiwashi', '', ['splash'], { ability: 'Schooling' }), mon('Wishiwashi', '', ['splash'], { ability: 'Schooling' }));
		b.me.hp = 1;
		turn(b);
		is(b.me.species.name, 'Wishiwashi-School', 'Schooling');
		b = battle([holder(), mon('Wishiwashi', '', ['splash'], { ability: 'Schooling' })], wall());
		b.p1.pokemon[1].hp = 3;
		turn(b, 'switch 2');
		is(b.p1.active[0].species.name, 'Wishiwashi-School', 'also as it comes in');
		b = battle([holder(), mon('Wishiwashi-Sevii', '', ['splash'], { ability: 'Schooling' })], wall());
		b.p1.pokemon[1].hp = 3;
		turn(b, 'switch 2');
		turn(b);
		is(b.p1.active[0].species.name, 'Wishiwashi-Sevii-School', "Radical Red's into its own school");
		for (const options of [{}, rain]) {
			b = battle(holder({ ability: 'Rain Dish' }), wall(), options);
			b.me.hp = 100;
			turn(b);
			near(b.me.hp - 100, b.me.maxhp / 16, 'Rain Dish', 0.06);
		}
		boosts(battle(holder({ ability: 'Water Compaction' }), wall()).me, { def: 2 }, 'Water Compaction');
		for (const move of ['thunderwave', 'toxic', 'spore', 'willowisp']) ok(!use(holder(), move, wall(['splash'], { ability: 'Water Veil' })).b.foe.status, `Water Veil: ${move}`);
		ok(use(holder(), 'whirlpool').b.foe.volatiles.confusion, 'Whirlpool');
		for (const move of ['discharge', 'paraboliccharge', 'shockwave']) times(holder(), move, 1.3);
		b = use(holder(), 'dive').b;
		ok(b.dealt.length === 1 && b.me.boosts.spe === 1, 'Dive');
		b = use(holder(), 'lifedew', wall(), { before: x => { x.me.hp = 100; } }).b;
		near(b.me.hp - 100, b.me.maxhp / 3, 'Life Dew');
		ok(b.field.pseudoWeather.mudsport, 'and Mud Sport');
		boosts(secret().foe, { atk: -1 }, 'Secret Power');
		// Crests: Phione's Aqua Ring restores as much.
		b = battle(mon('Phione', 'Phione Crest', ['splash'], PLAIN), wall());
		b.me.hp = 100;
		turn(b);
		near(b.me.hp - 100, b.me.maxhp / 8, 'Phione Crest', 0.05);
	},

	underwater() {
		let b = battle(seeded(), wall());
		is([b.me.getTypes(), b.me.boosts.spe], [['Water'], 1], 'the seed');
		for (const move of ['raindance', 'sunnyday', 'sandstorm', 'snowscape']) ok(!use(holder(), move).b.field.weather, move);
		ok(!use(holder(), 'willowisp').b.foe.status, 'no burns');
		const speed = (species, ability = 'No Ability') => { const { me } = battle(mon(species, '', ['splash'], { ability }), wall()); return me.getStat('spe') / me.storedStats.spe; };
		near(speed('Snorlax'), 0.75, 'slow');
		is(['Swift Swim', 'Steelworker', 'Levitate', 'Magic Guard'].map(ability => speed('Snorlax', ability)), [1, 1, 1, 1], 'not with these');
		is(speed('Blastoise'), 1, 'nor a Water type');
		b = battle(mon('Wishiwashi', '', ['splash'], { ability: 'Schooling' }), wall());
		b.me.hp = 1;
		turn(b);
		is(b.me.species.name, 'Wishiwashi-School', 'Schooling');
		const worker = (species = 'Blissey') => mon(species, '', ['splash'], { ability: 'Steelworker', evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } });
		is(use(holder(), 'tackle', worker()).hits[0].mod, -1, 'Steelworker resists as Steel');
		is(use(holder(), 'brickbreak', worker()).hits[0].mod, 1, 'without its weaknesses');
		ok(!use(holder(), 'sludgebomb', worker()).damage && !use(holder(), 'toxic', worker()).b.foe.status, 'and is immune to Poison');
		for (const ability of ['Dry Skin', 'Water Absorb']) {
			b = battle(holder({ ability }), wall());
			b.me.hp = 100;
			turn(b);
			near(b.me.hp - 100, b.me.maxhp / 8, ability, 0.05);
		}
		for (const move of ['anchorshot', 'discharge', 'paraboliccharge', 'shockwave', 'sludgewave', 'tripledive', 'waterpulse']) times(holder(), move, 1.3);
		ok(use(holder(), 'wavecrash', wall(['splash'], { ability: 'Water Absorb' })).damage > 0, 'Wave Crash');
		b = use(holder(), 'whirlpool').b;
		near(lost(b.foe) - b.dealt[0].damage / b.foe.maxhp, 1 / 6, 'Whirlpool');
		const dive = use(holder(), 'dive', mon('Blastoise', '', ['splash'], PLAIN)).hits;
		is([dive.length, dive[0].mod], [1, 1], 'Dive');
		boosts(secret().foe, { spe: -1 }, 'Secret Power');
		// Crests: Magcargo's Speed is its Defense, and the water slows that too.
		b = battle(mon('Magcargo', 'Magcargo Crest', ['splash'], PLAIN), wall());
		near(b.me.getStat('spe') / kit.battle(mon('Magcargo', 'Magcargo Crest', ['splash'], PLAIN), wall()).me.getStat('spe'), 0.75, 'Magcargo Crest');
	},

	rainbowfield() {
		const eevee = (species, extra) => mon(species, '', ['splash'], { ...PLAIN, ...extra });
		let b = battle(seeded(), wall());
		is([b.me.terastallized, b.me.item], ['Normal', ''], 'the seed');
		// The eight.
		b = battle([eevee('Vaporeon'), holder()], wall());
		b.me.hp = 1;
		turn(b, 'switch 2');
		near(b.p1.pokemon[1].hp, b.p1.pokemon[1].maxhp / 3, 'Vaporeon', 0.05);
		is(battle(eevee('Jolteon'), wall()).field.terrain, 'electricterrain', 'Jolteon');
		is(battle(eevee('Leafeon'), wall()).field.terrain, 'grassyterrain', 'Leafeon');
		b = battle(eevee('Flareon'), wall(['toxic', 'splash']));
		b.me.setType('Normal');
		turn(b);
		ok(b.me.status === 'tox' && !lost(b.me), 'Flareon');
		ok(!use(holder(), 'extremespeed', eevee('Espeon')).hits.length, 'Espeon');
		b = battle(eevee('Umbreon'), wall());
		b.me.hp = 100;
		b.me.setStatus('psn');
		turn(b);
		near(b.me.hp - 100, b.me.maxhp / 8, 'Umbreon', 0.05);
		times(eevee('Glaceon'), 'icebeam', 2, mon('Blastoise', '', ['splash'], PLAIN));
		times(holder(), 'tackle', 0.5, eevee('Sylveon'), { before: x => { x.me.boosts.atk = 2; } });
		ok(!Object.keys(battle(holder(), wall()).me.volatiles).length, 'no other');
		// Moves.
		is(['Eevee', 'Jolteon', 'Sylveon', 'Snorlax'].map(name => use(eevee(name), 'quickattack').hits[0].type), ['Normal', 'Electric', 'Fairy', 'Normal'], 'Quick Attack');
		for (const move of ['aurorabeam', 'firepledge', 'grasspledge', 'hiddenpower', 'judgment', 'mistball', 'mysticalfire', 'prismaticlaser', 'relicsong', 'sacredfire', 'secretpower', 'sparklingaria', 'triattack', 'waterpledge']) times(holder(), move, 1.3);
		ok(use(holder({ item: 'Light Clay' }), 'auroraveil').b.p1.sideConditions.auroraveil.duration === 7, 'Aurora Veil');
		boosts(secret().foe, { spe: -1 }, 'Secret Power');
		// Doubles: Celebrate draws the attacks of both, ahead of Quick Attack.
		b = battle([holder({ moves: ['celebrate'] }), eevee('Eevee')], [wall(['quickattack']), wall(['quickattack'])], { doubles: true });
		const log = turn(b, 'move 1, move 1', 'move 1 2, move 1 2');
		ok(log.includes('|-singleturn|p1a: Snorlax|move: Follow Me') && b.dealt.length === 2 && b.dealt.every(hit => hit.to === b.me), 'Celebrate');
		// Crests: Leafeon's own come on top of Grassy Surge.
		b = battle(mon('Leafeon', 'Leafeon Crest', ['splash'], PLAIN), wall());
		ok(b.field.terrain === 'grassyterrain' && b.me.volatiles.leafeoncrest, 'Leafeon Crest');
	},

	inversefield() {
		const mod = (move, foe, extra) => { const { hits } = use(holder(), move, mon(foe, '', ['splash'], { ...PLAIN, ...extra })); return hits.length ? hits[0].mod : null; };
		is(mod('flamethrower', 'Venusaur'), -1, 'a weakness');
		is(mod('flamethrower', 'Blastoise'), 1, 'a resistance');
		is(mod('earthquake', 'Pidgeot'), 1, 'an immunity');
		is(mod('shadowball', 'Snorlax'), 1, 'another');
		is(mod('psychic', 'Umbreon'), 1, 'and another');
		is([mod('tackle', 'Gengar'), mod('tackle', 'Registeel'), mod('tackle', 'Golem')], [0, 0, 0], 'Normal');
		is(mod('earthquake', 'Mismagius', { ability: 'Levitate' }), null, 'Levitate is no type');
		is(mod('freezedry', 'Blastoise'), 1, 'Freeze-Dry');
		// The seed: one attack.
		let b = battle(seeded({ moves: ['splash', 'swift'] }), wall());
		turn(b);
		turn(b, 'move 2');
		const [first] = b.dealt;
		b.foe.hp = b.foe.maxhp;
		turn(b, 'move 2');
		is([first.type, b.dealt[0].type], ['???', 'Normal'], 'the seed');
		near(first.damage / b.dealt[0].damage, 1, 'loses the STAB and has 1.5x power');
		ok(!battle(seeded(), wall()).me.item, 'used up');
		b = battle([seeded({ moves: ['swift'] }), holder()], wall());
		turn(b, 'switch 2'); turn(b, 'switch 2'); turn(b);
		is(b.dealt[0].type, 'Normal', 'gone after a switch');
		ok(secret().foe.volatiles.confusion, 'Secret Power');
		// Camouflage: what is good against it elsewhere.
		const weak = new Set();
		for (let i = 0; i < 40; i++) weak.add(use(mon('Venusaur', '', ['splash'], PLAIN), 'camouflage', wall(), { seed: [i, 3, 5, 7] }).b.me.getTypes().join());
		is([...weak].sort(), ['Fire', 'Flying', 'Ice', 'Psychic'], 'Camouflage');
		// Doubles.
		b = battle([holder({ moves: ['earthquake'] }), mon('Pidgeot', '', ['splash'], PLAIN)], [mon('Pidgeot', '', ['splash'], PLAIN), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.dealt.map(hit => hit.mod).sort(), [0, 1, 1], 'Earthquake on all, partner too');
		// Crests: Torterra's turns the chart around once more.
		const tree = mon('Torterra', 'Torterra Crest', ['splash'], PLAIN);
		is(['icebeam', 'surf', 'thunderbolt'].map(move => use(holder(), move, tree).hits[0].mod), [2, 0, -2], 'Torterra Crest');
	},

	bewitchedwoods() {
		const held = extra => wall(['splash'], { item: 'Leftovers', ...extra });
		let b = battle(seeded(), held());
		is([b.me.item, b.foe.item], ['leftovers', ''], 'the seed');
		is(battle(seeded(), held({ ability: 'Sticky Hold' })).foe.item, 'leftovers', 'not from Sticky Hold');
		const fae = mon('Clefable', '', ['splash'], PLAIN);
		times(holder(), 'crunch', 1.5, fae);
		times(holder(), 'crunch', 1, wall());
		is(use(holder(), 'gigadrain', mon('Registeel', '', ['splash'], PLAIN)).hits[0].mod, 0, 'Grass on Steel');
		is(use(holder(), 'sludgebomb', fae).hits[0].mod, 0, 'Poison on Fairy');
		is(use(holder(), 'sludgebomb', mon('Hippowdon', '', ['splash'], PLAIN)).hits[0].mod, -1, 'nothing else');
		// Abilities.
		times(holder(), 'brickbreak', 0.75, wall(['splash'], { ability: 'Leaf Guard' }));
		times(holder(), 'tackle', 1, wall(['splash'], { ability: 'Leaf Guard' }));
		const veil = wall(['splash'], { ability: 'Flower Veil' });
		ok(!use(holder(), 'growl', veil).b.foe.boosts.atk && !use(holder(), 'toxic', veil).b.foe.status && !use(holder(), 'yawn', veil).b.foe.volatiles.yawn, 'Flower Veil');
		ok(use(holder(), 'swordsdance', veil).b.me.boosts.atk === 2 && use(holder(), 'growl').b.foe.boosts.atk === -1, 'the others are not spared');
		is(use(holder({ ability: 'Prankster' }), 'thunderwave', mon('Umbreon', '', ['splash'], PLAIN)).b.foe.status, 'par', 'Prankster on Dark');
		b = use(holder(), 'tackle', wall(['splash'], { ability: 'Power of Alchemy' })).b;
		ok(b.me.volatiles.leechseed && lost(b.me) > 0.12, 'Power of Alchemy');
		// Moves.
		b = use(holder(), 'magicpowder').b;
		is([b.foe.getTypes().join(), b.foe.status], ['Psychic', 'slp'], 'Magic Powder');
		is(use(holder(), 'magicpowder', mon('Alakazam', '', ['splash'], PLAIN)).b.foe.status, 'slp', 'on a Psychic type');
		for (const move of ['torment', 'embargo']) {
			b = battle([holder({ moves: [move, 'growl'] }), holder()], mon('Ninjask', '', ['aquajet'], PLAIN));
			turn(b);
			ok(b.foe.volatiles[move], move);
			const log = turn(b, 'move 2');
			ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a') || b.me.hasAbility('prankster'), `${move}: Prankster`);
			turn(b, 'switch 2');
			ok(!b.p1.pokemon[1].hasAbility('prankster'), 'until it leaves');
		}
		b = battle(holder({ moves: ['snatch', 'splash'] }), wall(['splash', 'recover']));
		turn(b); turn(b, 'move 2');
		b.me.hp = 1;
		b.foe.hp = 1;
		turn(b, 'move 2', 'move 2');
		ok(b.me.hp > 1 && b.foe.hp === 1 && !b.me.volatiles.snatch, 'Snatch waits');
		is([accuracyOf('leechseed', mon('Venusaur', '', ['splash'], PLAIN)), accuracyOf('leechseed')], [true, 90], 'Leech Seed');
		b = use(holder(), 'punishment', wall(), { before: x => { x.foe.boosts.spd = 2; } }).b;
		boosts(b.me, { spd: 2 }, 'Punishment'); boosts(b.foe, {}, 'takes them');
		is(use(holder(), 'spiritbreak', held()).b.foe.item, '', 'Spirit Break');
		b = battle([holder({ moves: ['fairywind'] }), holder()], wall());
		turn(b);
		boosts(b.foe, { atk: -1, spa: -1 }, 'Fairy Wind');
		is(b.requestState, 'switch', 'and out');
		ok(['slp', 'psn', 'par'].includes(secret().foe.status), 'Secret Power');
		// Doubles: Flower Veil is for the partner too.
		b = battle([holder({ moves: ['toxic'] }), holder({ moves: ['growl'] })], [wall(), veil], { doubles: true });
		turn(b, 'move 1 1, move 1', 'move 1, move 1');
		ok(!b.foe.status && !b.p2.active.some(p => p.boosts.atk), 'Flower Veil, partner');
		// Crests: the thief can't have one.
		b = battle(seeded(), mon('Torterra', 'Torterra Crest', ['splash'], PLAIN));
		is(b.foe.item, 'torterracrest', 'a Crest stays');
	},

	undercolony() {
		let b = battle(seeded(), wall());
		ok(b.me.hasAbility('pressure') && b.p1.sideConditions.wideguard && !b.foe.volatiles.saltcure, 'the seed');
		b = battle(seeded(), wall(['swift', 'tackle']));
		b.foe.speed = 999;
		turn(b);
		is([b.dealt.filter(hit => hit.by === 'p2').length, b.foe.moveSlots[0].pp], [0, b.foe.moveSlots[0].maxpp - 2], 'Wide Guard and Pressure');
		turn(b);
		is(b.dealt.filter(hit => hit.by === 'p2').length, 1, 'the guard is for one turn');
		const low = part => ({ before: x => { x.me.hp = Math.floor(x.me.maxhp * part); } });
		for (const species of ['Scizor', 'Golem']) {
			times(mon(species, '', ['splash'], PLAIN), 'nightslash', 1.2, wall(), low(0.45));
			times(mon(species, '', ['splash'], PLAIN), 'swift', 1.2, wall(), low(0.45), 'Sp. Atk', 0.05);
			times(mon(species, '', ['splash'], PLAIN), 'nightslash', 1, wall(), low(0.55));
		}
		times(holder(), 'tackle', 1, wall(), low(0.45));
		const rocks = extra => { const x = battle([holder(), extra], wall(['stealthrock', 'splash'])); turn(x); turn(x, 'switch 2', 'move 2'); return [lost(x.p1.active[0]) > 0, !!x.p1.sideConditions.stealthrock]; };
		is(rocks(mon('Golem', '', ['splash'], PLAIN)), [false, false], 'a Rock type takes up Stealth Rock');
		is(rocks(mon('Golem', 'Heavy-Duty Boots', ['splash'], PLAIN)), [false, false], 'in boots too');
		is(rocks(holder()), [true, true], 'no other');
		// Abilities.
		b = use(holder(), 'closecombat', mon('Aron', '', ['splash'], { ability: 'Sturdy' })).b;
		near(b.foe.hp, 1 + b.foe.maxhp / 4, 'Sturdy', 0.05);
		b = use(holder(), 'tackle', mon('Golem', '', ['splash'], { ability: 'Sturdy' })).b;
		near(b.foe.maxhp - b.foe.hp, b.dealt[0].damage, 'only as it saves');
		for (const ability of ['Battle Armor', 'Shell Armor']) times(holder(), 'rockslide', 0.5, wall(['splash'], { ability }));
		times(holder(), 'tackle', 1, wall(['splash'], { ability: 'Shell Armor' }));
		b = battle(mon('Klawf', '', ['splash'], { ability: 'Anger Shell' }), mon('Snorlax', '', ['seismictoss'], PLAIN));
		b.me.hp = Math.floor(b.me.maxhp / 2) + 50;
		turn(b);
		boosts(b.me, { atk: 2, spa: 2, spe: 2, def: -1, spd: -1 }, 'Anger Shell');
		times(holder({ ability: 'Rock Head' }), 'doubleedge', 1.2);
		times(holder({ ability: 'Rock Head' }), 'tackle', 1);
		// Moves.
		for (const move of ['rockblast', 'pinmissile']) {
			const seen = new Set();
			for (let i = 0; i < 40; i++) seen.add(use(holder(), move, wall(), { seed: [i, 1, 4, 9] }).hits.length);
			is([...seen].sort(), [3, 4, 5], move);
		}
		is(accuracyOf('megahorn'), 100, 'Megahorn');
		b = use(holder(), 'megahorn').b;
		near(b.me.maxhp - b.me.hp, b.dealt[0].damage / 3, 'recoil', 0.05);
		b = use(holder(), 'pounce').b;
		is([b.me.boosts.spe, b.foe.boosts.spe], [1, -1], 'Pounce');
		times(holder(), 'silverwind', 90 / 60, wall(), { before: x => { x.me.boosts.def = 2; x.me.boosts.spd = 1; } });
		is(use(holder(), 'rockthrow', mon('Hippowdon', '', ['splash'], PLAIN)).hits[0].mod, 1, 'Rock Throw');
		b = battle([holder({ moves: ['dig'] }), holder()], wall());
		turn(b);
		is([b.dealt.length, b.requestState], [1, 'switch'], 'Dig');
		ok(secret().foe.volatiles.confusion, 'Secret Power');
		// Crests: Rampardos has Rock Head, so Reckless too.
		times(mon('Rampardos', 'Rampardos Crest', ['splash'], { ability: 'Mold Breaker' }), 'doubleedge', 1.2);
	},

	ashenbeach() {
		let b = battle(seeded(), wall());
		boosts(b.me, { atk: 1, spa: 1, accuracy: 1 }, 'the seed');
		is(b.me.volatiles.partiallytrapped?.sourceEffect.id, 'sandtomb', 'and Sand Tomb');
		b = battle(holder(), wall(['toxic', 'splash']));
		turn(b);
		near(b.me.getStat('spe') / b.me.storedStats.spe, 1.5, 'Speed');
		turn(b, 'move 1', 'move 2');
		is(b.me.status, 'tox', 'two turns out there');
		turn(b, 'move 1', 'move 2');
		is(b.me.status, '', 'cured after three');
		turn(b);
		is(b.me.status, '', 'and no status lasts from then on');
		b = battle(holder(), wall(['toxic', 'splash']));
		turn(b, 'move 1', 'move 2'); turn(b, 'move 1', 'move 2'); turn(b);
		is(b.me.status, '', 'however long it has had it');
		b = battle([holder(), holder()], wall(['toxic', 'splash']));
		turn(b); turn(b, 'move 1', 'move 2'); turn(b, 'switch 2', 'move 2'); turn(b, 'switch 2', 'move 2');
		is(b.p1.active[0].status, 'tox', 'in a row');
		const heavy = species => { const x = battle(mon(species, '', ['gravity'], PLAIN), wall()); turn(x); return x.me.boosts.spe; };
		is(['Snorlax', 'Alakazam', 'Machamp', 'Garchomp'].map(heavy), [-1, 0, 0, -1], 'Gravity');
		// Abilities.
		ok(!use(holder(), 'surf', wall(['splash'], { ability: 'Water Compaction' })).hits.length, 'Water Compaction');
		b = use(holder(), 'surf', wall(['splash'], { ability: 'Hydration' }), { before: x => { x.foe.hp = 100; } }).b;
		near(b.foe.hp - 100, b.foe.maxhp / 4, 'Hydration');
		b = battle(holder({ ability: 'Sand Veil' }), wall(), { weather: 'sandstorm' });
		b.me.hp = 100;
		turn(b);
		near(b.me.hp - 100, b.me.maxhp / 8, 'Sand Veil', 0.05);
		const sandy = battle(holder(), wall(['splash'], { ability: 'Sand Veil' }), { weather: 'sandstorm' });
		const flash = sandy.dex.getActiveMove('dynamicpunch');
		is(sandy.runEvent('ModifyAccuracy', sandy.foe, sandy.me, flash, 50), 50, 'and does not dodge');
		times(holder({ ability: 'Telepathy' }), 'swift', 1.5);
		b = battle(holder({ ability: 'Telepathy' }), wall());
		is(['fireblast', 'dynamicpunch'].map(id => b.runEvent('ModifyAccuracy', b.foe, b.me, b.dex.getActiveMove(id), 50)), [40, 50], 'Telepathy misses more');
		const ill = { before: x => { x.me.setStatus('par'); } };
		times(holder({ ability: 'Inner Focus' }), 'tackle', 1.3, wall(), ill);
		times(holder({ ability: 'Inner Focus' }), 'swift', 1.3, wall(), ill);
		times(holder({ ability: 'Inner Focus' }), 'tackle', 1, wall(), {});
		for (const ability of ['Own Tempo', 'Steadfast']) ok(battle(holder({ ability }), wall()).field.pseudoWeather.gravity, ability);
		// Moves.
		b = use(holder(), 'shoreup', wall(), { before: x => { x.me.hp = 1; } }).b;
		near(b.me.hp, b.me.maxhp * 0.667, 'Shore Up');
		b = use(holder(), 'scorchingsands', wall(), { before: x => { x.me.hp = 1; } }).b;
		near(b.me.hp - 1, b.dealt[0].damage / 2, 'Scorching Sands', 0.05);
		boosts(use(holder(), 'meditate').b.me, { atk: 2 }, 'Meditate');
		boosts(use(holder(), 'noretreat').b.me, { atk: 2, def: 1, spa: 1, spd: 1, spe: 1 }, 'No Retreat');
		b = use(holder(), 'focusenergy').b;
		is(b.runEvent('ModifyCritRatio', b.me, b.foe, b.dex.getActiveMove('tackle'), 1), 4, 'Focus Energy');
		b = use(holder(), 'psychup', wall(), { before: x => { x.foe.boosts.def = 1; } }).b;
		ok(b.me.boosts.def === 1 && b.field.pseudoWeather.gravity, 'Psych Up');
		for (const move of ['aurasphere', 'crosschop', 'drillrun', 'muddywater', 'sandsearstorm', 'zenheadbutt']) {
			times(holder(), move, 1.3, wall(), { before: x => { x.field.addPseudoWeather('gravity', x.me); } });
			times(holder(), move, 1);
		}
		const strong = use(mon('Machamp', '', ['splash'], PLAIN), 'strength');
		is(strong.hits[0].type, 'Fighting', 'Strength');
		boosts(strong.b.foe, { def: -1 }, 'Strength');
		const wise = use(mon('Alakazam', '', ['splash'], PLAIN), 'strength');
		boosts(wise.b.foe, { spd: -1 }, 'Strength, special');
		is(wise.damage, use(mon('Alakazam', '', ['splash'], PLAIN), 'aurasphere').damage, 'by Sp. Atk, on Sp. Def');
		boosts(secret().foe, { accuracy: -1 }, 'Secret Power');
		// Doubles: Gravity for all four.
		b = battle([holder({ ability: 'Steadfast' }), mon('Machamp', '', ['splash'], PLAIN)], [wall(), mon('Alakazam', '', ['splash'], PLAIN)], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.getAllActive().map(p => p.boosts.spe), [-1, 0, -1, 0], 'Gravity, all four');
		// Crests: Zangoose poisons itself, which makes it faster here for three turns.
		b = battle(mon('Zangoose', 'Zangoose Crest', ['splash'], PLAIN), wall());
		near(b.me.getStat('spe') / b.me.storedStats.spe, 1.5, 'Zangoose Crest');
		turn(b); turn(b); turn(b);
		is(b.me.status, '', 'then it is cured');
	},

	corrosivemist() {
		let b = battle(seeded(), mon('Registeel', '', ['splash'], PLAIN));
		is([b.me.status, b.foe.status], ['tox', 'psn'], 'the seed');
		ok(!lost(b.me), 'which takes nothing at once');
		const back = status => { const x = battle([holder(), holder()], wall()); x.p1.pokemon[1].setStatus(status); turn(x, 'switch 2'); return lost(x.p1.active[0]); };
		near(back('psn'), 1 / 16 + 1 / 8, 'poisoned Pokemon coming in', 0.04);
		near(back('brn'), 1 / 8, 'a burn', 0.04);
		const ill = status => ({ before: x => { x.foe.setStatus(status, x.me, null, true); x.foe.hp = x.foe.maxhp; } });
		for (const status of ['psn', 'tox', 'brn']) times(holder(), 'flamethrower', 1.25, wall(), ill(status), `Fire on ${status}`);
		times(holder(), 'flamethrower', 1, wall(), {});
		times(holder(), 'surf', 1, wall(), ill('psn'));
		// Detonation.
		for (const move of ['gunkshot', 'heatwave', 'magmastorm', 'sludgebomb', 'temperflare']) {
			const { b: x, log } = use(holder(), move, wall(), ill('brn'));
			ok(log.includes('detonates!') && !x.foe.status, move);
		}
		b = use(holder(), 'sludgebomb', wall(), ill('brn')).b;
		near(lost(b.foe) - b.dealt[0].damage / b.foe.maxhp, 1 / 5, 'by 20%');
		b = battle(holder({ moves: ['corrosivegas'] }), [wall(), wall(), wall(), holder()]);
		b.foe.setStatus('par');
		b.p2.pokemon[1].setStatus('psn');
		b.p2.pokemon[2].setStatus('brn');
		b.p2.pokemon[2].hp = 5;
		turn(b);
		near(lost(b.p2.pokemon[1]), 1 / 5, 'Corrosive Gas on the bench');
		ok(!b.p2.pokemon[1].status && b.p2.pokemon[2].fainted && b.p2.pokemonLeft === 3, 'down to the last HP');
		is([b.foe.status, lost(b.p2.pokemon[3])], ['par', 0], 'nobody else');
		turn(b);
		// Abilities.
		const steel = mon('Registeel', '', ['splash'], PLAIN);
		is(use(holder({ ability: 'Corrosion' }), 'sludgebomb', steel).hits[0].mod, 1, 'Corrosion');
		ok(!use(holder(), 'sludgebomb', steel).hits.length, 'only it');
		for (const ability of ['Toxic Chain', 'Poison Touch', 'Flash Fire']) {
			b = battle(holder({ ability }), wall());
			b.me.hp = 200;
			b.me.setStatus('psn');
			turn(b);
			near(b.me.hp, 200 + Math.floor(b.me.maxhp / 12) - Math.floor(b.me.maxhp / 8), ability, 0.01);
		}
		for (const ability of ['Stench', 'White Smoke']) {
			const fierce = holder({ ability: 'Intimidate', moves: ['splash', 'growl'] });
			b = battle([holder({ ability }), holder()], [fierce, fierce]);
			ok(!b.me.boosts.atk && b.log.some(l => l === '|-ability|p1a: Snorlax|Neutralizing Gas'), `${ability} is a gas`);
			ok(turn(b, 'switch 2').includes('|-ability|p2a: Snorlax|Intimidate'), 'and then the others are back');
			b = battle([holder({ ability }), holder()], [fierce, fierce]);
			b.me.hp = 1;
			b.foe.moveSlots[0].id = 'splash';
			b.me.faint();
			b.faintMessages();
			ok(b.log.includes('|-end|p1a: Snorlax|ability: Neutralizing Gas') && b.foe.hasAbility('intimidate'), 'when it faints too');
		}
		b = battle(holder({ ability: 'White Smoke' }), wall(['growl']));
		turn(b);
		ok(!b.me.boosts.atk, 'the gas spares its own ability');
		is(use(holder({ ability: 'Blaze' }), 'swift', wall(), { lucky: true }).b.foe.status, 'tox', 'Blaze');
		is(use(holder({ ability: 'Blaze' }), 'swift').b.foe.status, '', 'not always');
		// Moves.
		ok(use(holder(), 'crosspoison').hits[0].crit && use(holder(), 'flameburst').hits[0].crit, 'critical hits');
		const boom = foe => use(holder(), 'explosion', foe).hits[0];
		is([boom(steel).mod, boom(mon('Venusaur', '', ['splash'], PLAIN)).mod, boom(wall()).type], [2, 1, 'Fire'], 'Explosion');
		times(mon('Weezing', '', ['splash'], PLAIN), 'explosion', 1.5);
		times(mon('Torkoal', '', ['splash'], PLAIN), 'explosion', 1.5);
		b = use(holder(), 'blastburn', [wall(), wall()]).b;
		is([b.me.fainted, b.field.weather, b.dealt.length], [true, 'sunnyday', 1], 'Blast Burn');
		ok(!use(holder(), 'blastburn', wall(['protect'])).b.me.fainted, 'not when it does not hit');
		for (const move of ['acidspray', 'firespin', 'incinerate', 'inferno', 'poisongas', 'shellsidearm', 'smog']) is(use(holder(), move, wall(['splash'], { item: 'Leftovers' })).b.foe.item, '', move);
		is(secret().foe.status, 'brn', 'Secret Power');
		// Doubles: a storm in it hits once each, and both go off.
		b = battle([holder({ moves: ['heatwave'] }), holder()], [wall(), wall()], { doubles: true });
		b.p2.active.forEach(p => { p.setStatus('psn'); });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([b.dealt.length, b.p2.active.map(p => p.status)], [2, ['', '']], 'Heat Wave on two');
		b.p2.active.forEach(p => near(lost(p) - b.dealt[0].damage / p.maxhp, 1 / 5, 'both detonate'));
		// Crests: Zangoose with its own poison, Shiinotic draining the seeded foe.
		b = battle([holder(), mon('Zangoose', 'Zangoose Crest', ['splash'], PLAIN)], wall());
		b.p1.pokemon[1].hp = 100;
		b.p1.pokemon[1].setStatus('tox');
		turn(b, 'switch 2');
		near(b.p1.active[0].hp - 100, b.p1.active[0].maxhp / 4, 'Zangoose Crest: Poison Heal, coming in and at the end', 0.05);
	},

	tempestfield() {
		let b = battle(seeded(), wall(['rockslide']));
		is([b.field.terrain, !!b.p1.sideConditions.wideguard], ['electricterrain', true], 'the seed');
		turn(b);
		ok(!lost(b.me), 'Wide Guard');
		times(holder(), 'heatwave', 1);
		for (const move of ['aircutter', 'electroweb', 'icywind']) {
			times(holder(), move, 1.3, wall(), {}, move, 0.05);
			b = use(holder(), move).b;
			near(b.me.maxhp - b.me.hp, b.dealt[0].damage / 4, `${move}: recoil`, 0.1);
		}
		times(holder(), 'wingattack', 1);
		is(use(holder(), 'raindance').b.field.terrain, 'electricterrain', 'rain');
		is(battle(mon('Pelipper', '', ['splash'], { ability: 'Drizzle' }), wall()).field.terrain, 'electricterrain', 'by Drizzle too');
		is(use(holder(), 'sunnyday').b.field.terrain, '', 'no other weather');
		// Abilities.
		boosts(battle(holder({ ability: 'Big Pecks' }), wall()).me, { def: 1 }, 'Big Pecks');
		boosts(battle(mon('Cramorant', '', ['splash'], { ability: 'Gulp Missile' }), wall()).me, { def: 1 }, 'Gulp Missile');
		b = use(holder(), 'tackle', wall(['splash'], { ability: 'Static' })).b;
		near(lost(b.me), 1 / 8, 'Static');
		ok(!lost(use(holder(), 'swift', wall(['splash'], { ability: 'Static' })).b.me), 'by contact');
		const scales = wall(['splash'], { ability: 'Multiscale' });
		near(use(holder({ ability: 'Pressure' }), 'wingattack', scales).damage / use(holder(), 'wingattack', scales).damage, 2, 'Pressure');
		is(use(holder({ ability: 'Pressure' }), 'tackle', scales).damage, use(holder(), 'tackle', scales).damage, 'Flying moves only');
		// Moves.
		times(holder(), 'wildcharge', 1.3);
		times(holder(), 'airslash', 1.5, wall(), { weather: 'raindance' });
		times(holder(), 'thunderbolt', 1.5 * 1.3, wall(), { weather: 'raindance' }, 'Thunderbolt, with the terrain');
		times(holder(), 'airslash', 1);
		b = use(holder(), 'whirlwind', [mon('Machamp', '', ['splash'], PLAIN), wall()]).b;
		near(lost(b.p2.pokemon[1]), 1 / 4, 'Whirlwind');
		is(b.p2.active[0].species.name, 'Blissey', 'and out');
		is(['bleakwindstorm', 'blizzard', 'hurricane', 'sandsearstorm', 'thunder', 'wildboltstorm'].map(move => accuracyOf(move)), [100, 100, 100, 100, 100, 100], 'accuracy');
		is(accuracyOf('thunder', holder(), wall(), { weather: 'raindance' }), true, 'in rain as ever');
		const quick = mon('Ninjask', '', ['tackle'], PLAIN);
		for (const move of ['gust', 'twister']) { const log = turn(battle(holder({ moves: [move] }), quick)); ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), move); }
		ok(!lost(use(holder(), 'supercellslam', wall(['protect'])).b.me), 'Supercell Slam');
		for (const [move, type] of [['raindance', 'Water'], ['snowscape', 'Ice'], ['hail', 'Ice']]) {
			b = battle(holder({ moves: [move, 'splash'] }), wall());
			turn(b);
			ok(!b.dealt.length, 'not yet');
			ok(turn(b, 'move 2').includes('|Weather Ball|'), move);
			is(b.dealt.map(hit => [hit.id, hit.type]), [['weatherball', type]], move);
			turn(b, 'move 2');
			ok(!b.dealt.length, 'once');
		}
		b = battle([holder({ moves: ['raindance'] }), holder()], wall());
		turn(b);
		ok(!turn(b, 'switch 2').includes('Weather Ball'), 'not if it has left');
		ok(secret().foe.volatiles.confusion, 'Secret Power');
		// Doubles: recoil from the damage to both.
		b = battle([holder({ moves: ['aircutter'] }), holder()], [wall(), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		near(b.me.maxhp - b.me.hp, kit.total(b.dealt) / 4, 'recoil from both', 0.05);
		// Crests: Raikou's rain is only its own, so no terrain comes of it (its own does).
		b = battle(mon('Gothitelle', 'Gothitelle Crest', ['splash'], PLAIN), wall());
		ok(!b.field.terrain, 'a Crest changes nothing here');
	},

	forgottenbattlefield() {
		let b = battle(seeded(), wall());
		boosts(b.me, { atk: 1, spe: 1 }, 'the seed');
		is(b.me.ability, 'mummy', 'Mummy');
		// The Rusted items.
		const up = (who, stats) => ({ before: x => Object.assign(x[who].boosts, stats) });
		is(use(holder({ item: 'Rusted Sword' }), 'tackle', wall(), up('foe', { def: 2 })).damage, use(holder(), 'tackle').damage, 'Rusted Sword');
		is(use(holder({ item: 'Rusted Sword' }), 'swift', wall(), up('foe', { spd: 2 })).damage, use(holder(), 'swift').damage, 'Sp. Def');
		ok(use(holder({ item: 'Rusted Sword' }), 'tackle', wall(), up('foe', { def: -1 })).damage > use(holder(), 'tackle').damage, 'raised only');
		const shield = wall(['splash'], { item: 'Rusted Shield' });
		is(use(holder(), 'tackle', shield, up('me', { atk: 2 })).damage, use(holder(), 'tackle').damage, 'Rusted Shield');
		is(use(holder(), 'swift', shield, up('me', { spa: 2 })).damage, use(holder(), 'swift').damage, 'Sp. Atk');
		ok(use(holder(), 'tackle', shield, up('me', { atk: -2 })).damage < use(holder(), 'tackle').damage, 'raised only');
		// Fallen Valor.
		const ghost = (moves, species = 'Gengar') => mon(species, '', moves, PLAIN);
		const four = ['splash', 'protect', 'tackle', 'shadowball'];
		b = battle([ghost(four), holder(), holder()], wall());
		b.me.moveSlots[3].pp = 5;
		b.me.faint(); b.faintMessages();
		is(b.p1.pokemon.slice(1).map(p => p.moves), [['splash', 'shadowball'], ['splash', 'shadowball']], 'the fourth move');
		b = battle([ghost(four), holder(), holder()], wall(['nightshade']));
		b.me.moveSlots[3].pp = 5;
		b.me.hp = 1;
		turn(b);
		b.choose('p1', 'switch 2');
		b.foe.setType('Psychic');
		turn(b, 'move 2');
		is(b.dealt.filter(hit => hit.by === 'p1').map(hit => hit.id), ['shadowball'], 'in use');
		turn(b, 'switch 3');
		is(b.p1.pokemon.filter(p => p.hp).map(p => p.moveSlots[1].pp), [4, 4], 'one PP for all');
		is(b.p1.activeRequest.active[0].moves.length, 2, 'and in the request');
		b = battle([ghost(['splash', 'tackle', 'protect', 'shellsmash']), holder()], wall());
		b.me.faint(); b.faintMessages();
		is(b.p1.pokemon[1].moves, ['splash'], 'not Shell Smash');
		b = battle([mon('Mew', '', four, PLAIN), holder()], wall());
		b.me.faint(); b.faintMessages();
		is(b.p1.pokemon[1].moves, ['splash'], 'Ghost types only');
		// Abilities.
		times(holder({ ability: 'Mummy' }), 'tackle', 0.5);
		b = battle(holder({ ability: 'Mummy' }), wall());
		near(b.me.getStat('spe') / b.me.storedStats.spe, 0.5, 'Mummy');
		ok(use(holder(), 'tackle', wall(['splash'], { ability: 'Cursed Body' })).b.me.volatiles.torment, 'Cursed Body');
		b = battle(holder({ ability: 'Pressure', moves: ['splash', 'tackle'] }), wall());
		ok(b.foe.volatiles.taunt && b.me.moveSlots.every(slot => slot.pp === slot.maxpp - 1), 'Pressure');
		const firm = [holder({ ability: 'Stalwart' }), holder()];
		b = battle(firm, mon('Gyarados', '', ['whirlwind'], { ability: 'Intimidate' }));
		boosts(b.me, { atk: 1 }, 'Stalwart');
		turn(b);
		is(b.p1.active[0], b.me, 'and stays');
		// Moves.
		b = use(holder(), 'spite', wall(), { before: x => { x.me.hp = 100; } }).b;
		near(b.me.hp - 100, b.me.maxhp / 4, 'Spite, even in vain');
		for (const move of ['smartstrike', 'gigatonhammer']) {
			times(holder(), move, 2, mon('Registeel', '', ['splash'], PLAIN));
			times(holder(), move, 2, mon('Machamp', '', ['splash'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } }));
			times(holder(), move, 1);
		}
		times(mon('Registeel', '', ['splash'], PLAIN), 'sacredsword', 120 / 90);
		times(holder(), 'sacredsword', 1);
		b = battle([holder({ moves: ['ominouswind'] }), holder(), holder()], mon('Alakazam', '', ['splash'], PLAIN));
		turn(b);
		const calm = b.dealt[0].damage;
		b.foe.hp = b.foe.maxhp;
		b.p1.pokemon[1].faint(); b.p1.pokemon[2].faint(); b.faintMessages();
		turn(b);
		near(b.dealt[0].damage / calm, 80 / 60, 'Ominous Wind', 0.05);
		const slow = mon('Slowbro', '', ['splash'], PLAIN);
		for (const trouble of ['taunt', 'torment', 'confusion', 'leechseed', 'saltcure', 'yawn', 'trapped', 'partiallytrapped', 'encore', 'embargo']) {
			times(holder(), 'hex', 2, slow, {
				before: x => { if (x.field.pseudoWeather.forgottenbattlefield) { x.foe.lastMove = x.dex.moves.get('splash'); ok(x.foe.addVolatile(trouble, x.me, x.dex.getActiveMove('whirlpool')), trouble); } },
			}, `Hex and ${trouble}`);
		}
		times(holder(), 'hex', 1, slow, {});
		b = battle([holder({ moves: ['grudge'] }), holder()], mon('Snorlax', '', ['seismictoss', 'splash'], { ...PLAIN, evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 0 } }));
		b.me.hp = 1;
		turn(b);
		ok(b.me.fainted, 'Grudge');
		is(Object.keys(b.foe.volatiles).length, 3, 'three conditions');
		b = battle([holder({ moves: ['retaliate'] }), holder()], [mon('Venusaur', '', ['splash'], PLAIN), holder()]);
		is(use(mon('Venusaur', '', ['splash'], PLAIN), 'retaliate').hits[0].type, 'Grass', 'Retaliate');
		ok(!use(holder(), 'retaliate').b.foe.volatiles.perishsong && use(holder(), 'retaliate', wall(), { before: x => { x.p1.faintedLastTurn = x.me; } }).b.foe.volatiles.perishsong.duration === 3, 'with Perish Song');
		const dance = fell => use(holder(), 'swordsdance', wall(), { before: x => { if (fell) x.p2.faintedLastTurn = x.foe; x.p1.totalFainted = 2; } }).b;
		b = dance(true);
		near(b.runEvent('BasePower', b.me, b.foe, b.dex.getActiveMove('tackle'), 1000, true), 1200, 'Swords Dance');
		ok(!dance(false).me.hasAbility('supremeoverlord'), 'after a faint only');
		b = use(holder(), 'icebeam', wall(['kingsshield']), { lucky: true, before: x => { x.foe.speed = 999; } }).b;
		is([b.me.status, b.dealt.length], ['frz', 0], "King's Shield");
		boosts(use(holder(), 'rocktomb', wall(['kingsshield'])).b.me, { spe: -1 }, "King's Shield, boosts");
		is(use(holder(), 'thunderbolt', wall(['kingsshield'])).b.me.status, '', 'by chance as ever');
		ok(flinches(), 'Secret Power');
		// Doubles: Pressure for both, and the heir on the field has its new move at once.
		b = battle([holder({ ability: 'Pressure' }), ghost(four), holder()], [wall(), wall()], { doubles: true });
		is(b.p2.active.map(p => !!p.volatiles.taunt), [true, true], 'Pressure, both');
		b.p1.active[1].faint(); b.faintMessages();
		is(b.me.moves, ['splash', 'shadowball'], 'Fallen Valor, next to it');
		// Crests: Dusknoir is a Ghost, and its fourth move is passed on too.
		b = battle([mon('Dusknoir', 'Dusknoir Crest', four, { ability: 'Pressure' }), holder()], wall());
		b.me.faint(); b.faintMessages();
		is(b.p1.pokemon[1].moves, ['splash', 'shadowball'], 'Dusknoir Crest');
	},

	fable() {
		let b = battle(seeded({ moves: ['tackle'] }), [wall(['tackle']), wall()]);
		ok([b.me, b.foe].every(p => p.volatiles.healblock && p.hasAbility('stakeout')), 'the seed');
		turn(b, 'move 1', 'switch 2');
		const fresh = b.dealt[0].damage;
		turn(b);
		near(fresh / b.dealt[0].damage, 2, 'Stakeout');
		b = use(holder(), 'confuseray').b;
		ok(b.foe.volatiles.torment && !b.foe.volatiles.confusion, 'Unyielding Frenzy');
		b = battle([holder(), holder()], wall());
		b.p1.pokemon[1].hp = 5;
		b.p1.pokemon[1].setStatus('brn');
		b.me.faint(); b.faintMessages(); b.checkWin();
		b.p1.pokemon[1].hp = 5;
		b.runEvent('SwitchIn', b.p1.pokemon[1]);
		is([b.p1.pokemon[1].hp, b.p1.pokemon[1].status], [b.p1.pokemon[1].maxhp, ''], 'Final Boss');
		// Abilities.
		b = battle(holder({ ability: 'Frisk' }), wall());
		ok(b.foe.volatiles.embargo && !b.foe.volatiles.torment && !b.me.volatiles.embargo, 'Frisk');
		ok(!battle(holder({ ability: 'Frisk' }), wall(['splash'], { ability: 'Klutz' })).foe.volatiles.embargo, 'not with Klutz');
		for (const ability of ['Anger Point', 'Berserk', 'Mold Breaker', 'Reckless', 'Hustle']) {
			times(holder({ ability }), 'tackle', 1.5, wall(), {}, ability);
			times(holder({ ability }), 'swift', 1.5, wall(), {}, ability);
			b = battle(holder({ ability }), wall());
			ok(b.me.volatiles.taunt && b.me.volatiles.torment, `${ability}: its price`);
		}
		b = battle(holder({ ability: 'Truant', moves: ['tackle', 'swift'] }), wall());
		turn(b); turn(b, 'move 2');
		ok(b.dealt.length === 1 && b.me.volatiles.torment, 'Truant');
		times(holder({ ability: 'Queenly Majesty' }), 'tackle', 1.5);
		const rivals = (mine, theirs) => use(holder({ ability: 'Rivalry', gender: mine }), 'tackle', { ...mon('Snorlax', '', ['splash'], PLAIN), gender: theirs }).damage;
		const alone = use(holder({ gender: 'M' }), 'tackle', mon('Snorlax', '', ['splash'], PLAIN)).damage;
		for (const [mine, theirs] of [['M', 'M'], ['M', 'F']]) near(rivals(mine, theirs) / alone, 1.25, `Rivalry ${mine} ${theirs}`, 0.04);
		near(use(holder({ ability: 'Rivalry' }), 'tackle', mon('Registeel', '', ['splash'], PLAIN)).damage / use(holder(), 'tackle', mon('Registeel', '', ['splash'], PLAIN)).damage, 1.25, 'Rivalry without a gender', 0.08);
		b = use(holder({ ability: 'Gluttony' }), 'tackle', wall(['splash'], { item: 'Leftovers' }), { lucky: true, before: x => { x.me.hp = 100; } }).b;
		is(b.foe.item, '', 'Gluttony');
		near(b.me.hp - 100, b.me.maxhp / 4, 'Gluttony');
		is(use(holder({ ability: 'Gluttony' }), 'swift', wall(['splash'], { item: 'Leftovers' }), { lucky: true }).b.foe.item, 'leftovers', 'by contact');
		b = battle([holder({ ability: 'Healer' }), holder()], wall());
		b.me.hp = 100;
		turn(b, 'switch 2');
		near(b.p1.pokemon[1].hp - 100, b.p1.pokemon[1].maxhp / 4, 'Healer');
		// Moves.
		for (const move of ['outrage', 'thrash']) {
			times(holder(), move, 2, wall(['splash'], { ability: 'Multiscale' }), {});
			ok(!lost(use(holder(), move, wall(['splash'], { item: 'Rocky Helmet' })).b.me), `${move}: no contact`);
		}
		const singer = moves => battle(mon('Meloetta', '', moves, PLAIN), wall()).me.species.name;
		is([singer(['relicsong']), singer(['splash'])], ['Meloetta-Pirouette', 'Meloetta'], 'Relic Song');
		b = battle([holder({ moves: ['nobleroar'] }), holder()], wall());
		turn(b);
		is(b.requestState, 'switch', 'Noble Roar');
		times(holder(), 'dragonclaw', 90 / 80);
		b = battle(holder(), wall());
		is(b.runEvent('ModifyMove', b.me, b.foe, b.dex.getActiveMove('dragonclaw'), b.dex.getActiveMove('dragonclaw')).critRatio, 2, 'Dragon Claw');
		b = use(holder(), 'hyperbeam').b;
		boosts(b.me, { spa: -2 }, 'Hyper Beam');
		ok(!b.me.volatiles.mustrecharge, 'and no rest');
		b = use(holder(), 'dragonrage').b;
		boosts(b.me, { spe: 1 }, 'Dragon Rage');
		ok(b.me.volatiles.focusenergy && b.me.volatiles.torment && !lost(b.foe), 'Dragon Rage');
		for (const hp of [100, 9999]) {
			b = battle(holder({ moves: ['wish', 'splash'] }), wall());
			b.me.hp = Math.min(hp, b.me.maxhp);
			b.me.setStatus('par');
			turn(b); turn(b, 'move 2');
			is(b.me.status, '', 'Wish');
		}
		times(holder(), 'rage', 3, wall(), { before: x => { x.me.timesAttacked = 2; } }, 'Rage', 0.06);
		times(holder(), 'rage', 8, wall(), { before: x => { x.me.timesAttacked = 20; } }, 'Rage at its most', 0.06);
		b = use(holder(), 'dragontail', [wall(), wall(), wall()]).b;
		ok(b.p2.active[0] !== b.foe && b.p2.active[0].volatiles.torment, 'Dragon Tail');
		turn(b, 'move 1', 'switch 2');
		b = use(holder(), 'dragontail', wall()).b;
		ok(!b.foe.volatiles.torment, 'only who comes in');
		b = use(holder(), 'secretpower', wall(), { lucky: true, before: x => { x.foe.boosts.def = 2; x.foe.boosts.spe = -1; } }).b;
		boosts(b.foe, { spe: -1 }, 'Secret Power');
		// Doubles: Heal Block for all four.
		b = battle([seeded(), holder()], [wall(), wall()], { doubles: true });
		is(b.getAllActive().map(p => !!p.volatiles.healblock), [true, true, true, true], 'the seed, all four');
		// Crests: Rampardos with Mold Breaker.
		times(mon('Rampardos', 'Rampardos Crest', ['splash'], { ability: 'Mold Breaker' }), 'tackle', 1.5);
	},

	glitchfield() {
		is(battle(seeded(), wall()).me.getTypes(), ['???'], 'the seed');
		// The split: by type.
		const kind = move => { const x = battle(mon('Mew', '', [move], PLAIN), mon('Venusaur', '', ['splash'], PLAIN)); let seen; const { getDamage } = x.actions; x.actions.getDamage = function (s, t, m, ...rest) { if (s === x.me) seen ||= m.category; return getDamage.call(this, s, t, m, ...rest); }; turn(x); return seen; };
		is(['firepunch', 'crunch', 'outrage', 'aquajet', 'shadowball', 'sludgebomb', 'swift', 'moonblast', 'flashcannon'].map(kind), ['Special', 'Special', 'Special', 'Special', 'Physical', 'Physical', 'Physical', 'Physical', 'Physical'], 'by type');
		is(use(holder(), 'moonblast').hits[0].type, 'Normal', 'Fairy is Normal');
		// The higher of the two.
		let b = battle(mon('Blissey', '', ['splash'], PLAIN), mon('Alakazam', '', ['splash'], PLAIN));
		const ember = b.dex.getActiveMove('ember');
		const { spa, spd } = b.me.storedStats;
		near(b.runEvent('ModifySpA', b.me, b.foe, ember, spa), spd, 'Sp. Def to attack', 0.01);
		near(b.runEvent('ModifySpD', b.foe, b.me, ember, b.foe.storedStats.spd), b.foe.storedStats.spa, 'Sp. Atk to defend', 0.01);
		near(b.runEvent('ModifySpA', b.foe, b.me, ember, b.foe.storedStats.spa), b.foe.storedStats.spa, 'but the higher one', 0.01);
		boosts(use(holder(), 'nastyplot').b.me, { spa: 2, spd: 2 }, 'Nasty Plot');
		boosts(use(holder(), 'amnesia').b.me, { spa: 2, spd: 2 }, 'Amnesia');
		boosts(use(holder(), 'faketears').b.foe, { spd: -2 }, 'raises only');
		// The chart.
		const mod = (move, foe) => { const { hits } = use(holder(), move, mon(foe, '', ['splash'], PLAIN)); return hits.length ? hits[0].mod : null; };
		is([mod('dragonpulse', 'Dragonite'), mod('dragonpulse', 'Registeel'), mod('dragonpulse', 'Clefable')], [0, 0, 0], 'Dragon');
		is([mod('xscissor', 'Muk'), mod('sludgebomb', 'Pinsir'), mod('icebeam', 'Arcanine')], [1, 1, 0], 'Bug, Poison, Ice');
		is([mod('shadowball', 'Registeel'), mod('crunch', 'Registeel'), mod('shadowball', 'Alakazam')], [-1, -1, null], 'Ghost and Dark');
		// Critical hits for the faster.
		const ratio = (mine, theirs) => { const x = battle(mon(mine, '', ['splash'], PLAIN), mon(theirs, '', ['splash'], PLAIN)); return x.runEvent('ModifyCritRatio', x.me, x.foe, x.dex.getActiveMove('tackle'), 1); };
		is([ratio('Jolteon', 'Snorlax'), ratio('Snorlax', 'Jolteon')], [2, 1], 'critical hits');
		// Assault Vest.
		b = battle(holder({ item: 'Assault Vest', moves: ['splash', 'tackle'] }), wall());
		is(b.p1.activeRequest.active[0].moves.map(m => !!m.disabled), [false, false], 'Assault Vest allows status moves');
		turn(b);
		is(b.p1.activeRequest.active[0].moves.map(m => !!m.disabled), [false, true], 'and locks');
		b.me.takeItem();
		turn(b);
		is(b.p1.activeRequest.active[0].moves.map(m => !!m.disabled), [false, false], 'as long as it is held');
		// Moves.
		b = use(holder(), 'gigaimpact', [mon('Pichu', '', ['splash'], PLAIN), wall()]).b;
		ok(b.foe.fainted && !b.me.volatiles.mustrecharge, 'no recharge');
		ok(use(holder(), 'gigaimpact').b.me.volatiles.mustrecharge, 'or else');
		for (const move of ['roar', 'whirlwind']) ok(use(holder(), move, [wall(), wall()]).log.includes('|-fail|p1a'), move);
		b = battle(holder({ moves: ['sleeptalk', 'rest'] }), wall());
		b.me.setStatus('slp');
		b.me.statusState.time = b.me.statusState.startTime = 4;
		b.me.hp = 1;
		turn(b);
		is([b.me.hp, b.me.status, b.me.statusState.time], [b.me.maxhp, 'slp', 3], 'Rest by Sleep Talk');
		b = battle([holder({ moves: ['rage', 'splash'] }), holder()], wall());
		turn(b);
		is(b.p1.activeRequest.active[0].moves.map(m => m.id), ['rage'], 'Rage');
		for (let i = 0; i < 6; i++) turn(b);
		is(b.p1.activeRequest.active[0].moves.map(m => m.id), ['rage'], 'for good');
		is([accuracyOf('blizzard'), accuracyOf('blizzard', holder(), wall(), { weather: 'snowscape' })], [90, true], 'Blizzard');
		const sturdy = mon('Shuckle', '', ['splash'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } });
		for (const move of ['explosion', 'selfdestruct']) times(holder(), move, 2, sturdy);
		for (let i = 0; i < 25; i++) {
			const { log } = use(holder(), 'metronome', wall(), { seed: [i, 4, 4, 4] });
			const [, name] = /\|move\|p1a: Snorlax\|(?!Metronome)([^|]+)\|/.exec(log);
			ok(kit.dex.moves.get(name).basePower >= 70 || name === 'Nature Power', `Metronome: ${name}`);
		}
		boosts(secret().foe, { spe: -1 }, 'Secret Power');
		// Doubles: Surf is special and each target defends with its own better stat.
		b = battle([mon('Mew', '', ['surf'], PLAIN), holder()], [mon('Alakazam', '', ['splash'], PLAIN), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.dealt.length, 3, 'Surf on all');
		// Crests: Typhlosion's physical moves use its Sp. Atk, whatever is physical here.
		ok(use(mon('Typhlosion', 'Typhlosion Crest', ['splash'], PLAIN), 'flamethrower').damage > 0 && use(mon('Typhlosion', 'Typhlosion Crest', ['splash'], PLAIN), 'swift').damage > use(mon('Typhlosion', '', ['splash'], PLAIN), 'swift').damage, 'Typhlosion Crest');
	},
};
/** What the accuracy is once everything has had its say: true if it can't miss. */
function finalAccuracy(mine, move, foe) {
	const b = battle({ ...mine, moves: [move] }, foe);
	const active = b.dex.getActiveMove(move);
	return b.runEvent('Accuracy', b.foe, b.me, active, active.accuracy);
}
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
	for (const format of ['gen9allfangames', 'gen9nationaldex', 'gen9ou']) {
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
