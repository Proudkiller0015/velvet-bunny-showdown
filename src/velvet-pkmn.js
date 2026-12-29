'use strict';
/**
 * Teach the AI's copy of the Pokemon data about everything this server added.
 *
 * The AI plans with @smogon/calc on top of @pkmn/dex, a separate copy of the
 * game data that has never heard of our moves or abilities. Asked about Pyre
 * Strike, Soul Toll or Oxidize it answered "no such move", so every damage
 * estimate for them was 0 and every lookup of their priority, flags or effects
 * came back empty: a bot carrying our signature attacks believed they did
 * nothing. (Found when Oxidize's Steel special case turned out never to run -
 * the move had already been judged powerless before it got there.)
 *
 * So the patched Showdown dex - the one the battle itself uses - is copied into
 * @pkmn/dex's tables before anything reads them: every move and ability it has
 * that @pkmn/dex does not (ours, and newer ones like Aura Guard), and our changes
 * to existing moves. Must run before the first `Dex.forGen(...)` or
 * `new Generations(...)`, which cache what they see.
 */

const MOVE_FIELDS = [
	'num', 'name', 'type', 'category', 'basePower', 'accuracy', 'pp', 'priority', 'flags', 'target',
	'secondary', 'secondaries', 'self', 'drain', 'recoil', 'mindBlownRecoil', 'multihit', 'status',
	'boosts', 'volatileStatus', 'sideCondition', 'forceSwitch', 'heal', 'ignoreImmunity',
	'breaksProtect', 'selfSwitch', 'willCrit', 'critRatio', 'desc', 'shortDesc',
];

/*
 * The same for Pokemon. A form this server added - the Witching Hour Mega
 * Banette and whatever comes after it - is not in @pkmn/dex either, and the
 * calculator cannot even build a Pokemon it has no base stats for: it threw on
 * `baseStats.hp` and the AI fell back to "this move does nothing", for every
 * move, on both sides. So our species are copied in the same way.
 */
const SPECIES_FIELDS = [
	'num', 'name', 'types', 'baseStats', 'abilities', 'weightkg', 'heightm', 'baseSpecies', 'forme',
	'prevo', 'evos', 'evoLevel', 'evoType', 'evoItem', 'evoCondition', 'eggGroups', 'gender', 'genderRatio',
	'requiredItem', 'requiredMove', 'requiredAbility', 'changesFrom', 'otherFormes', 'formeOrder',
	'canGigantamax', 'baseForme', 'cosmeticFormes', 'maxHP',
];

let patched = false;

function patchPkmnData() {
	if (patched) return;
	patched = true;
	let Showdown;
	try {
		Showdown = require('./rp-dex')();
	} catch (e) {
		return;   // no server data here (a stripped-down test): nothing to copy
	}
	let changedMoves = [];
	try {
		changedMoves = (require('pokemon-showdown/dist/data/velvet/unnerfs.js').CHANGED || {}).moves || [];
	} catch (e) { /* the package was not set up with our data */ }

	/*
	 * The fan games' types at once, not with the rest of the Partner section: the calculator works out
	 * how a type fares against every other one the first time it is asked about. Nothing official changes.
	 */
	require('pokemon-showdown/dist/data/velvet/partner-types.js').lay(require('@pkmn/dex').Dex.data.Types);

	copyIn(Showdown.moves.all(), Showdown.abilities.all(), Showdown.species.all(), changedMoves);
}

