'use strict';
/**
 * The Giga formes of Pokémon Rejuvenation and Silvally-Null (data/velvet/partner-rejuvenationreborn.js):
 * every stone, and every ability of theirs doing in a battle what its text says. The Aevian forms are in
 * partner.test.js, the Crests in partner-crests.test.js.
 *
 *   node test/partner-rejuvenationreborn.test.js
 */

const kit = require('./partner-kit');
const { TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use, total } = kit;
const GAME = 'gen9partnerrejuvenationreborn';
const { STONES, ABILITIES } = require('pokemon-showdown/dist/data/velvet/partner-rejuvenationreborn.js');

const GIGA = Object.keys(STONES).filter(id => STONES[id].into);
/** One with this ability, whatever it is. */
const has = (ability, moves = ['splash'], extra = {}) => mon('Snorlax', '', moves, { ability, ...extra });
const without = moves => has('No Ability', moves);
const sixteenth = pokemon => Math.floor(pokemon.maxhp / 16);

// ---- The stones.
kit.now = 'the stones';
is(GIGA.length, 33, '33 of them');
for (const id of GIGA) {
	const { of, into, name } = STONES[id];
	const mega = dex.species.get(into);
	const official = dex.species.get(of);
	ok(official.exists && !official.game && mega.exists && mega.isMega && mega.battleOnly === of && mega.requiredItem === name, `${of} into ${into}`);
	const b = battle(mon(of, name), wall());
	const log = turn(b, 'move 1 mega');
	ok(b.me.species.name === into && b.me.ability === dex.toID(mega.abilities[0]) && log.includes(`|-mega|p1a: ${official.baseSpecies}`), `${name}: ${b.me.species.name}`);
	is(b.me.getTypes(), mega.types, `${into}: its types`);
	is(b.me.baseStoredStats.spe, 2 * mega.baseStats.spe + 31 + 5, `${into}: its stats`);
	const kept = battle(mon(of, name), wall(['knockoff']));
	turn(kept);
	ok(kept.me.item === id || kept.me.fainted, `${name} cannot be knocked off`);
	const move = [...dex.species.getMovePool(official.id, true)].find(m => !['doubleteam', 'minimize', 'horndrill', 'fissure', 'guillotine', 'sheercold'].includes(m));
	const legal = (species, item, format) => TeamValidator.get(format).validateTeam([{ ...mon(species, item, [move]), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }]);
	for (const format of [GAME, kit.FORMAT]) {
		is(legal(of, name, format), null, `${of} with ${name} in ${format}`);
		is(legal(into, name, format), null, `or named ${into}`);
	}
	ok(legal(of, '', GAME), `${of} without it is no Pokemon of Rejuvenation's`);
	ok(legal(into, '', kit.FORMAT), `${into} without it is nothing`);
	ok(legal(of, name, 'gen9nationaldex'), 'and nowhere else');
}
{
	const b = battle(mon('Toxtricity-Low-Key', 'Toxtricityite'), wall());
	turn(b, 'move 1 mega');
	is(b.me.species.name, 'Toxtricity-Mega-R', 'the other Toxtricity too');
}
console.log(`  ${GIGA.length} stones: each Mega Evolves its Pokemon, in this game's formats alone`);

