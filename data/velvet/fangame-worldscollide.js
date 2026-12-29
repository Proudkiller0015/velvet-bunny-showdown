'use strict';
/**
 * Fangames: Worlds Collide OU is every game together, as on the Dawn / Chromatic server: the National Dex with the custom
 * Pokemon it has there, those of ten games, by its tiers. Rejuvenation / Reborn, Sanctified, Espionage and what
 * is in no game are not in it there. All of it is the section's; the Melee Vest is Untamed OU's.
 */
const { meleevest } = require('./fangame-untamed.js').ITEMS;

const FORMAT = {
	desc: 'National Dex OU with the custom Pok&eacute;mon of ten fan games: Infinity, Digimon, Uranium, Insurgence, Untamed, Vega, Xenoverse, Radical Red, Blazing Emerald and Daybreak. Unranked.',
};

module.exports = { ITEMS: { meleevest }, FORMAT };
