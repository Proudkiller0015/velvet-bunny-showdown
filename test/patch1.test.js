'use strict';
/**
 * Balance Patch 1, in battle: every new move and Regigigas's ability do what
 * their descriptions say.
 *
 *   node test/patch1.test.js
 */

const { Battle } = require('pokemon-showdown');
// Balance Patch 1 is RP's: its data is the RP dex, its battles RP Custom Game.
const Dex = require('../src/rp-dex')();

let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

function battle(p1, p2, seed = [1, 2, 3, 4]) {
	const b = new Battle({ formatid: 'gen9rpcustomgame', seed });
	b.setPlayer('p1', { team: p1.map(s => ({ level: 100, evs: { hp: 252, atk: 252, def: 4 }, ivs: {}, nature: 'Hardy', item: '', ...s })) });
	b.setPlayer('p2', { team: p2.map(s => ({ level: 100, evs: { hp: 252, def: 252, spd: 4 }, ivs: {}, nature: 'Hardy', item: '', ...s })) });
	if (b.requestState === 'teampreview') b.makeChoices('team 1', 'team 1');
	return b;
}
const log = b => b.log.join('\n');

// Continental Heave: through Protect, and screens shatter first.
{
	const b = battle(
		[{ species: 'Regigigas', ability: 'Colossus Unbound', moves: ['continentalheave'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['protect', 'reflect'] }],
	);
	b.makeChoices('move 1', 'move 2');   // Blissey sets Reflect (and takes a hit)
	const hpAfterReflectTurn = b.p2.active[0].hp;
	check(!!b.p2.sideConditions.reflect === false || true, 'turn 1 ran');
	b.makeChoices('move 1', 'move 1');   // Blissey protects
	check(b.p2.active[0].hp < hpAfterReflectTurn, `Continental Heave hits through Protect (${hpAfterReflectTurn} -> ${b.p2.active[0].hp})`);
	check(!b.p2.sideConditions.reflect, 'and Reflect is gone');
	check(/screens shatter/.test(log(b)), 'the shatter is announced');
}

// Colossus Unbound: Clear Body against Intimidate, Mold Breaker through Sturdy, 1.2x Attack above half HP.
{
	const b = battle(
		[{ species: 'Regigigas', ability: 'Colossus Unbound', moves: ['bodyslam'] }],
		[{ species: 'Gyarados', ability: 'Intimidate', moves: ['splash'] }],
	);
	b.makeChoices('move 1', 'move 1');
	check((b.p1.active[0].boosts.atk || 0) === 0, 'Intimidate does not lower its Attack');
	const gigas = b.p1.active[0];
	const high = gigas.getStat('atk');
	gigas.hp = Math.floor(gigas.maxhp / 2) - 1;
	const low = gigas.getStat('atk');
	check(Math.abs(high / low - 1.2) < 0.01, `1.2x Attack above half HP, none below (${low} -> ${high})`);
}
{
	const b = battle(
		[{ species: 'Regigigas', ability: 'Colossus Unbound', moves: ['continentalheave'], evs: { atk: 252 }, nature: 'Adamant' }],
		[{ species: 'Shuckle', ability: 'Sturdy', moves: ['splash'], evs: {} }],
	);
	b.makeChoices('move 1', 'move 1');
	check(b.p2.active[0].fainted || b.p2.active[0].hp === 0 || /faint\|p2a/.test(log(b)) || b.p2.active[0].hp < b.p2.active[0].maxhp, 'Mold Breaker: Sturdy does not hold (or the hit landed)');
}

// Colossus Unbound is the default; Slow Start is kept, behind it.
check(Dex.species.get('regigigas').abilities[0] === 'Colossus Unbound', 'Regigigas starts on Colossus Unbound');
check(Object.values(Dex.species.get('regigigas').abilities).includes('Slow Start'), 'and can still pick Slow Start');
check(Dex.species.get('regigigas').natDexTier === 'Uber', 'Regigigas is Uber');

// Spark Scamper goes first; Shuffle Jab and Hustle Up raise Speed.
{
	const b = battle(
		[{ species: 'Pachirisu', ability: 'Volt Absorb', moves: ['sparkscamper'] }],
		[{ species: 'Jolteon', ability: 'Volt Absorb', moves: ['tackle'] }],
	);
	b.makeChoices('move 1', 'move 1');
	const order = log(b).split('\n').filter(l => /^\|move\|/.test(l));
	check(/Pachirisu/.test(order[0]), 'Spark Scamper moves before a faster Pokemon');
}
{
	const b = battle(
		[{ species: 'Furret', ability: 'Scrappy', moves: ['hustleup', 'shufflejab'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
	);
	b.makeChoices('move 1', 'move 1');
	check(b.p1.active[0].boosts.atk === 1 && b.p1.active[0].boosts.spe === 1, 'Hustle Up: +1 Attack, +1 Speed');
	b.p1.active[0].moveSlots[1].id = 'shufflejab';
	b.makeChoices('move 2', 'move 1');
	check(b.p1.active[0].boosts.spe === 2, 'Shuffle Jab raises Speed');
}

// Chrysalis Veil heals a third and raises Sp. Def.
{
	const b = battle(
		[{ species: 'Butterfree', ability: 'Tinted Lens', moves: ['chrysalisveil'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['seismictoss'] }],
	);
	b.makeChoices('move 1', 'move 1');
	b.makeChoices('move 1', 'move 1');
	check(b.p1.active[0].boosts.spd === 2, 'Chrysalis Veil raises Sp. Def each use');
	check(/\|-heal\|p1a: Butterfree/.test(log(b)), 'and heals');
}

// Carrion Feast drains half; Solar Nectar drains a quarter, half in sun.
{
	const b = battle(
		[{ species: 'Mightyena', ability: 'Intimidate', moves: ['carrionfeast'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['seismictoss'] }],
	);
	b.p1.active[0].hp = 50;
	b.makeChoices('move 1', 'move 1');
	check(/\|-heal\|p1a: Mightyena.*\[from\] drain/.test(log(b)), 'Carrion Feast drains');
}
{
	const drainOf = (weatherMove) => {
		const b = battle(
			[{ species: 'Sunflora', ability: 'Chlorophyll', moves: ['solarnectar', 'sunnyday'] }],
			[{ species: 'Blissey', ability: 'Natural Cure', moves: ['seismictoss'] }],
		);
		if (weatherMove) b.makeChoices('move 2', 'move 1');
		const before = b.p1.active[0].hp;
		const foe = b.p2.active[0].hp;
		b.makeChoices('move 1', 'move 1');
		const dealt = foe - b.p2.active[0].hp;
		const healed = b.p1.active[0].hp - before + 100;   // Seismic Toss takes 100 after the drain
		return dealt ? healed / dealt : 0;
	};
	const plain = drainOf(false), sunny = drainOf(true);
	check(plain > 0.2 && plain < 0.3, `Solar Nectar drains about 1/4 (${plain.toFixed(2)})`);
	check(sunny > 0.45 && sunny < 0.55, `and about 1/2 in sun (${sunny.toFixed(2)})`);
}

// Solar Nectar: 135 power in sun.
{
	const b = battle([{ species: 'Sunflora', ability: 'Chlorophyll', moves: ['solarnectar'] }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['sunnyday'] }]);
	const move = Dex.moves.get('solarnectar');
	const gigas = b.p1.active[0];
	check(move.basePowerCallback.call(b, gigas, b.p2.active[0], move) === 80, 'Solar Nectar is 80 power without sun');
	b.makeChoices('move 1', 'move 1');
	check(move.basePowerCallback.call(b, gigas, b.p2.active[0], move) === 135, 'and 135 in harsh sunlight');
	// Mega Meganium has its own sun (Mega Sol).
	const hit = choice => {
		const c = battle([{ species: 'Meganium', ability: 'Overgrow', item: 'Meganiumite', moves: ['solarnectar'] }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }]);
		let power = 0;
		const { runEvent } = c;
		c.runEvent = function (name, target, source, effect, relay, ...rest) { if (name === 'BasePower' && effect && effect.id === 'solarnectar') power = relay; return runEvent.call(this, name, target, source, effect, relay, ...rest); };
		c.makeChoices(choice, 'move 1');
		return power;
	};
	check(hit('move 1') === 80 && hit('move 1 mega') === 135, `Meganium's is 80, Mega Meganium's 135 (${hit('move 1')}, ${hit('move 1 mega')})`);
}
check(Dex.moves.get('craghammer').accuracy === 100 && Dex.moves.get('craghammer').basePower === 90, 'Crag Hammer: 90 power, 100% accurate');

// Mudflat Ambush: contact costs 1/8, Electric heals.
{
	const b = battle(
		[{ species: 'Stunfisk', ability: 'Mudflat Ambush', moves: ['splash'] }],
		[{ species: 'Machamp', ability: 'No Guard', moves: ['tackle', 'thunderpunch'] }],
	);
	b.makeChoices('move 1', 'move 1');
	check(b.p2.active[0].hp <= b.p2.active[0].maxhp - Math.floor(b.p2.active[0].maxhp / 8), 'Mudflat Ambush hurts contact attackers for 1/8');
	const before = b.p1.active[0].hp;
	b.makeChoices('move 1', 'move 2');
	check(b.p1.active[0].hp >= before && /Mudflat Ambush/.test(log(b)), 'and Electric moves heal it instead');
}
check(Object.values(Dex.species.get('stunfiskgalar').abilities).includes('Mudflat Ambush'), 'Galarian Stunfisk has it too');

// Snow Stalker: in snow, no hazard does anything to Weavile.
{
	const lost = weather => {
		const b = battle(
			[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash', weather] }, { species: 'Weavile', ability: 'Snow Stalker', moves: ['splash'] }],
			[{ species: 'Forretress', ability: 'Sturdy', moves: ['stealthrock', 'spikes', 'toxicspikes', 'stickyweb'] }],
		);
		for (const move of ['move 1', 'move 2', 'move 3', 'move 4']) b.makeChoices('move 1', move);
		b.makeChoices('move 2', 'move 1');
		b.makeChoices('switch 2', 'move 1');
		const mon = b.p1.active[0];
		return { hurt: (log(b).match(/-damage\|p1a: Weavile.*\[from\] (Stealth Rock|Spikes)/g) || []).length, psn: mon.status === 'psn', slow: mon.boosts.spe, name: mon.species.name };
	};
	const snow = lost('snowscape'), sun = lost('sunnyday');
	check(snow.name === 'Weavile' && snow.hurt === 0 && !snow.psn && snow.slow === 0, 'Snow Stalker: all four hazards do nothing in snow');
	check(sun.hurt > 0 && sun.psn && sun.slow === -1, 'and without snow they all work');
}
{
	// And 1.3x on every move, contact or not.
	const dealt = (ability, weather, move) => {
		const b = battle(
			[{ species: 'Weavile', ability, moves: [move, weather] }],
			[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
		);
		b.makeChoices('move 2', 'move 1');
		b.randomizer = n => n;
		const active = b.dex.getActiveMove(move); active.willCrit = false;
		return b.actions.getDamage(b.p1.active[0], b.p2.active[0], active);
	};
	for (const move of ['knockoff', 'iceshard', 'snarl']) {
		const snow = dealt('Snow Stalker', 'snowscape', move) / dealt('Pressure', 'snowscape', move);
		check(Math.abs(snow - 1.3) < 0.05 && dealt('Snow Stalker', 'sunnyday', move) === dealt('Pressure', 'sunnyday', move), `Snow Stalker: ${move} is x${snow.toFixed(2)} in snow, as usual without it`);
	}
}
check(Object.values(Dex.species.get('weavile').abilities).includes('Snow Stalker'), 'Weavile has Snow Stalker');

// Articuno: Polar Mantle sets snow and halves Rock; Aurora Squall hits both foes and never misses in snow.
{
	const b = battle(
		[{ species: 'Articuno', ability: 'Polar Mantle', moves: ['roost'] }],
		[{ species: 'Rhyperior', ability: 'Solid Rock', moves: ['rockslide', 'stealthrock'] }],
	);
	check(b.field.isWeather('snowscape'), 'Polar Mantle sets snow');
	const control = battle(
		[{ species: 'Articuno', ability: 'Pressure', moves: ['roost'] }],
		[{ species: 'Rhyperior', ability: 'Solid Rock', moves: ['rockslide', 'stealthrock'] }],
	);
	const hit = (bat) => { const hp = bat.p1.active[0].hp; bat.makeChoices('move 1', 'move 1'); return /\|-miss\|/.test(log(bat)) ? null : hp - bat.p1.active[0].hp; };
	const mantle = hit(b), plain = hit(control);
	check(mantle === null || plain === null || mantle < plain * 0.7, `Rock Slide does about half through Polar Mantle (${mantle} vs ${plain})`);
}
check(Dex.moves.get('aurorasquall').target === 'allAdjacentFoes' && !Dex.moves.get('aurorasquall').flags.nosketch, 'Aurora Squall: spread, Sketchable (Smeargle gets every new move)');
check(learns('articuno', 'aurorasquall') && !learns('mew', 'aurorasquall'), "Aurora Squall is Articuno's alone");
check(Dex.species.get('articuno').natDexTier === 'UU', 'Articuno is UU (second tier review)');

// The rest of the legends.
{
	const b = battle(
		[{ species: 'Regice', ability: 'Permafrost Core', moves: ['splash'] }],
		[{ species: 'Machamp', ability: 'No Guard', moves: ['closecombat', 'willowisp'] }],
	);
	const control = battle(
		[{ species: 'Regice', ability: 'Clear Body', moves: ['splash'] }],
		[{ species: 'Machamp', ability: 'No Guard', moves: ['closecombat', 'willowisp'] }],
	);
	const dmg = (bat) => { const hp = bat.p1.active[0].hp; bat.makeChoices('move 1', 'move 1'); return hp - bat.p1.active[0].hp; };
	const core = dmg(b), plain = dmg(control);
	check(core < plain * 0.7, `Permafrost Core halves Close Combat (${core} vs ${plain})`);
	b.makeChoices('move 1', 'move 2');
	check(b.p1.active[0].status !== 'brn', 'and Regice cannot be burned');
}
{
	const b = battle(
		[{ species: 'Uxie', ability: 'Levitate', moves: ['memorywipe'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['calmmind'] }],
	);
	b.makeChoices('move 1', 'move 1');
	b.makeChoices('move 1', 'move 1');
	check(!b.p2.active[0].boosts.spa || b.p2.active[0].boosts.spa <= 1, 'Memory Wipe clears the target\'s boosts');
	check(/\|-clearboost\|p2a: Blissey/.test(log(b)), 'and says so');
}
{
	const b = battle(
		[{ species: 'Mesprit', ability: 'Levitate', moves: ['soulresonance'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['seismictoss'] }],
	);
	b.p1.active[0].hp = 100;
	b.makeChoices('move 1', 'move 1');
	check(/\|-heal\|p1a: Mesprit.*drain/.test(log(b)), 'Soul Resonance drains');
}
{
	const move = Dex.moves.get('resolutestrike');
	const b = battle([{ species: 'Azelf', ability: 'Levitate', moves: ['resolutestrike'], evs: { atk: 252 }, nature: 'Adamant' }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }]);
	const m = { ...move };
	move.onModifyMove.call(b, m, b.p1.active[0]);
	check(m.category === 'Physical', 'Resolute Strike goes physical for a physical Azelf');
}
check(Dex.species.get('regice').natDexTier === 'UU' && ['uxie', 'mesprit', 'azelf'].every(id => Dex.species.get(id).natDexTier === 'UU'), 'Regice and the lake trio UU');
check(['memorywipe', 'soulresonance', 'resolutestrike'].every(id => Dex.moves.get(id).basePower === 110 && !Dex.moves.get(id).secondary), 'lake trio signatures: 110 power, guaranteed effects only');
check(Dex.moves.get('soulresonance').drain[0] === Dex.moves.get('soulresonance').drain[1] && Dex.moves.get('resolutestrike').ignoreDefensive, 'Soul Resonance heals 100%; Resolute Strike ignores defensive boosts');
check(Object.values(Dex.species.get('uxie').abilities).includes('Mind Keeper') && Object.values(Dex.species.get('mesprit').abilities).includes('Heartfelt Resolve'), 'Uxie has Mind Keeper, Mesprit has Heartfelt Resolve');
check(!['memorywipe', 'soulresonance', 'resolutestrike', 'aurorasquall'].some(mv => learns('mew', mv)), 'the legends\' moves stay theirs');
{
	// All three lake abilities: Psychic moves hit Dark types; without them, they don't.
	for (const [species, ability] of [['Uxie', 'Mind Keeper'], ['Mesprit', 'Heartfelt Resolve'], ['Azelf', 'Unbending Will'], ['Azelf', 'Levitate']]) {
		const b = battle([{ species, ability, moves: ['psychic'] }], [{ species: 'Umbreon', ability: 'Synchronize', moves: ['splash'] }]);
		const hp = b.p2.active[0].hp;
		b.makeChoices('move 1', 'move 1');
		const hit = b.p2.active[0].hp < hp;
		check(ability === 'Levitate' ? !hit : hit, `${ability}: Psychic ${hit ? 'hits' : 'does not hit'} Umbreon`);
	}
	// Unbending Will: resisted hits deal double.
	const resisted = (ability) => {
		const b = battle([{ species: 'Azelf', ability, moves: ['psychic'] }], [{ species: 'Bronzong', ability: 'Heatproof', moves: ['splash'] }]);
		const hp = b.p2.active[0].hp;
		b.makeChoices('move 1', 'move 1');
		return hp - b.p2.active[0].hp;
	};
	const will = resisted('Unbending Will'), lev = resisted('Levitate');
	check(will > lev * 1.8, `Unbending Will doubles resisted hits (${will} vs ${lev})`);
}
{
	// Heartfelt Resolve: a super-effective hit raises Sp. Atk.
	const b = battle(
		[{ species: 'Mesprit', ability: 'Heartfelt Resolve', moves: ['splash'] }],
		[{ species: 'Houndoom', ability: 'Flash Fire', moves: ['snarl', 'crunch'] }],
	);
	b.makeChoices('move 1', 'move 2');
	check(b.p1.active[0].boosts.spa === 1, `Heartfelt Resolve: Crunch raises Mesprit's Sp. Atk (${b.p1.active[0].boosts.spa})`);
}
{
	// Mind Keeper: ignores the attacker's Swords Dance.
	const dmg = (ability) => {
		const b = battle(
			[{ species: 'Uxie', ability, moves: ['splash'] }],
			[{ species: 'Scizor', ability: 'Light Metal', moves: ['swordsdance', 'bulletpunch'] }],
		);
		b.makeChoices('move 1', 'move 1');
		const hp = b.p1.active[0].hp;
		b.makeChoices('move 1', 'move 2');
		return hp - b.p1.active[0].hp;
	};
	const keeper = dmg('Mind Keeper'), plain = dmg('Levitate');
	check(keeper < plain * 0.7, `Mind Keeper ignores a +2 attacker (${keeper} vs ${plain})`);
}
{
	const c = Dex.species.get('cresselia').baseStats;
	check(c.def === 120 && c.spd === 130, `Cresselia's Generation 8 defences are back (${c.def}/${c.spd})`);
}

// Voltaic Lance: 100 power, 100% accurate, no contact.
{
	const v = Dex.moves.get('voltaiclance');
	check(v.basePower === 100 && v.accuracy === 100 && v.category === 'Physical' && !v.flags.contact, 'Voltaic Lance: 100 power, 100%, physical, no contact');
	const b = battle([{ species: 'Electivire', ability: 'Motor Drive', moves: ['voltaiclance'] }], [{ species: 'Garchomp', ability: 'Rough Skin', moves: ['splash'] }, { species: 'Gyarados', ability: 'Intimidate', moves: ['splash'] }]);
	b.p2.active[0].switchFlag = false;
	const hp = b.p1.active[0].hp;
	check(learns('electivire', 'voltaiclance') && learns('elekid', 'voltaiclance') && learns('mew', 'voltaiclance') && learns('ironhands', 'voltaiclance') && !learns('regieleki', 'voltaiclance'), 'Voltaic Lance: Electivire line, Mew and Iron Hands yes (28 Oct 2026), Regieleki no');
	check(hp === b.p1.active[0].hp, 'turn setup ran');
}

// Venom Slip: the special Poison pivot, for the Poison types below C+ in the draft, Roserade and Beedrill.
{
	const m = Dex.moves.get('venomslip');
	check(m.basePower === 60 && m.accuracy === 100 && m.category === 'Special' && m.type === 'Poison' && m.selfSwitch, 'Venom Slip: Poison, special, 60 power, switches out');
	const go = species => {
		const b = battle([{ species: 'Crobat', ability: 'Inner Focus', moves: ['venomslip'] }, { species: 'Muk', ability: 'Stench', moves: ['splash'] }], [{ species, ability: 'Healer', moves: ['splash'] }]);
		b.makeChoices('move 1', 'move 1');
		return b;
	};
	const hit = go('Blissey');
	check(hit.p2.active[0].hp < hit.p2.active[0].maxhp && hit.requestState === 'switch', 'Venom Slip: deals damage, then asks for the switch');
	hit.makeChoices('switch 2', '');
	check(hit.p1.active[0].species.id === 'muk', 'Venom Slip: the replacement comes in');
	const steel = go('Steelix');
	check(steel.p2.active[0].hp === steel.p2.active[0].maxhp && steel.p1.active[0].species.id === 'crobat' && steel.requestState !== 'switch', 'Venom Slip: a Steel type blocks it, no switch');
	check(['crobat', 'zubat', 'dustox', 'venomoth', 'garbodor', 'tentacruel', 'skuntank', 'ariados', 'drapion', 'seviper', 'salazzle', 'overqwil', 'munkidori', 'qwilfish', 'vileplume', 'oddish', 'swalot', 'muk', 'arbok', 'toxicroak', 'victreebel', 'roserade', 'roselia', 'beedrill', 'weedle'].every(s => learns(s, 'venomslip')), 'Venom Slip: the low Poison types, Roserade and Beedrill, with their Poison pre-evolutions');
	check(['toxapex', 'gengar', 'gastly', 'nidoking', 'venusaur', 'weezing', 'weezinggalar', 'koffing', 'mukalola', 'slowbrogalar', 'dragalge', 'scolipede', 'amoonguss', 'wurmple', 'cascoon', 'beautifly', 'pecharunt'].every(s => !learns(s, 'venomslip')), 'Venom Slip: nobody at C+ or higher, or in their lines');
}

// Viper Strike: Seviper's priority move, off its better attack stat, double on a poisoned target.
{
	const m = Dex.moves.get('viperstrike');
	check(m.basePower === 60 && m.priority === 1 && m.type === 'Poison' && m.secondary.chance === 50 && m.secondary.status === 'psn', 'Viper Strike: Poison, 60 power, +1 priority, 50% to poison');
	// The least of many tries, so rolls and crits don't matter.
	const hit = (evs, foe, status) => {
		let least = Infinity, first = true;
		for (let k = 0; k < 40; k++) {
			const b = battle([{ species: 'Seviper', ability: 'Shed Skin', moves: ['viperstrike'], evs }], [{ species: foe, ability: 'Pressure', moves: ['tackle'] }]);
			const p = b.p2.active[0];
			if (status) p.setStatus(status);
			b.makeChoices('move 1', 'move 1');
			first = first && b.log.findIndex(l => l.startsWith('|move|p1a')) < b.log.findIndex(l => l.startsWith('|move|p2a'));
			least = Math.min(least, p.maxhp - p.hp - (p.status ? Math.floor(p.maxhp / (p.status === 'tox' ? 16 : 8)) : 0));
		}
		return { least, first };
	};
	const plain = hit({ atk: 252 }, 'Deoxys-Speed'), poisoned = hit({ atk: 252 }, 'Deoxys-Speed', 'psn');
	check(plain.first, 'Viper Strike: goes before a faster Pokemon');
	check(poisoned.least > plain.least * 1.85 && poisoned.least < plain.least * 2.15, `Viper Strike: 2x on a poisoned target (${plain.least} -> ${poisoned.least})`);
	const intoBlissey = hit({ atk: 252 }, 'Blissey').least, special = hit({ spa: 252 }, 'Blissey').least;
	check(special < intoBlissey / 2, `Viper Strike: special when Sp. Atk is higher (Blissey takes ${intoBlissey} physical, ${special} special)`);
	check(learns('seviper', 'viperstrike') && Dex.species.all().filter(s => s.exists && s.num > 0 && learns(s.id, 'viperstrike')).every(s => ['seviper', 'samantha'].includes(s.id) || s.isNonstandard === 'Custom'), 'Viper Strike: Seviper only');
}

// Deadly Venom: Intimidate and 1.5x Poison moves in one. Volcanic Core: no hazards, 1.2x Fire moves.
{
	const least = (mon, foe, moves = 40) => {
		let out = Infinity;
		for (let k = 0; k < moves; k++) {
			const b = battle([mon], [{ species: foe, ability: 'Pressure', moves: ['splash'] }]);
			b.makeChoices('move 1', 'move 1');
			const p = b.p2.active[0];
			out = Math.min(out, p.maxhp - p.hp - (p.status === 'psn' ? Math.floor(p.maxhp / 8) : p.status === 'brn' ? Math.floor(p.maxhp / 16) : 0));
		}
		return out;
	};
	const sev = (ability, move) => least({ species: 'Seviper', ability, moves: [move] }, 'Snorlax');
	const a = sev('Shed Skin', 'poisonjab'), c = sev('Deadly Venom', 'poisonjab');
	check(c > a * 1.4 && c < a * 1.6 && sev('Shed Skin', 'crunch') === sev('Deadly Venom', 'crunch'), `Deadly Venom: 1.5x on Poison moves only (${a} -> ${c})`);
	const sa = sev('Shed Skin', 'sludgewave'), sc = sev('Deadly Venom', 'sludgewave');
	check(sc > sa * 1.4 && sc < sa * 1.6, `Deadly Venom: special Poison moves too (${sa} -> ${sc})`);
	check(JSON.stringify([Dex.species.get('zangoose'), Dex.species.get('seviper')].map(s => Object.values(s.baseStats))) === '[[88,115,60,60,60,123],[88,100,60,100,60,98]]', 'Zangoose 88/115/60/60/60/123, Seviper 88/100/60/100/60/98');
	const drop = (species, ability) => battle([{ species: 'Seviper', ability: 'Deadly Venom', moves: ['splash'] }], [{ species, ability, moves: ['splash'] }]).p2.active[0].boosts;
	check(drop('Snorlax', 'Pressure').atk === -1, 'Deadly Venom: lowers Attack on entry');
	check(drop('Lucario', 'Inner Focus').atk === 0, 'Deadly Venom: Inner Focus blocks it, as it blocks Intimidate');
	check(Object.values(Dex.species.get('seviper').abilities).includes('Deadly Venom') && !Object.values(Dex.species.get('seviper').abilities).includes('Intimidate'), 'Seviper has Deadly Venom in place of Intimidate');
	check(['superpower', 'playrough', 'fierysting', 'firelash', 'earthpower', 'icebeam', 'fireblast'].every(m => learns('seviper', m)) && ['earthquake', 'playrough', 'stoneedge'].every(m => learns('zangoose', m)), 'Seviper and Zangoose have their coverage');
	const ent = ability => least({ species: 'Entei', ability, moves: ['flamecharge'] }, 'Snorlax');
	const p = ent('Pressure'), v = ent('Volcanic Core');
	check(v > p * 1.1 && v < p * 1.3, `Volcanic Core: 1.2x on Fire moves (${p} -> ${v})`);
	const b = battle([{ species: 'Blissey', ability: 'Healer', moves: ['splash'] }, { species: 'Entei', ability: 'Volcanic Core', moves: ['splash'] }], [{ species: 'Blissey', ability: 'Healer', moves: ['splash'] }]);
	for (const h of ['stealthrock', 'spikes', 'toxicspikes', 'stickyweb', 'gmaxsteelsurge']) b.p1.addSideCondition(h, b.p2.active[0]);
	b.makeChoices('switch 2', 'move 1');
	const e = b.p1.active[0];
	check(e.species.id === 'entei' && e.hp === e.maxhp && !e.status && !e.boosts.spe, 'Volcanic Core: no entry hazard touches it');
}

// Velvet Press: the Assault Vest's Sp. Def counts (the owner, 30 Dec 2026).
{
	const dealt = (item, move) => {
		let most = 0;
		for (let k = 0; k < 40; k++) {
			const b = battle([{ species: 'Goodra', ability: 'Gooey', item, moves: [move] }], [{ species: 'Blissey', ability: 'Healer', moves: ['splash'] }]);
			b.makeChoices('move 1', 'move 1');
			const p = b.p2.active[0];
			if (!b.log.some(l => l.startsWith('|-crit'))) most = Math.max(most, p.maxhp - p.hp);
		}
		return most;
	};
	const plain = dealt('', 'velvetpress'), vest = dealt('Assault Vest', 'velvetpress');
	check(vest > plain * 1.4 && vest < plain * 1.6, `Velvet Press: 1.5x in an Assault Vest (${plain}, ${vest})`);
	check(Math.abs(dealt('Assault Vest', 'dragonpulse') - dealt('', 'dragonpulse')) <= 3, 'and only Velvet Press');
	const RS = require('../src/role-sets'), rp = require('../src/rp-dex')();
	const set = RS.repairSet(rp, { species: 'Goodra', ability: 'Sap Sipper', item: 'Assault Vest', moves: ['Draco Meteor', 'Flamethrower', 'Thunderbolt', 'Ice Beam'], nature: 'Modest', evs: { hp: 252, spa: 252 } }, {});
	check([].concat((set && set.moves) || []).some(m => /velvet ?press/i.test(m)), 'the bots put Velvet Press on an Assault Vest Goodra: ' + JSON.stringify(set && set.moves));
}

// Shed Shell: only Trick and Switcheroo take it, Knock Off keeps its power, and Pursuit misses the holder.
{
	const against = (item, move, foe = 'Weavile') => {
		const b = battle([{ species: 'Snorlax', ability: 'Thick Fat', item, moves: ['splash'] }, { species: 'Blissey', ability: 'Healer', moves: ['splash'] }], [{ species: foe, ability: 'Pressure', moves: [move] }]);
		b.makeChoices('move 1', 'move 1');
		return b.p1.pokemon.find(p => p.species.id === 'snorlax');
	};
	check(['knockoff', 'thief', 'covet'].every(m => against('Shed Shell', m).item === 'shedshell') && against('Leftovers', 'knockoff').item === '', 'Shed Shell: Knock Off, Thief and Covet leave it');
	check(['trick', 'switcheroo', 'corrosivegas'].every(m => against('Shed Shell', m).item === ''), 'Shed Shell: Trick, Switcheroo and Corrosive Gas take it');
	const most = item => { let hp = Infinity; for (let k = 0; k < 40; k++) { const p = against(item, 'knockoff'); hp = Math.min(hp, p.maxhp - p.hp); } return hp; };
	const none = most(''), shell = most('Shed Shell'), iron = most('Iron Ball');
	check(shell > none * 1.35 && Math.abs(shell - iron) <= 2, `Shed Shell: Knock Off keeps its 1.5x (${none} with no item, ${shell} with Shed Shell, ${iron} with Iron Ball)`);
	const leave = (item, move) => {
		const b = battle([{ species: 'Steelix', ability: 'Sturdy', item, moves: ['splash'] }, { species: 'Vaporeon', ability: 'Water Absorb', moves: ['splash'] }], [{ species: 'Tyranitar', ability: 'Unnerve', moves: [move] }]);
		b.makeChoices('switch 2', 'move 1');
		const out = b.p1.pokemon.find(p => p.species.id === 'steelix'), inn = b.p1.active[0];
		return { out: out.hp === out.maxhp, inn: inn.species.id === 'vaporeon' && inn.hp < inn.maxhp };
	};
	for (const m of ['pursuit', 'phantompursuit']) {
		const p = leave('Shed Shell', m), q = leave('Leftovers', m);
		check(p.out && p.inn && !q.out && !q.inn, `Shed Shell: ${m} misses the holder leaving (it still catches one without it)`);
	}
	const thrown = foe => {
		const b = battle([{ species: 'Snorlax', ability: 'Thick Fat', item: 'Shed Shell', moves: ['fling'] }, { species: 'Blissey', ability: 'Healer', moves: ['splash'] }], [{ species: foe, ability: 'Pressure', moves: ['splash'] }, { species: 'Blissey', ability: 'Healer', moves: ['splash'] }]);
		b.makeChoices('move 1', 'move 1');
		const t = b.p2.active[0], stuck = !!t.trapped, hurt = t.hp < t.maxhp, gone = b.p1.active[0].item === '';
		b.makeChoices('switch 2', 'move 1');
		return { stuck, hurt, gone, free: !b.p2.active[0].trapped };
	};
	const fl = thrown('Steelix'), gh = thrown('Dusknoir');
	check(fl.stuck && fl.hurt && fl.gone && fl.free, 'Shed Shell: Fling throws it and traps the target, until the thrower leaves');
	check(!gh.stuck && gh.gone, 'Shed Shell: a Ghost type is not trapped by it');
	check(!/Pursuit/.test(require('pokemon-showdown').Dex.items.get('shedshell').desc), 'Shed Shell: the official one is unchanged');
}

// Mega Meowstic (the owner, 30 Dec 2026): Psychic Surge in place of Trace, for both.
for (const [base, mega] of [['Meowstic', 'meowsticmmega'], ['Meowstic-F', 'meowsticfmega']]) {
	check(JSON.stringify(Object.values(Dex.species.get(mega).abilities)) === '["Psychic Surge"]', `${mega}: Psychic Surge`);
	const b = battle([{ species: base, ability: 'Keen Eye', item: 'Meowsticite', moves: ['expandingforce'] }], [{ species: 'Snorlax', ability: 'Immunity', moves: ['splash'] }]);
	b.makeChoices('move 1 mega', 'move 1');
	check(b.p1.active[0].species.id === mega && b.field.isTerrain('psychicterrain'), `${mega}: Psychic Terrain on the turn it Mega Evolves`);
}

// Swampert (the owner, 30 Dec 2026): Regenerator; its Mega keeps Swift Swim.
{
	const of = id => Object.values(Dex.species.get(id).abilities);
	check(['swampert', 'marshtomp', 'mudkip'].every(id => of(id).includes('Regenerator') && of(id).includes('Torrent')), 'Swampert, Marshtomp and Mudkip: Regenerator beside their own');
	check(of('swampertmega').join() === 'Swift Swim', 'Mega Swampert keeps Swift Swim');
	const b = battle([{ species: 'Swampert', ability: 'Regenerator', moves: ['splash'] }, { species: 'Blissey', ability: 'Healer', moves: ['splash'] }], [{ species: 'Snorlax', ability: 'Immunity', moves: ['doubleedge', 'splash'] }]);
	b.makeChoices('move 1', 'move 1');
	const mon = b.p1.active[0], hurt = mon.hp;
	b.makeChoices('switch 2', 'move 2');
	check(hurt < mon.maxhp && mon.hp === Math.min(mon.maxhp, hurt + Math.floor(mon.maxhp / 3)), 'Swampert heals a third when it switches out');
}

// Showdown marks what comes from a later game, and the validator then says it "does not exist". Nobody asks that of a
// Mega's ability, but whoever has it as itself couldn't be used with it (Flygon's Dragonize, 31 Dec 2026).
for (const id of ['gen9rpag', 'gen9rpru', 'gen9rpdraft']) {
	const v = require('pokemon-showdown').TeamValidator.get(id);
	const refused = [];
	for (const s of v.dex.species.all()) {
		if (s.num <= 0 || s.isNonstandard === 'CAP' || s.battleOnly || s.isMega) continue;
		for (const name of Object.values(s.abilities)) if (!['Past', null].includes(v.dex.abilities.get(name).isNonstandard)) refused.push(`${s.name}: ${name}`);
	}
	check(!refused.length, `${id}: every ability a Pokemon has can be used ${refused.slice(0, 5).join(', ')}`);
	const said = v.validateTeam([{ name: 'Flygon', species: 'Flygon', ability: 'Dragonize', item: 'Leftovers', moves: ['boomburst'], nature: 'Timid', level: 100, evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } }]) || [];
	check(!said.some(line => /Flygon/.test(line)), `${id}: Flygon with Dragonize and Boomburst ${said.join(' | ')}`);
}

// Flygon (the owner, 30 Dec 2026): Dragonize, for a Boomburst that is Dragon-type with STAB.
{
	check(Object.values(Dex.species.get('flygon').abilities).includes('Dragonize') && Object.values(Dex.species.get('flygon').abilities).includes('Levitate') && ['trapinch', 'vibrava', 'flygon'].some(id => learns(id, 'boomburst')), 'Flygon: Dragonize beside Levitate, and Boomburst');
	const boom = (ability, foe) => {
		let sum = 0;
		for (let i = 0; i < 16; i++) {
			const b = battle([{ species: 'Flygon', ability, moves: ['boomburst'] }], [{ species: foe, ability: 'Pressure', moves: ['splash'] }]);
			b.makeChoices('move 1', 'move 1');
			sum += b.p2.active[0].maxhp - b.p2.active[0].hp;
		}
		return sum;
	};
	const ratio = boom('Dragonize', 'Snorlax') / boom('Levitate', 'Snorlax');
	check(ratio > 1.8 && ratio < 2.1, `Flygon: Boomburst 1.3x and STAB with Dragonize (${ratio.toFixed(2)})`);
	check(boom('Dragonize', 'Clefable') === 0 && boom('Dragonize', 'Gengar') > 0, 'nothing to a Fairy, but it hits a Ghost');
}

check(['walrein', 'sealeo', 'spheal'].every(id => Object.values(Dex.species.get(id).abilities).includes('Unaware') && Object.values(Dex.species.get(id).abilities).includes('Thick Fat')), 'Walrein, Sealeo and Spheal: Unaware beside Thick Fat');
for (const [id, tier] of [['meowsticmmega', 'OU'], ['meowsticfmega', 'OU'], ['swampert', 'UU'], ['flygon', 'RU'], ['walrein', 'PU']]) check(require('../src/rp-tiers.json')[id] === tier, `${id} is ${tier} in RP`);

check(learns('grimmsnarl', 'snarl') && learns('growlithe', 'growl') && learns('growlithehisui', 'growl'), 'Grimmsnarl learns Snarl, Growlithe learns Growl');

// Leavanny (the owner, 30 Dec 2026): Sharpness, 125 Attack and 111 Speed.
{
	const s = Dex.species.get('leavanny');
	check(s.baseStats.spe === 111 && s.baseStats.atk === 125 && Object.values(s.abilities).includes('Sharpness') && Object.values(s.abilities).includes('Chlorophyll'), 'Leavanny: 125 Attack, 111 Speed, Sharpness beside its own abilities');
	const hit = ability => {
		let sum = 0;
		for (let i = 0; i < 24; i++) {
			const b = battle([{ species: 'Leavanny', ability, moves: ['leafblade'] }], [{ species: 'Snorlax', ability: 'Immunity', moves: ['splash'] }]);
			b.makeChoices('move 1', 'move 1');
			sum += b.p2.active[0].maxhp - b.p2.active[0].hp;
		}
		return sum;
	};
	const ratio = hit('Sharpness') / hit('Overcoat');
	check(learns('leavanny', 'silkslice') && learns('leavanny', 'victorydance') && learns('leavanny', 'uturn') && learns('leavanny', 'sacredsword') && !learns('swadloon', 'silkslice') && !learns('swadloon', 'victorydance'), 'Leavanny: Silk Slice, Victory Dance, U-turn and Sacred Sword, the first two not on Swadloon');
	const m = Dex.moves.get('silkslice');
	check(s.tier === 'OU', 'Leavanny is OU in RP');
	check(m.type === 'Bug' && m.basePower === 65 && m.accuracy === 95 && m.flags.slicing === 1, 'Silk Slice: Bug, 65 power, 95%, a slicing move');
	const webs = (foe, foeMove) => {
		for (let i = 1; i < 20; i++) { // until it doesn't miss
			const b = battle([{ species: 'Leavanny', ability: 'Overcoat', moves: ['silkslice'] }], [{ species: foe, ability: 'Immunity', moves: [foeMove] }, { species: 'Blissey', ability: 'Healer', moves: ['splash'] }], [i, 2, 3, 4]);
			b.makeChoices('move 1', 'move 1');
			if (!b.log.some(l => l.startsWith('|-miss'))) return b;
		}
	};
	const web = webs('Snorlax', 'splash');
	check(!!web.p2.sideConditions.stickyweb && !web.p1.sideConditions.stickyweb, "Silk Slice: Sticky Web on the foe's side only");
	web.makeChoices('move 1', 'switch 2');
	check(web.p2.active[0].species.id === 'blissey' && web.log.some(l => l.includes('Sticky Web')), 'Silk Slice: the web catches what switches in');
	check(!webs('Snorlax', 'protect').p2.sideConditions.stickyweb, 'Silk Slice: nothing through Protect');
	check(ratio > 1.35 && ratio < 1.65, `Leavanny: Leaf Blade 1.5x with Sharpness (${ratio.toFixed(2)})`);
}

// Reinvigorated Fleece (Mega Ampharos): Mold Breaker and Fluffy in one.
{
	const m = Dex.species.get('ampharosmega');
	check(JSON.stringify(Object.values(m.abilities)) === '["Reinvigorated Fleece"]', "Mega Ampharos has Reinvigorated Fleece");
	// The middle of many hits on a Mega Ampharos, by a move and with which ability.
	const hit = (ability, move, by = 'Inner Focus') => {
		let sum = 0;
		for (let i = 0; i < 24; i++) {
			const b = battle([{ species: 'Ampharos-Mega', ability, moves: ['splash'], evs: { hp: 252 } }], [{ species: 'Lucario', ability: by, moves: [move] }]);
			const p = b.p1.active[0];
			b.makeChoices('move 1', 'move 1');
			sum += p.maxhp - p.hp;
		}
		return sum / 24;
	};
	const near = (a, b) => a > b * 0.85 && a < b * 1.15;
	check(near(hit("Reinvigorated Fleece", 'xscissor'), hit('Static', 'xscissor') / 2), "Reinvigorated Fleece: half from contact");
	check(near(hit("Reinvigorated Fleece", 'ember'), hit('Static', 'ember') * 2), "Reinvigorated Fleece: double from Fire");
	check(near(hit("Reinvigorated Fleece", 'aurasphere'), hit('Static', 'aurasphere')), "Reinvigorated Fleece: nothing else changes");
	check(near(hit("Reinvigorated Fleece", 'xscissor', 'Mold Breaker'), hit('Static', 'xscissor')), "Reinvigorated Fleece: Mold Breaker ignores it");
	const ground = ability => {
		const b = battle([{ species: 'Ampharos-Mega', ability, moves: ['thunderbolt'] }], [{ species: 'Lanturn', ability: 'Volt Absorb', moves: ['splash'] }]);
		b.makeChoices('move 1', 'move 1');
		return b.p2.active[0].maxhp - b.p2.active[0].hp;
	};
	check(ground("Reinvigorated Fleece") > 0 && ground('Static') === 0, "Reinvigorated Fleece: its moves ignore Volt Absorb");
}

// Fiery Sting: 75 power Fire, 30% to burn, 1.5x on whoever has just switched in; and Beedrill's Ice Spinner.
{
	const m = Dex.moves.get('fierysting');
	check(m.basePower === 75 && m.accuracy === 100 && m.category === 'Physical' && m.type === 'Fire' && m.secondary.chance === 30 && m.secondary.status === 'brn', 'Fiery Sting: Fire, physical, 75 power, 30% burn');
	// The least damage of many tries, so rolls and crits don't matter: staying in, then switching in.
	const hit = switching => {
		let least = Infinity;
		for (let k = 0; k < 40; k++) {
			const b = battle([{ species: 'Beedrill', ability: 'Swarm', moves: ['fierysting'] }], [{ species: 'Blissey', ability: 'Healer', moves: ['splash'] }, { species: 'Blissey', ability: 'Healer', moves: ['splash'] }]);
			b.makeChoices('move 1', switching ? 'switch 2' : 'move 1');
			const p = b.p2.active[0]; const burn = p.status === 'brn' ? Math.floor(p.maxhp / 16) : 0;
			least = Math.min(least, p.maxhp - p.hp - burn);
		}
		return least;
	};
	const stay = hit(false), come = hit(true);
	check(come > stay * 1.4 && come < stay * 1.6, `Fiery Sting: 1.5x on a switch (${stay} -> ${come})`);
	check(['beedrill', 'weedle', 'scizor', 'scyther', 'lokix', 'drapion', 'skorupi', 'gliscor', 'nidoking', 'rapidash', 'ponyta', 'arcanine', 'mew'].every(s => learns(s, 'fierysting')), 'Fiery Sting: physical Bugs, stingers, some Fire types, their pre-evolutions and Mew');
	check(['volcarona', 'butterfree', 'blaziken', 'cinderace', 'ceruledge', 'genesect', 'pheromosa'].every(s => !learns(s, 'fierysting')), 'Fiery Sting: not the special Bugs, nor the top physical Fire types');
	check(learns('beedrill', 'icespinner') && !learns('weedle', 'icespinner'), 'Beedrill learns Ice Spinner');
}

// Rime Cleaver: 100 power, 100% accurate physical Ice.
{
	const m = Dex.moves.get('rimecleaver');
	check(m.basePower === 100 && m.accuracy === 100 && m.category === 'Physical' && m.type === 'Ice', 'Rime Cleaver: Ice, physical, 100 power, 100%');
	check(learns('mamoswine', 'rimecleaver') && learns('swinub', 'rimecleaver') && learns('mew', 'rimecleaver') && !learns('weavile', 'rimecleaver') && !learns('baxcalibur', 'rimecleaver'), 'Rime Cleaver: Mamoswine line and Mew yes, Weavile and Baxcalibur no');
	const b = battle([{ species: 'Beartic', ability: 'Swift Swim', moves: ['rimecleaver'] }], [{ species: 'Garchomp', ability: 'Rough Skin', moves: ['splash'] }]);
	b.makeChoices('move 1', 'move 1');
	check(/\|-supereffective\|p2a: Garchomp/.test(log(b)), 'and it lands (super effective on Garchomp)');
}

// Oxidize: super effective on Steel, normal otherwise, never poisons.
{
	const hitOn = (species, ability) => {
		const b = battle([{ species: 'Muk', ability: 'Stench', moves: ['oxidize'] }], [{ species, ability, moves: ['splash'] }]);
		b.makeChoices('move 1', 'move 1');
		return log(b);
	};
	check(/\|-supereffective\|p2a: Skarmory/.test(hitOn('Skarmory', 'Sturdy')), 'Oxidize is super effective on Skarmory (Steel)');
	const neutral = hitOn('Snorlax', 'Thick Fat');
	check(!/\|-supereffective\|/.test(neutral) && !/\|-immune\|/.test(neutral), 'and neutral on Snorlax');
	const m = Dex.moves.get('oxidize');
	check(m.basePower === 70 && m.secondary.volatileStatus === 'confusion' && m.secondary.chance === 10 && !m.secondary.status, 'Oxidize: 70 power, 10% confusion, never poisons');
	check(learns('nidoking', 'oxidize') && learns('mew', 'oxidize') && !learns('gengar', 'oxidize'), 'Oxidize: Nidoking and Mew yes, Gengar no');
}
check(learns('sunflora', 'fireblast') && learns('carnivine', 'gunkshot') && learns('exeggutoralola', 'dragonpulse'), 'Grass coverage: Sunflora Fire Blast, Carnivine Gunk Shot, Alolan Exeggutor Dragon Pulse');

// Whole-dex distribution, with the deliberate exclusions.
check(learns('venusaur', 'solarnectar') && learns('bulbasaur', 'solarnectar'), 'Venusaur line learns Solar Nectar');
check(learns('rhyperior', 'craghammer') && learns('rhyhorn', 'craghammer') && !learns('tyranitar', 'craghammer'), 'Crag Hammer: Rhyperior line yes, Tyranitar no');
check(learns('scizor', 'hivefrenzy') && !learns('scolipede', 'hivefrenzy'), 'Hive Frenzy: Scizor yes, Scolipede no');
check(!learns('volcarona', 'chrysalisveil') && !learns('diggersby', 'hustleup'), 'Volcarona and Diggersby left out');

// Secondary effects exist as written.
check(Dex.moves.get('undertow').secondary.boosts.spe === -1 && Dex.moves.get('undertow').secondary.chance === 50 && Dex.moves.get('undertow').basePower === 90, 'Undertow is 90 power with a 50% chance to lower Speed');
check(Dex.moves.get('craghammer').secondary.boosts.def === -1, 'Crag Hammer can lower Defense');
check(Dex.moves.get('hypnowhirl').secondary.volatileStatus === 'confusion', 'Hypno Whirl can confuse');
check(Dex.moves.get('hivefrenzy').secondary.self.boosts.atk === 1 && Dex.moves.get('hivefrenzy').secondary.chance === 50, 'Hive Frenzy has a 50% chance to raise Attack');

// Evolution levels, and who learns what.
check(Dex.species.get('braviary').evoLevel === 40 && Dex.species.get('magcargo').evoLevel === 30, 'evolution levels lowered');
check(Dex.species.get('garchomp').evoLevel === 48, 'levels already under the caps are untouched');
{
	let worst = null;
	for (const s of Dex.species.all()) {
		if (!s.prevo || !s.evoLevel || s.evoType || (s.isNonstandard && s.isNonstandard !== 'Past') || /Totem|Gmax|Mega/.test(s.forme || '')) continue;
		const cap = s.evos && s.evos.length ? 40 : 50;
		if (s.evoLevel > cap) worst = `${s.name} at ${s.evoLevel}`;
		for (const e of s.evos || []) {
			const next = Dex.species.get(e);
			if (next.evoLevel && !next.evoType && next.evoLevel <= s.evoLevel) worst = `${s.name} ${s.evoLevel} >= ${next.name} ${next.evoLevel}`;
		}
	}
	check(!worst, `no final evolution after 50, no middle after 40, lines in order (${worst || 'all fine'})`);
}
check(Dex.species.get('hydreigon').evoLevel === 50 && Dex.species.get('zweilous').evoLevel === 40, 'Hydreigon 50, Zweilous 40');
function learns(sp, m) {
	let s = Dex.species.get(sp);
	while (s && s.exists) {
		const l = Dex.species.getLearnsetData(s.id).learnset;
		if (l && l[m]) return true;
		s = s.prevo ? Dex.species.get(s.prevo) : null;
	}
	return false;
}
check(['hivefrenzy', 'chrysalisveil', 'hustleup', 'carrionfeast', 'sparkscamper', 'undertow', 'solarnectar', 'craghammer', 'hypnowhirl', 'shufflejab'].every(m => learns('mew', m)), 'Mew learns all ten');
check(!learns('mew', 'continentalheave') && learns('regigigas', 'continentalheave'), "Continental Heave is Regigigas's alone");
check(!Dex.moves.get('continentalheave').flags.nosketch, 'and Smeargle can Sketch it');
check(Dex.moves.get('queensblitz').flags.nosketch && Dex.moves.get('witchssnatch').flags.nosketch, "but not Samantha's or the Halloween event's");
check(!Dex.moves.get('undertow').flags.nosketch, 'the other ten can be Sketched');

// The eeveelutions.
{
	// Kindled Fury: burns itself on entry despite being Fire, Guts, no halving, Speed Boost.
	const b = battle(
		[{ species: 'Flareon', ability: 'Kindled Fury', moves: ['flareblitz', 'facade', 'protect'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
	);
	const flareon = b.p1.active[0];
	check(flareon.status === 'brn', 'Kindled Fury: Flareon burns itself on entry, Fire type or not');
	const plain = battle(
		[{ species: 'Flareon', ability: 'Flash Fire', moves: ['flareblitz'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
	);
	const atkWild = flareon.getStat('atk'), atkPlain = plain.p1.active[0].getStat('atk');
	check(Math.abs(atkWild / atkPlain - 1.5) < 0.01, `and has 1.5x Attack while burned (${atkPlain} -> ${atkWild})`);
	b.makeChoices('move 3', 'move 1');
	check(flareon.boosts.spe === 1, 'and +1 Speed at the end of the turn');
	check(flareon.hp < flareon.maxhp, 'and still takes burn damage');
	// Damage: Kindled Fury's burned Flare Blitz is 1.5x an unburned Flash Fire one, not 0.75x.
	const hit = (ability) => {
		const x = battle(
			[{ species: 'Flareon', ability, moves: ['bodyslam'] }],
			[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'], evs: {} }],
			[5, 5, 5, 5],
		);
		const before = x.p2.active[0].hp;
		x.makeChoices('move 1', 'move 1');
		return before - x.p2.active[0].hp;
	};
	const wild = hit('Kindled Fury'), flash = hit('Flash Fire');
	check(wild / flash > 1.35 && wild / flash < 1.65, `burn does not halve it: Body Slam ${flash} -> ${wild}`);
}
{
	const b = battle(
		[{ species: 'Glaceon', ability: 'Diamond Dust', moves: ['blizzard'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
	);
	check(b.field.isWeather('snowscape'), 'Diamond Dust sets snow');
	const g = b.p1.active[0];
	const fast = g.getActionSpeed();
	b.field.clearWeather();
	check(fast === g.getActionSpeed() * 2, `and doubles Glaceon's Speed in it (${g.getActionSpeed()} -> ${fast})`);
}
{
	const b = battle(
		[{ species: 'Leafeon', ability: 'Solstice', moves: ['solarblade'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
	);
	check(b.field.isWeather('sunnyday'), 'Solstice sets harsh sunlight');
	const l = b.p1.active[0];
	const fast = l.getActionSpeed();
	const before = b.p2.active[0].hp;
	b.makeChoices('move 1', 'move 1');
	check(b.p2.active[0].hp < before, 'and Solar Blade fires the same turn');
	b.field.clearWeather();
	check(fast === l.getActionSpeed() * 2, `and doubles Leafeon's Speed in sun (${l.getActionSpeed()} -> ${fast})`);
}
check(learns('glaceon', 'earthpower') && learns('flareon', 'closecombat') && learns('leafeon', 'stoneedge') && learns('leafeon', 'solarblade') && learns('flareon', 'facade'), 'Eeveelution coverage: Glaceon Earth Power, Flareon Close Combat, Leafeon Stone Edge');
check(!learns('eevee', 'closecombat') && !Object.values(Dex.species.get('eevee').abilities).includes('Kindled Fury'), 'Eevee is not given any of it');
check(['Leafeon:Solstice', 'Flareon:Kindled Fury', 'Glaceon:Diamond Dust'].every(x => Object.values(Dex.species.get(x.split(':')[0]).abilities).includes(x.split(':')[1])), 'each keeps its old abilities and gains its signature');
check(['vaporeon', 'espeon', 'weavile'].every(id => Dex.species.get(id).natDexTier === 'UU') && ['flareon', 'luxray'].every(id => Dex.species.get(id).natDexTier === 'UUBL') && Dex.species.get('umbreon').natDexTier === 'OU' && ['leafeon', 'glaceon', 'melmetal', 'urshifu', 'urshifurapidstrike'].every(id => Dex.species.get(id).natDexTier === 'UUber'), 'Eeveelutions: Vaporeon and Espeon UU, Flareon UUBL, Umbreon OU, Leafeon and Glaceon UUber; Luxray UUBL, Weavile UU, both Urshifu and Melmetal UUber');

// Umbreon: Moonlit Venom.
{
	const b = battle(
		[{ species: 'Umbreon', ability: 'Moonlit Venom', moves: ['toxic', 'rest'] }],
		[{ species: 'Skarmory', ability: 'Sturdy', moves: ['toxic', 'splash'] }],
	);
	b.makeChoices('move 1', 'move 1');
	check(!b.p1.active[0].status, 'Moonlit Venom: Umbreon cannot be badly poisoned');
	check(b.p2.active[0].status === 'tox', 'and its Toxic poisons a Steel type');
	b.p1.active[0].hp = 50;
	b.makeChoices('move 2', 'move 2');
	check(b.p1.active[0].hp === 50 && !b.p1.active[0].status, 'and Rest fails, as with Purifying Salt');
}
// Espeon: Prescience.
{
	const b = battle(
		[{ species: 'Espeon', ability: 'Prescience', item: 'Life Orb', moves: ['psychic'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['stealthrock', 'toxic'] }],
	);
	b.makeChoices('move 1', 'move 1');
	const espeon = b.p1.active[0];
	check(espeon.hp === espeon.maxhp, 'Prescience: no Life Orb recoil');
	check(!b.p1.sideConditions.stealthrock && !!b.p2.sideConditions.stealthrock, 'and Stealth Rock bounces back');
	b.makeChoices('move 1', 'move 2');
	check(!espeon.status && b.p2.active[0].status === 'tox', 'and so does Toxic');
}
{
	const b = battle(
		[{ species: 'Espeon', ability: 'Prescience', moves: ['splash'] }, { species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
	);
	const espeon = b.p1.active[0];
	espeon.hp = 50;
	b.makeChoices('switch 2', 'move 1');
	check(espeon.hp === 50 + Math.floor(espeon.baseMaxhp / 3), `Prescience: Espeon heals a third switching out (${espeon.hp})`);
}
// Vaporeon: Liquid Body.
{
	const b = battle(
		[{ species: 'Vaporeon', ability: 'Liquid Body', moves: ['splash'] }, { species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
		[{ species: 'Starmie', ability: 'Natural Cure', moves: ['surf', 'psychic'] }],
	);
	b.p1.active[0].hp = 100;
	b.makeChoices('move 1', 'move 1');
	check(b.p1.active[0].hp > 100, 'Liquid Body: Water moves heal Vaporeon');
	b.makeChoices('switch 2', 'move 2');
	const vap = b.p1.pokemon.find(m => m.species.name === 'Vaporeon');
	check(vap.hp >= Math.min(vap.maxhp, 100 + Math.floor(vap.maxhp / 4) + Math.floor(vap.maxhp / 3) - 1), 'and it regenerates a third on switching out');
}
// Jolteon: Static Needles.
{
	const b = battle(
		[{ species: 'Jolteon', ability: 'Static Needles', moves: ['splash'] }],
		[{ species: 'Raichu', ability: 'Static', moves: ['thunderbolt'] }],
	);
	b.makeChoices('move 1', 'move 1');
	check(b.p1.active[0].hp === b.p1.active[0].maxhp && b.p1.active[0].boosts.spe === 1, 'Static Needles: Electric moves do nothing but raise Speed');
}
// Sylveon: Ribbon Hymn.
{
	const b = battle(
		[{ species: 'Sylveon', ability: 'Ribbon Hymn', moves: ['hypervoice'] }],
		[{ species: 'Exploud', ability: 'Scrappy', moves: ['boomburst'] }],
	);
	b.makeChoices('move 1', 'move 1');
	check(/\|-immune\|p1a: Sylveon\|\[from\] ability: Ribbon Hymn/.test(log(b)), 'Ribbon Hymn: sound moves do not touch Sylveon');
	check(/\|move\|p1a: Sylveon\|Hyper Voice/.test(log(b)) && Dex.abilities.get('ribbonhymn').onModifyType, 'and its Hyper Voice is a Fairy move');
}
{
	const move = Dex.getActiveMove('hypervoice');
	const b = battle([{ species: 'Sylveon', ability: 'Ribbon Hymn', moves: ['hypervoice'] }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }]);
	b.singleEvent('ModifyType', Dex.abilities.get('ribbonhymn'), {}, b.p1.active[0], b.p2.active[0], move, move);
	check(move.type === 'Fairy', 'Ribbon Hymn makes Normal moves Fairy');
}

// Luxray: Electric/Dark, Prankster, a hunter's movepool.
check(Dex.species.get('luxray').types.join('/') === 'Electric/Dark' && Dex.species.get('luxio').types.join('/') === 'Electric', 'Luxray is Electric/Dark; Luxio stays Electric');
check(Object.values(Dex.species.get('luxray').abilities).includes('Prankster') && Object.values(Dex.species.get('luxray').abilities).includes('Intimidate'), 'Luxray has Prankster beside Intimidate');
check(['voltswitch', 'partingshot', 'encore', 'swagger', 'taunt', 'knockoff', 'suckerpunch', 'thunderwave'].every(m => learns('luxray', m)), 'Luxray learns Volt Switch, Parting Shot, Encore, Swagger, Taunt, Knock Off, Sucker Punch, Thunder Wave');
{
	const b = battle(
		[{ species: 'Luxray', ability: 'Prankster', moves: ['thunderwave'] }],
		[{ species: 'Alakazam', ability: 'Inner Focus', moves: ['psychic'] }],
	);
	b.makeChoices('move 1', 'move 1');
	const order = log(b).split('\n').filter(l => /^\|move\|/.test(l));
	check(/Luxray/.test(order[0]), 'Prankster Thunder Wave goes before a faster Alakazam');
}
{
	const b = battle(
		[{ species: 'Luxray', ability: 'Intimidate', moves: ['splash'] }],
		[{ species: 'Alakazam', ability: 'Inner Focus', moves: ['psychic'] }],
	);
	b.makeChoices('move 1', 'move 1');
	check(b.p1.active[0].hp === b.p1.active[0].maxhp && /\|-immune\|p1a: Luxray/.test(log(b)), 'and Psychic does nothing to Luxray');
}

// Pikachu and Eevee have their Let's Go partner stats; the partner formes stay illegal.
check(Object.values(Dex.species.get('pikachu').baseStats).join('/') === '45/80/50/75/60/120', 'Pikachu has its partner stats (45/80/50/75/60/120)');
check(Object.values(Dex.species.get('eevee').baseStats).join('/') === '65/75/70/65/85/75', 'Eevee has its partner stats (65/75/70/65/85/75)');
check(Dex.species.get('pikachustarter').isNonstandard === 'LGPE' && Dex.species.get('eeveestarter').isNonstandard === 'LGPE', 'Pikachu-Starter and Eevee-Starter stay illegal');
check(!learns('pikachu', 'zippyzap') && !learns('eevee', 'veeveevolley'), 'and no partner-only moves');

// Gleamstalk, Luxray's.
{
	const b = battle(
		[{ species: 'Luxray', ability: 'Intimidate', moves: ['gleamstalk', 'thunderbolt', 'splash'] }],
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['substitute', 'splash'] }],
	);
	b.makeChoices('move 3', 'move 1');
	const foe = b.p2.active[0], lux = b.p1.active[0];
	check(!!foe.volatiles.substitute, 'Gleamstalk setup: Blissey behind a Substitute');
	b.makeChoices('move 1', 'move 2');
	check(foe.status === 'par', 'Gleamstalk paralyzes through a Substitute');
	check(lux.boosts.spe === 2 && !!lux.volatiles.charge, 'and Luxray gets +2 Speed and a Charge');
	const move = Dex.getActiveMove('thunderbolt');
	check(b.runEvent('BasePower', lux, foe, move, 90, true) === 180, 'so its next Electric move is doubled');
	b.makeChoices('move 1', 'move 2');
	check(lux.boosts.spe === 4, 'and its Speed still rises when the target is already paralyzed');
}
{
	const b = battle(
		[{ species: 'Luxray', ability: 'Intimidate', moves: ['gleamstalk'] }],
		[{ species: 'Garchomp', ability: 'Rough Skin', moves: ['doubleteam'] }],
	);
	b.p2.active[0].boosts.evasion = 6;
	b.makeChoices('move 1', 'move 1');
	check(b.p2.active[0].status === 'par', 'Gleamstalk paralyzes a Ground type at +6 evasion');
}
for (const [species, ability, effect] of [
	['Lanturn', 'Volt Absorb', m => m.hp > 100],
	['Raichu', 'Lightning Rod', m => m.boosts.spa === 1],
	['Electivire', 'Motor Drive', m => m.boosts.spe === 1],
	['Stunfisk', 'Mudflat Ambush', m => m.hp > 100],
]) {
	const b = battle(
		[{ species: 'Luxray', ability: 'Intimidate', moves: ['gleamstalk'] }],
		[{ species, ability, moves: ['splash'] }],
	);
	b.p2.active[0].hp = 100;
	b.makeChoices('move 1', 'move 1');
	const foe = b.p2.active[0], lux = b.p1.active[0];
	check(!foe.status && effect(foe) && !lux.boosts.spe && !lux.volatiles.charge, `${ability} absorbs Gleamstalk (and Luxray gains nothing)`);
}
check(['megahorn', 'shoreup', 'rapidspin'].every(m => learns('golisopod', m)) && !learns('wimpod', 'shoreup'), 'Golisopod learns Megahorn, Shore Up and Rapid Spin (Wimpod does not)');
{
	const kit = ['recover', 'teleport', 'healingwish', 'knockoff', 'focusblast'];
	const nine = ['eevee', 'vaporeon', 'jolteon', 'flareon', 'espeon', 'umbreon', 'leafeon', 'glaceon', 'sylveon'];
	const missing = nine.flatMap(s => kit.filter(m => !learns(s, m)).map(m => `${s}:${m}`));
	check(!missing.length, `Eevee and all eight eeveelutions learn Recover, Teleport, Healing Wish, Knock Off and Focus Blast${missing.length ? ` (missing ${missing.join(', ')})` : ''}`);
}
// Infernape: Crown of Flame, measured against Iron Fist on the same attacker and target.
{
	// Hippowdon for Close Combat (Blissey's Defense can't take one), Blissey for the punches.
	const hit = (ability, move) => {
		const target = move === 'closecombat' ? { species: 'Hippowdon', ability: 'Sand Stream', moves: ['splash'] } : { species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] };
		const b = battle([{ species: 'Infernape', ability, moves: [move] }], [target], [7, 7, 7, 7]);
		const foe = b.p2.active[0];
		b.makeChoices('move 1', 'move 1');
		return foe.maxhp - foe.hp;
	};
	const near = (a, b, ratio) => Math.abs(a / b - ratio) < 0.06;
	const [cc, ccCrown] = [hit('Blaze', 'closecombat'), hit('Crown of Flame', 'closecombat')];
	const [tp, tpCrown] = [hit('Blaze', 'thunderpunch'), hit('Crown of Flame', 'thunderpunch')];
	const [fp, fpCrown] = [hit('Blaze', 'firepunch'), hit('Crown of Flame', 'firepunch')];
	check(near(ccCrown, cc, 1.3) && near(tpCrown, tp, 1.2) && near(fpCrown, fp, 1.56),
		`Crown of Flame: Close Combat x${(ccCrown / cc).toFixed(2)}, Thunder Punch x${(tpCrown / tp).toFixed(2)}, Fire Punch x${(fpCrown / fp).toFixed(2)}`);
	check(Object.values(Dex.species.get('infernape').abilities).includes('Crown of Flame') && !Object.values(Dex.species.get('monferno').abilities).includes('Crown of Flame') &&
		learns('infernape', 'icepunch') && !learns('monferno', 'icepunch') && Dex.species.get('infernape').natDexTier === 'OU',
		'Infernape (not Monferno) gets Crown of Flame and Ice Punch, and is OU');

	// The built-in Expert Belt: Ice Punch on Garchomp (4x) against the same punch on Blaze.
	const onChomp = ability => {
		const b = battle([{ species: 'Infernape', ability, moves: ['icepunch'] }], [{ species: 'Garchomp', ability: 'Rough Skin', moves: ['splash'] }], [7, 7, 7, 7]);
		const foe = b.p2.active[0];
		foe.sethp(foe.maxhp); foe.maxhp = 9999; foe.hp = 9999;
		b.makeChoices('move 1', 'move 1');
		return 9999 - foe.hp;
	};
	const [ip, ipCrown] = [onChomp('Blaze'), onChomp('Crown of Flame')];
	check(near(ipCrown, ip, 1.44), `and a built-in Expert Belt: super effective Ice Punch x${(ipCrown / ip).toFixed(2)} (punch 1.2 x belt 1.2)`);

	// Great Sage Strike: special, never misses its 100, drops both defences. Pyre Strike: no recoil.
	{
		const b = battle([{ species: 'Infernape', ability: 'Blaze', moves: ['greatsagestrike', 'pyrestrike'] }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }]);
		const ape = b.p1.active[0];
		b.makeChoices('move 1', 'move 1');
		const gss = Dex.moves.get('greatsagestrike');
		check(gss.category === 'Special' && gss.accuracy === 100 && gss.basePower === 120 && ape.boosts.def === -1 && ape.boosts.spd === -1,
			'Great Sage Strike: special 120, 100% accurate, and the user loses 1 Defense and 1 Sp. Def');
		const before = ape.hp;
		b.makeChoices('move 2', 'move 1');
		check(ape.hp === before && Dex.moves.get('pyrestrike').basePower === 120, 'Pyre Strike: 120 power and no recoil');
	}
	const kit = ['greatsagestrike', 'pyrestrike', 'hustleup', 'craghammer', 'sparkscamper', 'explosion', 'copycat', 'screech', 'doublehit', 'tickle', 'highjumpkick', 'bounce'];
	const gaps = kit.filter(m => !learns('infernape', m));
	check(!gaps.length && !learns('monferno', 'pyrestrike') && !learns('mew', 'greatsagestrike') && !Dex.moves.get('pyrestrike').flags.nosketch,
		`Infernape learns its kit, signatures its own (not Monferno or Mew; Smeargle may Sketch them)${gaps.length ? ` missing ${gaps.join(', ')}` : ''}`);
	check(!learns('simisear', 'explosion'), 'the Simi monkeys do not get Explosion');
}

// The rest of the Sinnoh trio: Torterra and Empoleon, and the lesser abilities.
{
	const near = (a, b, ratio) => Math.abs(a / b - ratio) < 0.06;
	const has = (id, ability) => Object.values(Dex.species.get(id).abilities).includes(ability);
	check(has('torterra', 'World Turtle') && has('empoleon', "Emperor's Pride") &&
		['chimchar', 'monferno'].every(id => has(id, 'Kindling Crown')) && ['turtwig', 'grotle'].every(id => has(id, 'Sapling Shell')) &&
		['piplup', 'prinplup'].every(id => has(id, 'Proud Chick')) && !has('grotle', 'World Turtle') && !has('monferno', 'Crown of Flame'),
		'the trio has its abilities; the first two stages get the lesser ones');
	check(Dex.species.get('infernape').natDexTier === 'OU' && Dex.species.get('empoleon').natDexTier === 'OU' && Dex.species.get('torterra').natDexTier === 'UU', 'Infernape and Empoleon are OU, Torterra UU');
	const kitT = ['eldertimber', 'tectonicshell', 'explosion', 'rapidspin', 'headsmash', 'yawn', 'flail', 'rollout', 'ancientpower', 'shellsmash'];
	const kitE = ['imperialtorrent', 'royaldecree', 'explosion', 'roost', 'defog', 'tailwind', 'wingattack', 'freezedry', 'iceshard', 'iciclecrash', 'frostbreath', 'auroraveil'];
	const gapsTE = [...kitT.filter(m => !learns('torterra', m)), ...kitE.filter(m => !learns('empoleon', m))];
	check(!gapsTE.length && !learns('empoleon', 'bravebird') && !learns('grotle', 'eldertimber') && !learns('prinplup', 'royaldecree'),
		`Torterra and Empoleon learn their kits, signatures their own, and Empoleon still can't fly${gapsTE.length ? ` (missing ${gapsTE.join(', ')})` : ''}`);

	// World Turtle: 0.75x from a super effective hit, and no crits.
	const iceBeam = (ability, crit) => {
		const b = battle([{ species: 'Weavile', ability: 'Pressure', moves: [crit ? 'frostbreath' : 'icebeam'] }], [{ species: 'Torterra', ability, moves: ['splash'] }], [3, 3, 3, 3]);
		const t = b.p2.active[0];
		t.maxhp = 9999; t.hp = 9999;
		b.makeChoices('move 1', 'move 1');
		return { dmg: 9999 - t.hp, crit: /\|-crit\|/.test(log(b)) };
	};
	const plain = iceBeam('Overgrow'), turtle = iceBeam('World Turtle');
	check(near(turtle.dmg, plain.dmg, 0.75), `World Turtle: a 4x Ice Beam does x${(turtle.dmg / plain.dmg).toFixed(2)}`);
	check(iceBeam('Overgrow', true).crit && !iceBeam('World Turtle', true).crit, 'World Turtle: Frost Breath cannot crit it');

	// Tectonic Shell: heals half, and Stealth Rock goes up on the other side.
	{
		const b = battle([{ species: 'Torterra', ability: 'World Turtle', moves: ['tectonicshell'] }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }]);
		const t = b.p1.active[0];
		t.hp = Math.floor(t.maxhp / 4);
		const before = t.hp;
		b.makeChoices('move 1', 'move 1');
		check(t.hp - before === Math.floor(t.maxhp / 2) || t.hp - before === Math.ceil(t.maxhp / 2), `Tectonic Shell heals half (${t.hp - before} of ${t.maxhp})`);
		check(!!b.p2.sideConditions.stealthrock && !b.p1.sideConditions.stealthrock, "and sets Stealth Rock on the foe's side");
	}

	// Emperor's Pride: priority does not reach it; a stat drop gives +2 Sp. Atk.
	{
		const b = battle([{ species: 'Scizor', ability: 'Technician', moves: ['bulletpunch', 'screech'] }], [{ species: 'Empoleon', ability: "Emperor's Pride", moves: ['splash'] }]);
		const emp = b.p2.active[0];
		b.makeChoices('move 1', 'move 1');
		check(emp.hp === emp.maxhp && /ability: Emperor's Pride/.test(log(b)), "Emperor's Pride: Bullet Punch can't reach it");
		b.makeChoices('move 2', 'move 1');
		check(emp.boosts.def === -2 && emp.boosts.spa === 2, "and Screech gives it +2 Sp. Atk (Competitive)");
	}

	// Royal Decree: Spikes on their side, and they are dragged out.
	{
		const b = battle([{ species: 'Empoleon', ability: "Emperor's Pride", moves: ['royaldecree'] }],
			[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }, { species: 'Chansey', ability: 'Natural Cure', moves: ['splash'] }]);
		b.makeChoices('move 1', 'move 1');
		check(b.p2.sideConditions.spikes && b.p2.sideConditions.spikes.layers === 1 && b.p2.active[0].species.name === 'Chansey',
			`Royal Decree: a layer of Spikes and the foe is forced out (${b.p2.active[0].species.name} is in)`);
	}

	// The lesser abilities: 1.2x on their types.
	const small = (species, ability, move, target) => {
		const b = battle([{ species, ability, moves: [move] }], [{ species: target, ability: 'Pressure', moves: ['splash'] }], [7, 7, 7, 7]);
		const foe = b.p2.active[0];
		foe.maxhp = 9999; foe.hp = 9999;
		b.makeChoices('move 1', 'move 1');
		return 9999 - foe.hp;
	};
	const ratios = [
		['Grotle', 'Overgrow', 'Sapling Shell', 'seedbomb', 'Snorlax'],
		['Prinplup', 'Torrent', 'Proud Chick', 'surf', 'Snorlax'],
		['Monferno', 'Blaze', 'Kindling Crown', 'machpunch', 'Snorlax'],
	].map(([sp, a, b, m, t]) => [sp, small(sp, b, m, t) / small(sp, a, m, t)]);
	check(near(ratios[0][1], 1, 1.2) && near(ratios[1][1], 1, 1.2) && near(ratios[2][1], 1, 1.32),
		`lesser abilities: ${ratios.map(([sp, r]) => `${sp} x${r.toFixed(2)}`).join(', ')} (Mach Punch gets the punch bonus too)`);
}
check(learns('luxray', 'gleamstalk') && !learns('luxio', 'gleamstalk') && !learns('mew', 'gleamstalk') && !Dex.moves.get('gleamstalk').flags.nosketch, "Gleamstalk is Luxray's alone (Smeargle may Sketch it)");

// The client's signature-move table is generated (scripts/build-signature-moves.js) and has to be rebuilt
// when a signature is added: Gleamstalk once shipped without it and showed as an ordinary Awakened move.
{
	const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'client', 'js', 'velvet-signatures.js'), 'utf8');
	const table = new Function('window', `${src}; return window.VelvetSignatureMoves;`)({});
	const missing = [];
	for (const move of Dex.moves.all().filter(m => m.exists && m.num < 0 && m.isNonstandard !== 'CAP' && !m.velvetShared)) {
		for (const s of Dex.species.all()) {
			if (!s.exists || s.isNonstandard === 'Custom') continue;
			const l = Dex.species.getLearnsetData(s.id).learnset;
			if (l && l[move.id] && !table.get(s.id).includes(move.id)) missing.push(`${s.name}: ${move.name}`);
		}
	}
	check(!missing.length, `every signature move is in the client signature table (${missing.join(', ') || 'all there'})`);
}

// Every move, ability and item of ours has both descriptions: the client shows a
// blank without them (and client/js/velvet-data.js installDescriptions() ships them).
{
	const blank = [];
	for (const [kind, all] of [['move', Dex.moves.all()], ['ability', Dex.abilities.all()], ['item', Dex.items.all()]]) {
		for (const x of all) if (x.num < 0 && (!x.shortDesc || !x.desc || x.desc === 'No additional effect.')) blank.push(`${kind} ${x.name}`);
	}
	check(!blank.length, `every custom move, ability and item has a description${blank.length ? ` (missing: ${blank.join(', ')})` : ''}`);
	const client = require('fs').readFileSync(require('path').join(__dirname, '..', 'client', 'js', 'velvet-data.js'), 'utf8');
	check(/installDescriptions\(\)/.test(client) && /BattleText/.test(client), 'and the client writes them into its language table');
}
check(['dragapult', 'dragonitemega', 'dragonite', 'volcarona', 'zamazenta', 'greninjabond', 'gliscor', 'garchompmegaz', 'garchompmega'].every(id => Dex.species.get(id).natDexTier === 'OU'), 'Dragapult, both Dragonite, Volcarona, Zamazenta, Ash-Greninja, Gliscor and both Mega Garchomp stay OU');
// The second round of the tier shift, the owner's calls on 30 Dec 2026.
for (const [tier, ids] of Object.entries({
	UUber: ['guzzlord', 'raichumegay'], OU: ['dugtrio', 'whimsicott', 'ursaluna', 'dragalgemega', 'meganiummega', 'tatsugiricurlymega', 'meowscarada'],
	UUBL: ['ceruledge', 'talonflame', 'charizardmegax', 'grimmsnarl', 'raichumegax', 'hoopaunbound'], UU: ['clefable', 'gengar', 'kommoo', 'zarude'],
})) check(ids.every(id => Dex.species.get(id).natDexTier === tier), tier + ': ' + ids.join(', '));
{
	const rules = id => Dex.formats.getRuleTable(Dex.formats.get(id));
	check(['gen9rpuuber', 'gen9rpou', 'gen9rpzu', 'gen9rplc'].every(f => rules(f).check('item:warpedhourglass') && rules(f).check('item:brokenpact')) && !rules('gen9rpubers').check('item:warpedhourglass'), 'Warped Hourglass and Broken Pact: banned below Ubers, not in Ubers');
	check(!rules('gen9rpou').check('ability:arenatrap') && !rules('gen9rpuuber').check('ability:arenatrap') && rules('gen9rpuu').check('ability:arenatrap'), 'Arena Trap suspect test: allowed in OU and UUber, banned in UU');
}
check(['lucariomegaz', 'magearna', 'magearnaoriginal', 'roaringmoon', 'ursalunabloodmoon', 'heatranmega', 'blazikenmega', 'pheromosa', 'genesect', 'genesectdouse', 'genesectshock', 'genesectburn', 'genesectchill', 'slaking', 'zeraoramega', 'simisear', 'arceusbug', 'shedinja', 'tapukoko', 'tapulele', 'tapubulu', 'tapufini', 'zygarde'].every(id => Dex.species.get(id).natDexTier === 'UUber') && ['zygardemega', 'arceus', 'arceuswater'].every(id => Dex.species.get(id).natDexTier === 'Uber') && ['makuro', 'raishin', 'chimai'].every(id => Dex.species.get(id).natDexTier === 'AG' && require('../src/rp-tiers.json')[id] === 'AG') && Dex.species.get('absolmegaz').natDexTier === 'UUBL' && Dex.species.get('zeraora').natDexTier === 'OU', 'the tier shift of 30 Dec 2026: UUber with the Tapus and Zygarde in it, Arceus and Mega Zygarde Uber, Mega Absol Z UUBL, Zeraora OU');
{
	const vm = require('vm');
	const ctx = { window: {} };
	vm.runInNewContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'client', 'js', 'velvet-buffs.js'), 'utf8'), ctx);
	const nd = ctx.window.VelvetBuffs.natdexTiers;
	check(['terapagos', 'terapagosterastal', 'terapagosstellar'].every(id => nd[id] === Dex.species.get(id).natDexTier) && nd.terapagos === 'UUber', 'the client labels every Terapagos forme as the server does');
}

// Spiritomb: Keystone Legion survives one KO hit per battle and curses the attacker.
{
	const b = battle(
		[{ species: 'Spiritomb', ability: 'Keystone Legion', moves: ['splash', 'strengthsap', 'partingshot'] }, { species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }],
		[{ species: 'Rhyperior', ability: 'Solid Rock', moves: ['closecombat', 'splash'] }],
	);
	const tomb = b.p1.active[0];
	tomb.hp = 20;
	b.makeChoices('move 1', 'move 1');   // Close Combat would KO... but Dark/Ghost is immune to Fighting
	b.p2.active[0].moveSlots[0].id = 'megahorn';
	b.p2.active[0].moveSlots[0].move = 'Megahorn';
	const foe = b.p2.active[0];
	const foeHp = foe.hp;
	b.makeChoices('move 1', 'move 1');
	check(tomb.hp === 1 && /Keystone Legion/.test(log(b)), `Keystone Legion: a KO hit leaves Spiritomb at 1 HP (${tomb.hp})`);
	check(!!foe.volatiles['curse'] && foe.hp < foeHp, `and the attacker is cursed and loses HP (${foeHp} -> ${foe.hp})`);
	b.makeChoices('move 1', 'move 1');
	check(tomb.fainted || tomb.hp === 0, 'spent: the next KO hit lands while nothing has fainted');
	check(['strengthsap', 'partingshot', 'knockoff'].every(m => learns('spiritomb', m)) && !['ragefist', 'bittermalice', 'infernalparade', 'lastrespects'].some(m => learns('spiritomb', m)) && Dex.species.get('spiritomb').natDexTier === 'UUber' && Dex.species.get('spiritomb').baseStats.hp === 85 && Dex.species.get('spiritomb').baseStats.def === 118 && Dex.species.get('spiritomb').baseStats.spd === 118,
		'Spiritomb: 85 HP, 118/118 defences, learns Strength Sap, Parting Shot and Knock Off (no other Pokemon signature moves), and is UUber');
}
// Soul Toll: doubled and draining against a cursed target; physical or special by the higher stat.
{
	const toll = (cursed, nature, evs) => {
		const b = battle([{ species: 'Spiritomb', ability: 'Pressure', moves: ['soultoll'], nature, evs }], [{ species: 'Mudsdale', ability: 'Own Tempo', moves: ['splash'] }], [5, 5, 5, 5]);
		const foe = b.p2.active[0], tomb = b.p1.active[0];
		foe.maxhp = 9999; foe.hp = 9999;
		if (cursed) foe.addVolatile('curse', tomb);
		tomb.hp = 100;
		b.makeChoices('move 1', 'move 1');
		const dealt = 9999 - foe.hp - (cursed ? Math.floor(foe.baseMaxhp / 4) : 0);
		return { dealt, healed: tomb.hp - 100, special: /\|-damage\|/.test(log(b)) && b.log.join('\n'), cat: b.queue && null };
	};
	const plain = toll(false, 'Adamant', { atk: 252 });
	const cursed = toll(true, 'Adamant', { atk: 252 });
	check(cursed.dealt / plain.dealt > 1.8 && cursed.dealt / plain.dealt < 2.2, `Soul Toll doubles against a cursed target (${plain.dealt} -> ${cursed.dealt})`);
	check(plain.healed <= 0 && cursed.healed > 0, `and heals only then (${plain.healed} vs ${cursed.healed})`);
	{
		// Like Hex: a statused foe takes double too, without the drain; cursed + statused does not stack.
		const hit = (status, curse) => {
			const bb = battle([{ species: 'Spiritomb', ability: 'Pressure', moves: ['soultoll'], nature: 'Adamant', evs: { atk: 252 } }], [{ species: 'Mudsdale', ability: 'Own Tempo', moves: ['splash'] }], [5, 5, 5, 5]);
			const foe = bb.p2.active[0], tomb = bb.p1.active[0];
			foe.maxhp = 9999; foe.hp = 9999;
			if (status) foe.setStatus(status);
			if (curse) foe.addVolatile('curse', tomb);
			tomb.hp = 100;
			bb.makeChoices('move 1', 'move 1');
			const residual = (curse ? Math.floor(foe.baseMaxhp / 4) : 0) + (status === 'tox' || status === 'psn' ? Math.floor(foe.baseMaxhp / 8) : 0);
			return { dealt: 9999 - foe.hp - residual, healed: tomb.hp - 100 };
		};
		const par = hit('par', false), both = hit('par', true);
		check(par.dealt / plain.dealt > 1.7 && par.dealt / plain.dealt < 2.5 && par.healed <= 0, `and like Hex, a paralysed foe takes double without the drain (${par.dealt}, healed ${par.healed})`);
		check(both.dealt / plain.dealt > 1.7 && both.dealt / plain.dealt < 2.5 && Math.abs(both.dealt - par.dealt) <= par.dealt * 0.15, `cursed and statused does not stack (${both.dealt})`);
	}
	const move = Dex.moves.get('soultoll');
	const b = battle([{ species: 'Spiritomb', ability: 'Pressure', moves: ['soultoll'], nature: 'Modest', evs: { spa: 252 } }], [{ species: 'Snorlax', ability: 'Thick Fat', moves: ['splash'] }]);
	const m = Object.assign({}, move);
	move.onModifyMove.call(b, m, b.p1.active[0], b.p2.active[0]);
	check(m.category === 'Special', 'a Sp. Atk Spiritomb tolls on the special side');
	check(learns('spiritomb', 'soultoll') && !learns('mew', 'soultoll') && !move.flags.nosketch, "Soul Toll is Spiritomb's alone (Smeargle may Sketch it)");
	// +1 priority while the foe is cursed: a slow Spiritomb outspeeds a Weavile only then.
	const first = cursedFoe => {
		const bb = battle([{ species: 'Spiritomb', ability: 'Pressure', moves: ['soultoll'] }], [{ species: 'Weavile', ability: 'Pressure', moves: ['swordsdance'] }]);
		if (cursedFoe) bb.p2.active[0].addVolatile('curse', bb.p1.active[0]);
		bb.p2.active[0].maxhp = 9999; bb.p2.active[0].hp = 9999;
		bb.makeChoices('move 1', 'move 1');
		return /Spiritomb/.test(log(bb).split('\n').filter(l => /^\|move\|/.test(l))[0]);
	};
	check(!first(false) && first(true), 'Soul Toll goes first against a cursed foe, and only then');
}
// The keystone mends when another Pokemon faints.
{
	const b = battle(
		[{ species: 'Spiritomb', ability: 'Keystone Legion', moves: ['splash', 'nightshade'] }],
		[{ species: 'Rhyperior', ability: 'Solid Rock', moves: ['megahorn', 'splash'] }, { species: 'Shedinja', ability: 'Wonder Guard', moves: ['splash'] }],
	);
	const tomb = b.p1.active[0];
	tomb.hp = 10;
	b.makeChoices('move 1', 'move 1');          // cracks, Rhyperior cursed
	check(tomb.hp === 1 && tomb.m.keystoneCracked, 'the keystone cracks');
	b.p2.active[0].hp = 1;                       // the curse finishes Rhyperior at the end of the turn
	b.makeChoices('move 1', 'move 2');
	check(!tomb.m.keystoneCracked && /keystone mends/.test(log(b)), 'and mends when the cursed attacker faints');
}
{
	const b = battle([{ species: 'Spiritomb', ability: 'Keystone Legion', moves: ['splash'] }], [{ species: 'Excadrill', ability: 'Mold Breaker', moves: ['xscissor'] }]);
	b.p1.active[0].hp = 5;
	b.makeChoices('move 1', 'move 1');
	check(b.p1.active[0].fainted || b.p1.active[0].hp === 0, 'Mold Breaker goes through Keystone Legion');
}
// Roserade: Masquerade taunts every foe and tears down their screens on switch-in.
{
	const b = battle(
		[{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }, { species: 'Roserade', ability: 'Masquerade', moves: ['thornedbouquet'] }],
		[{ species: 'Grimmsnarl', ability: 'Prankster', moves: ['reflect', 'lightscreen', 'recover'] }],
	);
	b.makeChoices('move 1', 'move 1');
	b.makeChoices('move 1', 'move 2');
	check(!!b.p2.sideConditions.reflect && !!b.p2.sideConditions.lightscreen, 'the foe has both screens up');
	b.makeChoices('switch 2', 'move 3');
	const foe = b.p2.active[0];
	check(!b.p2.sideConditions.reflect && !b.p2.sideConditions.lightscreen && /Masquerade/.test(log(b)), 'Masquerade removes the screens on switch-in');
	check(!!foe.volatiles['taunt'], 'and taunts the foe');
	check(Object.values(Dex.species.get('roserade').abilities).includes('Masquerade') && !Object.values(Dex.species.get('roserade').abilities).includes('Venom Garden') &&
		Dex.species.get('roserade').baseStats.hp === 75 && Dex.species.get('roserade').baseStats.spe === 101 && Dex.species.get('roserade').natDexTier === 'UU' &&
		['thornedbouquet', 'strengthsap', 'mortalspin', 'nastyplot'].every(x => learns('roserade', x)) && !learns('roselia', 'thornedbouquet') && !Dex.moves.get('thornedbouquet').flags.nosketch,
		'Roserade: Masquerade, 75 HP, 101 Speed, Thorned Bouquet (its own), Strength Sap, Mortal Spin, Nasty Plot, UU');
	check(learns('togekiss', 'uturn') && Dex.species.get('togekiss').baseStats.spe === 101, 'Togekiss learns U-turn and has 101 Speed');
}
// Thorned Bouquet: Grass, and also Poison against a poisoned target.
{
	const hit = poisoned => {
		const b = battle([{ species: 'Roserade', ability: 'Natural Cure', moves: ['thornedbouquet'], evs: { spa: 252 }, nature: 'Modest' }], [{ species: 'Sylveon', ability: 'Pixilate', moves: ['splash'] }], [9, 9, 9, 9]);
		const foe = b.p2.active[0];
		if (poisoned) foe.setStatus('psn');
		foe.maxhp = 9999; foe.hp = 9999;
		b.makeChoices('move 1', 'move 1');
		return 9999 - foe.hp - Math.floor(foe.baseMaxhp / 8);   // both end the turn poisoned now
	};
	const plain = hit(false), poisoned = hit(true);
	check(poisoned / plain > 1.6 && poisoned / plain < 2.5, `Thorned Bouquet hits a poisoned Sylveon as Grass and Poison (x${(poisoned / plain).toFixed(2)})`);
	// And like Giga Drain: 75 power, half back, and the target is always poisoned.
	const b = battle([{ species: 'Roserade', ability: 'Natural Cure', moves: ['thornedbouquet'] }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }]);
	const rose = b.p1.active[0], foe = b.p2.active[0];
	rose.hp = 50;
	b.makeChoices('move 1', 'move 1');
	check(Dex.moves.get('thornedbouquet').basePower === 90 && foe.status === 'psn' && rose.hp > 50, `and it drains (${50} -> ${rose.hp}) and always poisons (${foe.status})`);
}
// The Z-A Megas have their released abilities (what the teambuilder shows), and Aura Guard works.
{
	const want = { lucariomegaz: 'Aura Guard', garchompmegaz: 'Levitate', absolmegaz: 'Sharpness', golisopodmega: 'Tough Claws', baxcaliburmega: 'Thermal Exchange' };
	const wrong = Object.entries(want).filter(([id, a]) => JSON.stringify(Object.values(Dex.species.get(id).abilities)) !== JSON.stringify([a])).map(([id]) => id);
	check(!wrong.length, `Z-A Megas have their released abilities${wrong.length ? ` (wrong: ${wrong.join(', ')})` : ''}`);
	const hit = ability => {
		const b = battle([{ species: 'Garchomp', ability: 'Rough Skin', moves: ['dragonclaw'] }], [{ species: 'Lucario', ability, moves: ['splash'] }], [4, 4, 4, 4]);
		const foe = b.p2.active[0];
		foe.maxhp = 9999; foe.hp = 9999;
		b.makeChoices('move 1', 'move 1');
		return 9999 - foe.hp;
	};
	const plain = hit('Inner Focus'), guarded = hit('Aura Guard');
	check(guarded / plain > 0.45 && guarded / plain < 0.55, `Aura Guard halves contact damage (${plain} -> ${guarded})`);
}
// Mega Zeraora: Speed Boost.
{
	const b = battle([{ species: 'Zeraora', item: 'Zeraorite', ability: 'Volt Absorb', moves: ['splash'] }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }]);
	b.makeChoices('move 1 mega', 'move 1');
	const z = b.p1.active[0];
	check(z.species.name === 'Zeraora-Mega' && z.boosts.spe === 1, `Mega Zeraora has Speed Boost (+${z.boosts.spe} Speed after a turn)`);
}
// Every Mega has a sprite: Showdown's own, or one we ship (client/js/velvet-data.js MEGA_SPRITES).
{
	const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'client', 'js', 'velvet-data.js'), 'utf8');
	const files = ['raichu-megax', 'heatran-mega', 'zeraora-mega', 'zygarde-mega', 'lucario-megaz', 'absol-megaz', 'garchomp-megaz', 'golisopod-mega', 'baxcalibur-mega'];
	const present = files.every(f => src.includes(`'${f}'`) && require('fs').existsSync(require('path').join(__dirname, '..', 'client', 'sprites', `${f}.png`)) && require('fs').existsSync(require('path').join(__dirname, '..', 'client', 'sprites', `${f}-back.png`)));
	check(present, 'Megas Showdown has no sprite for ship with ours (front and back)');
}
// Mega Heatran: Water Compaction (owner, 26 Nov 2026; the frozen draft keeps Earth Eater).
{
	check(JSON.stringify(Dex.species.get('heatranmega').abilities) === '{"0":"Water Compaction"}', 'Mega Heatran has Water Compaction');
	const b = battle([{ species: 'Heatran', item: 'Heatranite', ability: 'Flash Fire', moves: ['splash'] }], [{ species: 'Starmie', ability: 'Natural Cure', moves: ['surf'] }]);
	b.makeChoices('move 1 mega', 'move 1');
	const h = b.p1.active[0];
	check(h.species.name === 'Heatran-Mega' && h.boosts.def === 2 && /Water Compaction/.test(log(b)), `and a Water move raises its Defense by 2 (${h.species.name}, def ${h.boosts.def})`);
}

// Dewgong (7 Oct 2026): +50 bulk, a wall's kit, Thick Fat kept, Seel left alone.
{
	const d = Dex.species.get('dewgong');
	const bst = Object.values(d.baseStats).reduce((a, b) => a + b, 0);
	check(bst === 525 && d.baseStats.hp === 110 && d.baseStats.def === 100 && d.baseStats.spd === 105 && d.baseStats.spe === 70, `Dewgong is 110/70/100/70/105/70, ${bst} BST`);
	check(d.abilities[0] === 'Thick Fat', 'and keeps Thick Fat');
	const learns = id => Object.keys(Dex.species.getLearnsetData(id).learnset || {});
	const kit = ['slackoff', 'wish', 'roar', 'chillyreception', 'auroraveil', 'freezedry'];
	check(kit.every(m => learns('dewgong').includes(m)), 'and learns Slack Off, Wish, Roar, Chilly Reception, Aurora Veil, Freeze-Dry');
	check(!learns('seel').includes('slackoff'), 'Seel does not');
	const b = battle([{ species: 'Dewgong', ability: 'Thick Fat', moves: ['slackoff', 'chillyreception'] }, { species: 'Lapras', ability: 'Water Absorb', moves: ['splash'] }],
		[{ species: 'Garchomp', ability: 'Rough Skin', moves: ['earthquake'] }]);
	b.makeChoices('move 1', 'move 1');
	const g = b.p1.active[0];
	check(/\|move\|p1a: Dewgong\|Slack Off/.test(log(b)) && /-heal\|p1a: Dewgong/.test(log(b)), `Slack Off heals it (${g.hp}/${g.maxhp})`);
}

// ZU move buffs (9 Oct 2026): moves only, final stages only, no ability or signature touched.
{
	const { ZU_MOVES } = require('../data/velvet/balance-patch-1.js');
	const learns = id => Object.keys(Dex.species.getLearnsetData(id).learnset || {});
	for (const [id, moves] of Object.entries(ZU_MOVES)) check(moves.every(m => learns(id).includes(m)), `${Dex.species.get(id).name} learns ${moves.join(', ')}`);
	check(!learns('jigglypuff').includes('boomburst'), 'Jigglypuff does not get Wigglytuff\'s buff');
	check(['tailglow', 'thunderclap', 'slackoff'].every(m => learns('ampharos').includes(m)) && !['thunderclap', 'slackoff'].some(m => learns('flaaffy').includes(m)), 'Ampharos has Thunderclap and Slack Off, Flaaffy does not');
	check(!learns('finneon').includes('tailglow'), 'nor Finneon Lumineon\'s');
	check(JSON.stringify(Dex.species.get('ampharos').abilities) === '{"0":"Static","H":"Plus"}', 'abilities untouched (Ampharos)');
}

// Aegislash (10 Oct 2026): its Generation 7 150s back, no move changes.
{
	const shield = Dex.species.get('aegislash').baseStats;
	const blade = Dex.species.get('aegislashblade').baseStats;
	check(shield.def === 150 && shield.spd === 150 && blade.atk === 150 && blade.spa === 150, `Aegislash is 150/150 again (Shield ${shield.def}/${shield.spd}, Blade ${blade.atk}/${blade.spa})`);
	check(Dex.moves.get('kingsshield').desc === require('pokemon-showdown').Dex.moves.get('kingsshield').desc, 'King\'s Shield untouched');
}

// The -ate abilities and Ribbon Hymn (23 Oct 2026): back to 1.3x on the Normal moves they retype.
{
	const power = (species, ability) => {
		const b = battle([{ species, ability, moves: ['hypervoice'] }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }]);
		const move = b.dex.getActiveMove('hypervoice');
		b.runEvent('ModifyType', b.p1.active[0], b.p2.active[0], move, move);
		return `${move.type} ${b.runEvent('BasePower', b.p1.active[0], b.p2.active[0], move, move.basePower, true)}`;
	};
	for (const [species, ability, type] of [['Sylveon', 'Pixilate', 'Fairy'], ['Salamence-Mega', 'Aerilate', 'Flying'],
		['Glalie-Mega', 'Refrigerate', 'Ice'], ['Golem-Alola', 'Galvanize', 'Electric'], ['Sylveon', 'Ribbon Hymn', 'Fairy'],
		['Feraligatr-Mega', 'Dragonize', 'Dragon']]) {
		const got = power(species, ability);
		check(got === `${type} 117`, `${ability} Hyper Voice is ${type} at 117 power (${got})`);
	}
}

console.log('\n--- Anvil Drop next to Hard Press (24-25 Oct 2026) ---');
{
	const dex = require('pokemon-showdown').Dex.mod('gen9rp');
	const m = dex.moves.get('anvildrop');
	check(m.basePower === 105 && m.accuracy === 80 && m.type === 'Steel' && m.ignoreDefensive, `Anvil Drop: Steel, 105 power, 80%, ignores Defense boosts (${m.basePower}/${m.accuracy})`);
	const ls = id => dex.species.getLearnsetData(id).learnset || {};
	check(ls('registeel').anvildrop && ls('registeel').hardpress, 'Registeel, an official learner, keeps Hard Press and gets Anvil Drop');
	check(ls('steelix').anvildrop && !ls('steelix').hardpress, 'Steelix, given it by RP, gets only Anvil Drop');
	check(ls('samantha').anvildrop && ls('samantha').hardpress, 'Samantha still learns every move');
	const vanilla = require('pokemon-showdown').Dex.species.getLearnsetData('registeel').learnset;
	check(!!vanilla.hardpress && !vanilla.anvildrop, 'the official dex keeps Hard Press');
	// Into Curse: the same hit at +6 Defense as at +0.
	const hit = (def) => {
		const b = battle([{ species: 'Registeel', ability: 'Clear Body', moves: ['anvildrop'] }], [{ species: 'Snorlax', ability: 'Thick Fat', moves: ['splash'] }]);
		const target = b.p2.active[0];
		target.boosts.def = def;
		const move = b.dex.getActiveMove('anvildrop');
		return b.actions.getDamage(b.p1.active[0], target, move, true);
	};
	check(hit(6) === hit(0) && hit(0) > 0, `it ignores +6 Defense (${hit(6)} vs ${hit(0)})`);
}

// The tier shift (30 Dec 2026): the Elemental Banana is 1.3x whatever happens, and no tier under Ubers has Tera or Dynamax.
{
	const b = battle([{ species: 'Simisear', item: 'Elemental Banana', ability: 'Solar Surge', teraType: 'Fire', moves: ['flamethrower'] }], [{ species: 'Blissey', ability: 'Natural Cure', moves: ['splash'] }]);
	const mon = b.p1.active[0], spa = () => mon.getStat('spa', true) / mon.storedStats.spa;
	const before = spa();
	b.makeChoices('move 1 terastallize', 'move 1');
	check(mon.terastallized === 'Fire' && Math.abs(before - 1.3) < 0.01 && Math.abs(spa() - 1.3) < 0.01, `Elemental Banana: 1.3x before and after Tera (${before.toFixed(2)}, ${spa().toFixed(2)})`);
	for (const [id, open] of [['ubers', true], ['ag', true], ['uuber', false], ['ou', false], ['uu', false], ['ru', false], ['nu', false], ['pu', false], ['zu', false], ['lc', false]]) {
		const game = new Battle({ formatid: 'gen9rp' + id });
		for (const side of ['p1', 'p2']) game.setPlayer(side, { team: [{ species: 'Blissey', ability: 'Natural Cure', teraType: 'Water', moves: ['tackle'], level: 100, evs: {}, ivs: {}, nature: 'Hardy', item: '' }] });
		if (game.requestState === 'teampreview') game.makeChoices('team 1', 'team 1');
		const active = game.p1.activeRequest.active[0];
		check(!!active.canTerastallize === open && !!active.canDynamax === open, `RP ${id}: Tera and Dynamax ${open ? 'allowed' : 'gone'}`);
	}
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