// ---- The abilities.
const TESTS = {
	desserttray() {
		const b = battle([has('Dessert Tray'), without()], [wall(), wall()], { doubles: true });
		for (const p of b.p1.active) p.sethp(100);
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(b.p1.active.map(p => p.hp), b.p1.active.map(p => 100 + sixteenth(p)), 'both heal');
	},
	saccharinenectar() {
		const b = battle([has('Saccharine Nectar'), without()], [wall(), mon('Pikachu')]);
		is(b.foe.boosts.spe, -1, 'the foe is slowed');
		turn(b, 'switch 2', 'switch 2');
		turn(b, 'switch 2');
		is(b.p2.active[0].boosts.spe, 0, 'only the first time');
	},
	waterbarrage() {
		const b = battle([has('Water Barrage'), without()], wall());
		const lost = () => { const { hp } = b.foe; turn(b); return hp - b.foe.hp; };
		const part = n => Math.floor(b.foe.maxhp * n / 16);
		is([lost(), lost()], [part(1), part(2)], '1/16, then 2/16');
		turn(b, 'switch 2');
		b.foe.sethp(b.foe.maxhp);
		turn(b, 'switch 2');
		is(b.foe.maxhp - b.foe.hp, part(3), 'then 3/16, a switch or not');
		b.foe.sethp(b.foe.maxhp);
		is(lost(), part(1), 'and from the start');
		const water = battle(has('Water Barrage'), mon('Vaporeon', '', ['splash'], PLAIN));
		turn(water);
		is(water.foe.hp, water.foe.maxhp, 'nothing to a Water type');
		const guard = battle(has('Water Barrage'), wall(['splash'], { ability: 'Magic Guard' }));
		turn(guard);
		is(guard.foe.hp, guard.foe.maxhp, 'nor to Magic Guard');
	},
	wildflare() {
		const b = battle(has('Wild Flare'), wall());
		turn(b);
		is(b.foe.maxhp - b.foe.hp, sixteenth(b.foe), '1/16');
		b.foe.sethp(b.foe.maxhp);
		b.foe.setStatus('brn');
		turn(b);
		is(b.foe.maxhp - b.foe.hp, sixteenth(b.foe) + Math.floor(b.foe.maxhp / 8), '1/8 if burned, and the burn');
		const fire = battle(has('Wild Flare'), mon('Flareon', '', ['splash'], PLAIN));
		turn(fire);
		is(fire.foe.hp, fire.foe.maxhp, 'nothing to a Fire type');
	},
	pollenflight() {
		const b = battle(has('Pollenflight', ['splash', 'leechseed']), wall());
		b.me.sethp(100);
		turn(b);
		is([b.foe.maxhp - b.foe.hp, b.me.hp - 100], [sixteenth(b.foe), sixteenth(b.foe)], 'drains 1/16');
		b.foe.sethp(b.foe.maxhp);
		turn(b, 'move 2');
		is(b.foe.maxhp - b.foe.hp, Math.floor(b.foe.maxhp / 8), 'only Leech Seed once it is seeded');
		const grass = battle(has('Pollenflight'), mon('Leafeon', '', ['splash'], PLAIN));
		turn(grass);
		is(grass.foe.hp, grass.foe.maxhp, 'nothing to a Grass type');
	},
	hotshot() {
		const foe = mon('Wobbuffet', '', ['splash'], PLAIN);
		const times = move => use(has('Hotshot'), move, foe).damage / use(without(), move, foe).damage;
		for (const move of ['shadowball', 'sludgebomb', 'mudshot', 'gunkshot']) near(times(move), 1.3, move);
		near(times('psychic'), 1, 'not Psychic');
		const b = battle(has('Hotshot', ['zapcannon']), wall(['zapcannon', 'dig']));
		b.randomChance = (a, of) => a >= of;
		turn(b);
		is(b.dealt.length, 2, 'both hit at 50 accuracy');
		turn(b, 'move 1', 'move 2');
		b.dealt.length = 0;
		b.choose('p1', 'default');
		b.choose('p2', 'default');
		ok(b.dealt.some(hit => hit.by === 'p1') || b.foe.volatiles['dig'], 'and it hits under the ground');
	},
	coalfurnace() {
		const b = battle(has('Coal Furnace', ['splash', 'flamethrower', 'psychic']), wall(['rockslide', 'splash']));
		turn(b, 'move 2', 'move 2');
		const plain = total(b.dealt);
		const { hp } = b.me;
		turn(b);
		is([b.me.hp, b.dealt.length], [hp, 0], 'immune to Rock');
		turn(b, 'move 3', 'move 2');
		turn(b, 'move 2', 'move 2');
		near(total(b.dealt) / plain, 1.5, 'the next Fire attack is stronger');
		turn(b, 'move 2', 'move 2');
		near(total(b.dealt) / plain, 1, 'the next one only');
	},
	quakeproof() {
		const taken = (ability, move) => { const b = battle([has(ability), without()], [wall([move]), wall()], { doubles: true }); turn(b, 'move 1, move 1', 'move 1, move 1'); return b.dealt.filter(hit => hit.to.side === b.p1).map(hit => hit.damage); };
		const [mine, plain] = [taken('Quakeproof', 'earthquake'), taken('No Ability', 'earthquake')];
		for (const i of [0, 1]) near(mine[i] / plain[i], 0.5, i ? 'its ally' : 'itself');
		near(taken('Quakeproof', 'rockslide')[0] / taken('No Ability', 'rockslide')[0], 1, 'not from Rock');
	},
	extrafluffymane() {
		const taken = ability => { const b = battle([has(ability), without()], [wall(['swift']), wall()], { doubles: true }); turn(b, 'move 1, move 1', 'move 1, move 1'); return b.dealt.map(hit => hit.damage); };
		const [mine, plain] = [taken('Extra-Fluffy Mane'), taken('No Ability')];
		for (const i of [0, 1]) near(mine[i] / plain[i], 0.75, i ? 'its ally' : 'itself', 0.05);
		const b = battle(has('Extra-Fluffy Mane'), wall(['bodyslam', 'swift']));
		turn(b, 'move 1', 'move 2');
		ok(!b.foe.volatiles['partiallytrapped'], 'nothing without contact');
		const { hp } = b.foe;
		turn(b);
		ok(b.foe.volatiles['partiallytrapped'], 'contact binds');
		is(hp - b.foe.hp, Math.floor(b.foe.maxhp / 8), 'and hurts');
	},
	souleater() {
		const b = battle(mon('Mew', '', ['splash'], { ability: 'Soul Eater' }), wall(['shadowball']));
		b.me.sethp(100);
		turn(b);
		is([b.me.hp, b.dealt.length], [100 + Math.floor(b.me.maxhp / 4), 0], 'Ghost heals it');
	},
	deadeye() {
		const crit = ability => use(has(ability), 'frostbreath').damage;
		near(crit('Deadeye') / crit('No Ability'), 1.5, 'its critical hits');
		near(use(has('Deadeye'), 'icebeam').damage / use(without(), 'icebeam').damage, 1, 'not other hits');
		const b = battle(has('Deadeye', ['icebeam']), wall());
		is(b.runEvent('ModifyCritRatio', b.me, b.foe, b.dex.getActiveMove('icebeam'), 1), 2, 'one stage up');
	},
	foamspray() {
		const b = battle([has('Foam Spray'), without()], [wall(['swift']), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([...b.p1.active, ...b.p2.active].map(p => p.boosts.def), [0, -1, -1, -1], 'everyone around it');
	},
	protectiverime() {
		const b = battle([has('Protective Rime', ['boomburst', 'splash']), without()], [wall(), wall()], { doubles: true });
		const ally = b.p1.active[1];
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(ally.hp, ally.maxhp, 'its ally is not hurt');
		ok(b.p1.sideConditions['auroraveil'], 'Aurora Veil without snow');
		turn(b, 'move 2, move 1', 'move 1, move 1');
		ok(!b.p1.sideConditions['auroraveil'], 'for two turns');
	},
	chifocus() {
		const b = battle([has('Chi Focus', ['icebeam']), without(['icebeam'])], [wall(), wall()], { doubles: true });
		for (const p of b.p1.active) is(b.runEvent('ModifyCritRatio', p, b.p2.active[0], b.dex.getActiveMove('icebeam'), 1), 3, 'two stages up');
		is(b.runEvent('ModifyCritRatio', b.p2.active[0], b.p1.active[0], b.dex.getActiveMove('icebeam'), 1), 1, 'not a foe');
	},
	gravitycontrol() {
		const b = battle(has('Gravity Control', ['zapcannon', 'yawn']), mon('Skarmory', '', ['earthquake', 'thousandarrows'], PLAIN));
		ok(b.field.pseudoWeather['gravity'], 'sets Gravity');
		ok(!b.me.isGrounded() && b.foe.isGrounded(), 'floats in it, a Flying type does not');
		turn(b, 'move 2');
		is(b.dealt.length, 0, 'Earthquake does nothing');
		turn(b, 'move 2', 'move 2');
		ok(b.me.isGrounded() && b.dealt.length === 1, 'Thousand Arrows brings it down');
		for (const idol of ['Solar Idol', 'Lunar Idol']) {
			const c = battle(has(idol), mon('Skarmory', '', ['smackdown'], PLAIN));
			ok(!c.me.isGrounded(), `${idol} floats`);
			turn(c);
			ok(c.me.isGrounded(), `${idol}: Smack Down brings it down`);
		}
	},
	junglebeat() {
		near(use(has('Jungle Beat'), 'energyball').damage / use(without(), 'energyball').damage, 1.3, 'Grass moves');
		near(use(has('Jungle Beat'), 'hypervoice').damage / use(without(), 'hypervoice').damage, 1.3, 'sound moves');
		near(use(has('Jungle Beat'), 'icebeam').damage / use(without(), 'icebeam').damage, 1, 'not others');
		is(use(has('Jungle Beat'), 'energyball', wall(['splash'], { ability: 'Soundproof' })).hits.length, 0, 'Grass moves are sound');
		const taken = ability => { const b = battle(has(ability), wall(['hypervoice'])); turn(b); return total(b.dealt); };
		near(taken('Jungle Beat') / taken('No Ability'), 0.5, 'takes half from sound', 0.05);
	},
};
const GIGA_ABILITIES = Object.keys(ABILITIES).filter(id => ABILITIES[id].num <= -921);
kit.run(TESTS, GIGA_ABILITIES, "the Giga formes' abilities");

// ---- Silvally-Null.
{
	kit.now = 'Silvally-Null';
	const null_ = item => mon('Silvally-Null', item, ['multiattack', 'splash'], { ability: 'RKS System' });
	for (const item of ['Up-Grade', 'Silvally Crest']) {
		const b = battle(null_(item), wall());
		is(b.me.getTypes(), ['???'], `${item}: no type`);
		is(b.me.hasAbility('beastboost'), item === 'Silvally Crest', 'Beast Boost with the Crest');
		turn(b);
		is([b.dealt[0].type, b.dealt[0].mod], ['???', 0], 'nor has Multi-Attack');
	}
	const b = battle(null_('Silvally Crest'), [mon('Shedinja', '', ['splash'], PLAIN), wall()]);
	turn(b);
	is(Object.values(b.me.boosts).reduce((sum, n) => sum + n), 1, 'and it works');
}
kit.done('partner-rejuvenationreborn');