/** The same for the Partner section's, when one of its battles first comes up (src/ai-dex.js). */
let partnerIn = false;
function patchPartnerData() {
	if (partnerIn) return;
	partnerIn = true;
	const { MOVE_IDS, ABILITY_IDS, SPECIES, FORMES, LINKS, MOD } = require('pokemon-showdown/dist/data/velvet/partner.js');
	const partner = () => require('pokemon-showdown').Dex.mod(MOD.id);
	copyIn(MOVE_IDS.map(id => partner().moves.get(id)), ABILITY_IDS.map(id => partner().abilities.get(id)), [], []);
	// Their names are not short for official ones.
	const { data } = require('@pkmn/dex').Dex;
	const short = [...MOVE_IDS, ...ABILITY_IDS, ...SPECIES, ...FORMES].filter(id => data.Aliases[id]);
	if (short.length) data.Aliases = { ...data.Aliases };
	for (const id of short) delete data.Aliases[id];
	// There are many of them and a battle has twelve: a row is made when somebody reads it.
	const { Species, FormatsData } = require('@pkmn/dex').Dex.data;
	const tier = { tier: 'Fangames', doublesTier: 'Fangames', natDexTier: 'Fangames' };
	// The base form has to own a forme, as in copyIn.
	for (const [id, { otherFormes = [] }] of LINKS) {
		const row = Species[id];
		if (!row || !otherFormes.length) continue;
		row.otherFormes = [...new Set([...(row.otherFormes || []), ...otherFormes])];
		row.formeOrder = [...new Set([...(row.formeOrder || [row.name]), ...otherFormes])];
	}
	for (const id of [...SPECIES, ...FORMES]) {
		if (Object.prototype.hasOwnProperty.call(Species, id)) continue;
		if (FormatsData && !FormatsData[id]) FormatsData[id] = tier;
		Object.defineProperty(Species, id, { enumerable: true, configurable: true, get: () => speciesRow(partner().species.get(id)) });
	}
}

function speciesRow(mon) {
	const row = { gen: 9 };
	for (const field of SPECIES_FIELDS) if (mon[field] !== undefined) row[field] = mon[field];
	return row;
}

function copyIn(newMoves, newAbilities, newSpecies, changedMoves) {
	const Pkmn = require('@pkmn/dex').Dex;
	const moves = Pkmn.data.Moves;
	const abilities = Pkmn.data.Abilities;
	const species = Pkmn.data.Species;

	for (const move of newMoves) {
		if (!move.exists) continue;
		const ours = move.num < 0;
		if (!ours && moves[move.id] && !changedMoves.includes(move.id)) continue;
		const row = { gen: 9 };
		for (const field of MOVE_FIELDS) if (move[field] !== undefined) row[field] = move[field];
		moves[move.id] = Object.assign({}, moves[move.id] || {}, row);
		delete moves[move.id].isNonstandard;
	}
	for (const ability of newAbilities) {
		if (!ability.exists || abilities[ability.id]) continue;
		abilities[ability.id] = { num: ability.num, name: ability.name, rating: ability.rating || 0, shortDesc: ability.shortDesc, gen: 9 };
	}
	/*
	 * Only the forms @pkmn/dex has never heard of. A Pokemon it already knows is
	 * left alone even when this server changed its stats or types, because those
	 * changes belong to the RP formats and the AI plays official ones too; a form
	 * that exists nowhere else is ours by definition.
	 */
	for (const mon of newSpecies) {
		if (!mon.exists || species[mon.id]) continue;
		species[mon.id] = speciesRow(mon);
		/*
		 * And its tier. @pkmn/dex looks a forme's tier up on its base's formats-data row and
		 * throws when there is none: every non-battle-only Touhou forme (Hecatia-Earth,
		 * Cirno-Tanned, Keine-Hakutaku) threw out of the AI's damage calcs until this.
		 */
		const formats = Pkmn.data.FormatsData;
		if (formats && !formats[mon.id]) formats[mon.id] = { tier: mon.tier, doublesTier: mon.doublesTier, natDexTier: mon.natDexTier };
		// The base form has to own it, or the calculator cannot reach the form at all.
		const base = mon.baseSpecies && mon.baseSpecies !== mon.name ? Pkmn.species.get(mon.baseSpecies) : null;
		const baseRow = base && base.exists ? species[base.id] : null;
		if (baseRow) {
			if (!(baseRow.otherFormes || []).includes(mon.name)) baseRow.otherFormes = [...(baseRow.otherFormes || []), mon.name];
			if (!(baseRow.formeOrder || []).includes(mon.name)) baseRow.formeOrder = [...(baseRow.formeOrder || [base.name]), mon.name];
		}
	}
}

module.exports = { patchPkmnData, patchPartnerData };
