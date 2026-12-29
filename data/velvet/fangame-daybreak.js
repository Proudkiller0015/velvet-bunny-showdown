'use strict';
/**
 * Fangames: what Pokémon Daybreak has in its own format beyond partner-daybreak.js and the numbers in
 * fangame-daybreak.json: two moves of its own that official Pokémon learn, and Rock no longer hurting Ice.
 *
 * Credit: Pokémon Daybreak by MizzyPD and its team; everything here as the game's own public tables have it. The
 * code is ours.
 */

const MOVES = {
	skystrike: {
		num: -2314, name: 'Sky Strike', type: 'Flying', category: 'Physical', basePower: 85, accuracy: 90, pp: 35,
		flags: { contact: 1, protect: 1, mirror: 1, metronome: 1, distance: 1 },
		desc: 'No additional effect.', shortDesc: 'No additional effect.',
	},
	poltervenom: {
		num: -2315, name: 'Poltervenom', type: 'Ghost', category: 'Special', basePower: 90, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, metronome: 1 }, secondary: { chance: 30, status: 'psn' },
		desc: 'Has a 30% chance to poison the target.', shortDesc: '30% chance to poison the target.',
	},
};
/** The official move each is animated as (scripts/build-fangame.js). */
const LIKE = { skystrike: 'drillpeck', poltervenom: 'shadowball' };

function patch({ Moves, TypeChart }) {
	TypeChart.ice = { ...TypeChart.ice, damageTaken: { ...TypeChart.ice.damageTaken, Rock: 0 } };
	const says = {
		freezingglare: '25% chance to freeze the target.', fierywrath: '50% chance to make the target flinch.', frostrush: '10% chance to make the target flinch.',
		bittermalice: '10% chance to freeze the target.', leaftornado: "30% chance to lower the target's accuracy by 1.",
	};
	for (const [id, text] of Object.entries(says)) Moves[id] = { ...Moves[id], desc: `Has a ${text}`, shortDesc: text };
}

module.exports = { MOVES, LIKE, patch };
