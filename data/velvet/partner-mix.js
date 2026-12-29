'use strict';
/**
 * [Gen 9] Fields Mix and Mega: any Pokemon with any Mega Stone, the fan games' too, or with any item that
 * brings a forme (Drives, Memories, Plates, Masks, Rusted items, the orbs of Kyogre, Groudon, Dialga, Palkia and
 * Giratina), and it takes what the forme changes.
 *
 * Showdown's Mix and Mega is a mod of its own. The Fangames formats share one (their dex is the big part of
 * what they cost the server), so here a battle of this format gets that mod's `actions` as it begins, and what
 * the mod does to the dex and to the battle is done by the format's own handlers. What to ban is the league's.
 */

exports.BANS = ['Calyrex-Shadow', 'Koraidon', 'Kyogre', 'Miraidon', 'Moody', 'Shadow Tag', 'Beedrillite', 'Blazikenite', 'Gengarite', 'Kangaskhanite',
	'Lucarionite Z', 'Malamarite', 'Mawilite', 'Medichamite', 'Pidgeotite', 'Red Orb', 'Baton Pass', 'Shed Tail'];
/** Those that play with their own items only. */
exports.RESTRICTED = ['Arceus', 'Basculegion-M', 'Calyrex-Ice', 'Ceruledge', 'Deoxys-Normal', 'Deoxys-Attack', 'Dialga', 'Eternatus', 'Flutter Mane',
	'Gengar', 'Gholdengo', 'Giratina', 'Gouging Fire', 'Groudon', 'Ho-Oh', 'Iron Bundle', 'Kyurem-Black', 'Kyurem-White', 'Lugia', 'Lunala', 'Manaphy',
	'Mewtwo', 'Necrozma-Dawn-Wings', 'Necrozma-Dusk-Mane', 'Palkia', 'Rayquaza', 'Regigigas', 'Reshiram', 'Slaking', 'Sneasler', 'Solgaleo',
	'Ursaluna-Bloodmoon', 'Urshifu-Single-Strike', 'Walking Wake', 'Zacian', 'Zekrom'];

/** The items this is about. Nobody can take, swap or throw them. */
const mixes = item => !!(item.megaStone || item.onDrive || (item.onPlate && !item.zMove) || item.onMemory || item.isPrimalOrb || (item.name || '').startsWith('Rusted') || (item.forcedForme && !item.zMove));
/** What an orb turns its Pokemon into as it comes in. */
const primal = (item, dex) => dex.species.get(`${item.itemUser[0]}-Primal`).exists ? `${item.itemUser[0]}-Primal` : `${item.itemUser[0]}-Dream`;
/** Those that also give power, to whoever has the forme: 1.2x, for these types (the Masks: for all). */
const POWER = { adamantcrystal: ['Steel', 'Dragon'], lustrousglobe: ['Water', 'Dragon'], griseouscore: ['Ghost', 'Dragon'], vilevial: ['Poison', 'Flying'], cornerstonemask: null, hearthflamemask: null, wellspringmask: null };

/** The forme an item brings. */
exports.formeOf = (item, dex) => (!mixes(item) ? '' : item.megaStone ? Object.values(item.megaStone)[0] : item.isPrimalOrb ? primal(item, dex) :
	{ rustedsword: 'Zacian-Crowned', rustedshield: 'Zamazenta-Crowned' }[item.id] || item.forcedForme);
/** ... for good: before anybody is out (and in the damage calculator). */
const become = exports.become = (battle, pokemon, forme) => {
	const species = pokemon.setSpecies(battle.actions.getMixedSpecies(pokemon.m.originalSpecies, forme, pokemon));
	if (!species) return;
	pokemon.baseSpecies = species;
	pokemon.details = pokemon.getUpdatedDetails();
	pokemon.ability = pokemon.baseAbility = battle.toID(species.abilities['0']);
};

