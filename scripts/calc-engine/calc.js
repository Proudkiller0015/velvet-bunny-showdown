/**
 * From the calculators' words to the engine's and back.
 *
 * Both calculators (Showdown's page and Showdex) are @smogon/calc underneath: a Pokemon, a Move and a Field
 * go in, a Result comes out, which writes its own description and knock-out chances. `calculate` takes the
 * same, has the attack made (engine.js), and gives the damage and the facts for the description.
 */
const WEATHERS = {
	Sun: 'sunnyday', Rain: 'raindance', Sand: 'sandstorm', Hail: 'hail', Snow: 'snowscape',
	'Harsh Sunshine': 'desolateland', 'Heavy Rain': 'primordialsea', 'Strong Winds': 'deltastream',
};
const TERRAINS = { Electric: 'electricterrain', Grassy: 'grassyterrain', Misty: 'mistyterrain', Psychic: 'psychicterrain' };
const named = (table, name) => (name ? table[name] || toID(name) : '');
/** What a side's switches are called here: conditions of the side, of the Pokemon, and abilities of the one beside it. */
const SIDE = { isReflect: 'reflect', isLightScreen: 'lightscreen', isAuroraVeil: 'auroraveil', isTailwind: 'tailwind' };
const BESIDE = { isFriendGuard: 'Friend Guard', isBattery: 'Battery', isPowerSpot: 'Power Spot', isSteelySpirit: 'Steely Spirit', isFlowerGift: 'Flower Gift' };
const ON = { isForesight: 'foresight', isCharge: 'charge', isHelpingHand: 'helpinghand', isPowerTrick: 'powertrick', isProtected: 'protect', isFireBoost: 'flashfire', isSaltCured: 'saltcure' };
const AURAS = { isFairyAura: 'Fairy Aura', isDarkAura: 'Dark Aura', isAuraBreak: 'Aura Break', isBeadsOfRuin: 'Beads of Ruin', isSwordOfRuin: 'Sword of Ruin', isTabletsOfRuin: 'Tablets of Ruin', isVesselOfRuin: 'Vessel of Ruin' };
const chosen = (from, table) => Object.keys(table).filter(key => from && from[key]).map(key => table[key]);
/** Abilities the calculators have a tick box for, and the volatile it stands for if it isn't the ability's own name. */
const WHEN_ON = { flashfire: 'flashfire', unburden: 'unburden', electromorphosis: 'charge' };
/** The calculator's own names for what the dex calls otherwise. */
const FORMES = { 'Aegislash-Both': 'Aegislash-Blade', 'Aegislash-Shield': 'Aegislash' };
const STATS = { atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };

function speciesOf(dex, pokemon) {
	const name = String((pokemon.species && pokemon.species.name) || pokemon.speciesForme || pokemon.name);
	const species = dex.species.get(FORMES[name] || name);
	return species.exists ? species : dex.species.get(FORMES[pokemon.name] || pokemon.name);
}

function pokemonOf(dex, pokemon, side, options) {
	const species = speciesOf(dex, pokemon);
	if (!species.exists) throw new Error(`${pokemon.name} is not a Pokemon here`);
	const ability = toID(pokemon.ability);
	const base = (pokemon.species && pokemon.species.baseStats) || {};
	const types = (pokemon.types || []).filter(Boolean);
	const changed = Object.keys(species.baseStats).some(stat => base[stat] && base[stat] !== species.baseStats[stat]);
	const retyped = types.length && types.join() !== species.types.slice(0, 2).join() && types.join() !== species.types.join();
	const needs = species.requiredItems || (species.requiredItem ? [species.requiredItem] : []);
	const own = (side && side.velvet) || [];
	const volatiles = [...chosen(side, ON), ...own.filter(id => id.startsWith('on:')).map(id => id.slice(3))];
	if (pokemon.abilityOn && WHEN_ON[ability]) volatiles.push(WHEN_ON[ability]);
	const allies = chosen(side, BESIDE);
	if (pokemon.abilityOn && (ability === 'plus' || ability === 'minus')) allies.push('Plus');
	return {
		species: species.name, ability: pokemon.ability, item: pokemon.item, nature: pokemon.nature, level: pokemon.level,
		gender: pokemon.gender, evs: pokemon.evs, ivs: pokemon.ivs, moves: (pokemon.moves || []).map(move => move.originalName || move.name || move).filter(name => dex.moves.get(name).exists).slice(0, 4),
		baseStats: changed ? { ...species.baseStats, ...base } : undefined, types: retyped ? types : undefined,
		asForme: !retyped && ['Arceus', 'Silvally'].includes(species.baseSpecies) && needs.length && !needs.includes(pokemon.item) ? species.types : undefined,
		hp: pokemon.originalCurHP / pokemon.rawStats.hp, exactHp: pokemon.originalCurHP, maxHp: pokemon.rawStats.hp,
		status: pokemon.status, toxic: pokemon.toxicCounter, boosts: pokemon.boosts, tera: pokemon.teraType || undefined, max: pokemon.isDynamaxed,
		fainted: pokemon.alliesFainted || 0, boosted: pokemon.boostedStat === undefined && options.entry === false ? '' : pokemon.boostedStat || (/^(protosynthesis|quarkdrive)$/.test(ability) ? '' : undefined),
		abilityOn: pokemon.abilityOn || !options.toggled || options.toggled(pokemon.ability) ? !!pokemon.abilityOn : undefined, entry: options.entry,
		mixed: pokemon.mixed, volatiles, allies, side: [...chosen(side, SIDE), ...own.filter(id => !id.startsWith('on:'))], leaving: side && side.isSwitching === 'out',
	};
}

