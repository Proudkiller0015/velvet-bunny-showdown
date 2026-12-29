'use strict';
/**
 * Fangames: Rejuvenation / Reborn OU is a National Dex with the custom Pokemon, Megas and Crests of these two games
 * alone, fought on the Fields, as in the Dawn / Chromatic server's National Dex Fields. The Fields are partner-fields.js and
 * the Crests partner-crests.js: nothing is here but where the battle asks for them.
 *
 * Neither game has a public list of changes to official Pokemon but for the Crests, so they are as in the National Dex.
 * Not in: that server's Hail Clause Mod, which nothing public explains.
 */
const FORMAT = {
	desc: 'National Dex OU with the custom Pok&eacute;mon, Megas and Crests of Rejuvenation and Reborn, fought on one of their Fields. Both players may pick the field during team preview. Unranked.',
	onBegin() { require('./partner-fields.js').begin(this); },
	onBattleStart() { require('./partner-fields.js').start(this); },
};

module.exports = { FORMAT };