/** The mod's functions, for this battle alone. */
exports.arm = battle => {
	const { actions } = require('../mods/mixandmega/scripts.js').Scripts;
	const own = battle.actions.canMegaEvo;
	Object.assign(battle.actions, actions, {
		/** Its own stone first: one may have a Mega for each forme. */
		canMegaEvo(pokemon) {
			return pokemon.species.isMega || !pokemon.getItem().megaStone ? null : own.call(this, pokemon) || actions.canMegaEvo.call(this, pokemon);
		},
		/** Its own Mega is as anywhere: a fan game's may change both types, which no change to add says. */
		getMixedSpecies(original, forme, pokemon) {
			const species = actions.getMixedSpecies.call(this, original, forme, pokemon);
			const mega = this.dex.species.get(forme);
			if (mega.isMega && mega.battleOnly === original) species.types = [...mega.types];
			return species;
		},
	});
	for (const pokemon of battle.getAllPokemon()) pokemon.m.originalSpecies = pokemon.baseSpecies.name;
};
exports.begin = battle => {
	exports.arm(battle);
	// Knock Off, Trick and Fling ask the item alone.
	const { singleEvent } = battle;
	battle.singleEvent = function (event, effect, ...rest) {
		return event === 'TakeItem' && mixes(effect) ? false : singleEvent.call(this, event, effect, ...rest);
	};
	for (const pokemon of battle.getAllPokemon()) {
		pokemon.canMegaEvo = battle.actions.canMegaEvo(pokemon);
		const item = pokemon.getItem();
		if (item.forcedForme && !item.zMove && item.forcedForme !== pokemon.species.name) become(battle, pokemon, item.forcedForme);
	}
};
/** The Rusted items work as the battle starts, and make Iron Head the move of their forme. */
exports.start = battle => {
	for (const pokemon of battle.getAllPokemon()) {
		const behemoth = { rustedsword: 'behemothblade', rustedshield: 'behemothbash' }[pokemon.item];
		if (!behemoth) continue;
		become(battle, pokemon, exports.formeOf(pokemon.getItem(), battle.dex));
		const slot = pokemon.baseMoves.indexOf('ironhead');
		if (slot < 0) continue;
		const move = battle.dex.moves.get(behemoth);
		const pp = battle.calculatePP(move, pokemon.ppUps[slot]);
		pokemon.baseMoveSlots[slot] = { move: move.name, id: move.id, pp, maxpp: pp, target: move.target, disabled: false, disabledSource: '', used: false };
		pokemon.moveSlots = pokemon.baseMoveSlots.slice();
	}
};

/** The format's handlers. */
exports.HANDLERS = {
	onTakeItem(item, pokemon) {
		if (mixes(pokemon.getItem())) return false; // `item` is what the item's own handler said, if it has one
	},
	onValidateTeam(team) {
		const seen = new Set();
		for (const set of team) {
			const item = this.dex.items.get(set.item);
			if (!item.exists || !mixes(item)) continue;
			const species = this.dex.species.get(set.species);
			if (this.ruleTable.isRestrictedSpecies(species)) {
				const own = (item.itemUser || []).some(name => [species.name, species.baseSpecies].includes(name)) || item.name.startsWith('Rusted') && ['Zacian', 'Zamazenta'].includes(species.baseSpecies) ||
					(!!item.forcedForme && species.baseSpecies === this.dex.species.get(item.forcedForme).baseSpecies);
				if (!own) return [`${species.name} is not allowed to hold ${item.name}: it can only have what is its own.`];
			}
			if (seen.has(item.id)) return [`Only one of each Mega Stone and of each item that brings a forme is allowed.`, `(You have more than one ${item.name})`];
			seen.add(item.id);
		}
	},
	onBasePower(power, user, target, move) {
		const { id, forcedForme } = user.getItem();
		if (!(id in POWER) || user.ignoringItem() || this.dex.species.get(forcedForme).baseSpecies === user.baseSpecies.baseSpecies) return;
		if (!POWER[id] || POWER[id].includes(move.type)) return this.chainModify([4915, 4096]);
	},
	/** The orbs work as their Pokemon comes in. The client is told what one has mixed with, and its types. */
	onSwitchInPriority: -1,
	onSwitchIn(pokemon) {
		const item = pokemon.getItem();
		if (item.isPrimalOrb && !pokemon.species.isPrimal && !pokemon.species.originalSpecies && !pokemon.transformed && !item.itemUser.includes(pokemon.baseSpecies.baseSpecies)) {
			const species = this.actions.getMixedSpecies(pokemon.m.originalSpecies, exports.formeOf(item, this.dex), pokemon);
			pokemon.formeChange(species, item, true);
			pokemon.baseSpecies = species;
		}
		const from = this.dex.species.get(pokemon.species.originalSpecies);
		if (!from.exists || pokemon.m.originalSpecies === from.baseSpecies) return;
		this.add('-start', pokemon, (from.requiredItems || [])[0] || from.requiredItem || from.requiredMove, '[silent]');
		if (this.dex.species.get(pokemon.m.originalSpecies).types.join('/') !== pokemon.species.types.join('/')) {
			this.add('-start', pokemon, 'typechange', pokemon.species.types.join('/'), '[silent]', '[from] format: Mix and Mega');
		}
	},
	onSwitchOut(pokemon) {
		const from = this.dex.species.get(pokemon.species.originalSpecies);
		if (from.exists && pokemon.m.originalSpecies !== from.baseSpecies) this.add('-end', pokemon, (from.requiredItems || [])[0] || from.requiredItem || from.requiredMove, '[silent]');
	},
};