const evText = (dex, pokemon, stat, name) => {
	const nature = dex.natures.get(pokemon.nature || 'Serious');
	const up = nature.plus === stat && nature.minus !== stat ? '+' : nature.minus === stat && nature.plus !== stat ? '-' : '';
	return `${(pokemon.evs || {})[stat] || 0}${up} ${name}`;
};

/**
 * `options`: `toggled`, whether an ability's tick box is there to be read; `entry` false, nothing counts for
 * coming in (a battle under way). `field.velvet` is what our own switches of the field say: { place, rooms, crowd }.
 */
exports_.calculate = (mod, attacker, defender, move, field, options = {}) => {
	const dex = dexOf(mod);
	const more = (field && field.velvet) || {};
	const name = move.originalName || move.name;
	const dexMove = dex.moves.get(name);
	if (!dexMove.exists || (dexMove.category === 'Status' && dexMove.id !== 'naturepower')) return null;
	const typed = move.overrides || {};
	const question = {
		attacker: pokemonOf(dex, attacker, field && field.attackerSide, options),
		defender: pokemonOf(dex, defender, field && field.defenderSide, options),
		move: {
			name: dexMove.name, crit: move.isCrit, hits: move.hits, times: move.timesUsed, z: !!move.useZ, max: !!(move.useMax && attacker.isDynamaxed), stellar: move.isStellarFirstUse, streak: move.timesUsedWithMetronome,
			power: typed.basePower !== undefined && typed.basePower !== dexMove.basePower && !(dexMove.basePower === 0 && !typed.basePower) ? typed.basePower : undefined,
			type: typed.type, category: typed.category,
		},
		weather: named(WEATHERS, field && field.weather), terrain: named(TERRAINS, field && field.terrain),
		rooms: [...(field && field.isGravity ? ['gravity'] : []), ...(field && field.isWonderRoom ? ['wonderroom'] : []), ...(field && field.isMagicRoom ? ['magicroom'] : []), ...(more.rooms || [])],
		place: more.place || '', auras: chosen(field, AURAS), doubles: !!field && field.gameType === 'Doubles', crowd: more.crowd,
	};
	const made = exports_.attack(mod, question);
	const { hits, notes } = made;
	const damage = !hits.length ? 0 : made.flat && hits.length === 1 ? hits[0][15] : hits.length === 1 ? hits[0] : hits;

	const desc = {
		attackerName: attacker.name, moveName: made.moveName, defenderName: defender.name, isDefenderDynamaxed: defender.isDynamaxed,
		attackerTera: attacker.teraType, defenderTera: defender.teraType === 'Stellar' ? undefined : defender.teraType,
		HPEVs: evText(dex, defender, 'hp', 'HP'), isWonderRoom: question.rooms.includes('wonderroom'), isCritical: made.crit,
		isBurned: attacker.status === 'brn' && made.category === 'Physical' && toID(attacker.ability) !== 'guts' && dexMove.id !== 'facade',
	};
	if (hits.length && !made.flat && made.offense) {
		desc.attackEVs = evText(dex, made.offense.foe ? defender : attacker, made.offense.stat, STATS[made.offense.stat]);
		desc.defenseEVs = evText(dex, defender, made.defense.stat, STATS[made.defense.stat]);
		if (made.offense.boost) desc.attackBoost = made.offense.boost;
		if (made.defense.boost) desc.defenseBoost = made.defense.boost;
		if (made.power && made.power !== dexMove.basePower) desc.moveBP = made.power;
		if (made.type !== dexMove.type) desc.moveType = made.type;
	}
	const each = (move.timesUsed || 1) > 1 ? 1 : hits.length;
	if (each > 1) desc.hits = each;
	if ((move.timesUsed || 1) > 1) desc.moveTurns = `over ${move.timesUsed} turns`;
	const said = new Set([toID(attacker.ability), toID(attacker.item), toID(defender.ability), toID(defender.item)]);
	const places = [];
	for (const [id, note] of notes) {
		const of = note.of === 'defender' ? defender : note.of === 'attacker' ? attacker : null;
		const who = of === defender ? 'defender' : 'attacker';
		if (of && id === toID(of.ability)) desc[`${who}Ability`] = of.ability;
		else if (of && id === toID(of.item)) desc[`${who}Item`] = of.item;
		else if (id === question.weather) desc.weather = WEATHERS[field.weather] ? field.weather : note.name;
		else if (id === question.terrain) desc.terrain = TERRAINS[field.terrain] ? field.terrain : undefined;
		else if (id === question.place) places.push(note.name);
		else if (id === 'reflect') desc.isReflect = true;
		else if (id === 'lightscreen') desc.isLightScreen = true;
		else if (id === 'auroraveil') desc.isAuroraVeil = true;
		else if (id === 'helpinghand') desc.isHelpingHand = true;
		if (!said.has(id) && note.type === 'Terrain' && !TERRAINS[field.terrain]) places.push(note.name);
	}
	if (places.length) desc.weather = [desc.weather, ...places].filter(Boolean).join(' on the ');
	const by = toID(made.immune);
	if (!hits.length && by) {
		if (by === toID(defender.ability)) desc.defenderAbility = defender.ability;
		else if (by === toID(defender.item)) desc.defenderItem = defender.item;
	}
	return { damage, desc, made, question };
};
