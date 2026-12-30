'use strict';
/**
 * The Reveal Glass, for Meloetta (the owner, 30 Dec 2026).
 *
 * In the games it is a key item that shows Unova's other legends their second form. Here Meloetta
 * can hold it: it comes in as its Pirouette Forme, Relic Song still changes it (and back), and moves
 * of the types it has at that moment have 1.2x power. It works as the Griseous Core does for Giratina: the forme can be
 * picked in the builder and needs the item, and a Meloetta holding it is turned into the forme, by the
 * team check or, where a format checks nothing (RP Battle), as it comes in.
 * Without it Meloetta still changes with Relic Song.
 */

const FORME = 'Meloetta-Pirouette';

exports.pokedex = (data) => {
	if (!data.meloettapirouette) return data;
	const { battleOnly, requiredMove, ...forme } = data.meloettapirouette;
	data.meloettapirouette = { ...forme, requiredItem: 'Reveal Glass', changesFrom: 'Meloetta' };
	return data;
};

exports.items = (data) => {
	data.revealglass = {
		num: 638, gen: 5, name: 'Reveal Glass', spritenum: 0, isNonstandard: null,
		onStart(pokemon) {
			if (pokemon.species.id === 'meloetta' && !pokemon.transformed) pokemon.formeChange(FORME, this.effect, false, '0', '[msg]');
		},
		onBasePowerPriority: 15,
		onBasePower(basePower, user, target, move) {
			if (user.baseSpecies.num === 648 && user.species.types.includes(move.type)) return this.chainModify([4915, 4096]);
		},
		onTakeItem(item, pokemon, source) {
			return !(source?.baseSpecies.num === 648 || pokemon.baseSpecies.num === 648);
		},
		forcedForme: FORME,
		itemUser: [FORME, 'Meloetta'],
		desc: "If held by a Meloetta, it comes in as its Pirouette Forme, and its attacks of its current forme's types have 1.2x power: Normal and Fighting, or Normal and Psychic after Relic Song. Can't be removed from Meloetta.",
		shortDesc: "Meloetta: comes in as Pirouette, 1.2x power on its own types' moves. Can't be removed.",
	};
	return data;
};

exports.ITEM_IDS = ['revealglass'];
exports.FORME = FORME;
