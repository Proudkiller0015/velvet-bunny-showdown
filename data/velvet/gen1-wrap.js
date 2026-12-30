'use strict';
/**
 * Wrap as it was in the first generation (the owner, 30 Dec 2026): in RP and its draft, for whoever learns Wrap.
 * Bind, Clamp, Fire Spin and the other binding moves stay as they are today.
 *
 *   Hold      for two to five turns (2 and 3: three in eight each, 4 and 5: one in eight each) the user attacks
 *             with Wrap again and again, and what it holds can't do a thing but switch out.
 *   Whoever   comes in instead is hit and held for the rest of it, and only the first Wrap can miss or takes PP.
 *   Over      when the turns are, when the user can't move (full paralysis, a flinch), leaves or faints, or when Wrap
 *             has no effect: on a Ghost, a Protect, a substitute.
 *   Numbers   15 power as today, 85% accuracy as then (90 today).
 *
 * No damage at the end of the turn and no trapping: that is the Wrap of later generations. Gen 1's own RP format
 * has the real one already and keeps it (rp-mod.js: what a generation says itself stands).
 */

const HOLD = 'wraphold', LOCK = 'wraplock';
/** Whether `pokemon` is in the grip of somebody who is still at it. */
const held = pokemon => {
	const { source } = pokemon.volatiles[HOLD] || {};
	return !!source && source.isActive && !source.fainted && !!source.volatiles[LOCK];
};

exports.moves = (data) => {
	if (!data.wrap) return data;
	data.wrap = {
		...data.wrap,
		accuracy: 85,
		volatileStatus: HOLD,
		onModifyMove(move, pokemon) {
			if (pokemon.volatiles[LOCK]) move.accuracy = true;
		},
		shortDesc: "Gen 1 Wrap: for 2-5 turns the target can't move, only switch. The user keeps attacking.",
		desc: "The user attacks with this move for two to five turns in a row and can't switch or do anything else. The target can't move while it lasts, but it can switch out: whoever comes in is hit and held for the turns that are left. Only the first hit can miss. It ends early if the user can't move, leaves or faints, or if the move has no effect, as on a Ghost type or through Protect.",
	};
	return data;
};

exports.conditions = (data) => {
	// (A condition goes by its name: these two are never read by anybody.)
	data[HOLD] = {
		name: HOLD,
		noCopy: true,
		onStart(pokemon, source) {
			this.add('-activate', pokemon, 'move: Wrap', `[of] ${source}`);
			source.addVolatile(LOCK, pokemon);
		},
		// (Hit again by the same one.)
		onRestart: () => true,
		// After sleep and freeze, which have their own say, and before a flinch.
		onBeforeMovePriority: 9,
		onBeforeMove(pokemon) {
			if (!held(pokemon)) {
				pokemon.removeVolatile(HOLD);
				return;
			}
			this.add('cant', pokemon, 'partiallytrapped');
			return false;
		},
	};
	data[LOCK] = {
		name: LOCK,
		noCopy: true,
		durationCallback() {
			return this.sample([2, 2, 2, 3, 3, 3, 4, 5]);
		},
		onLockMove: 'wrap',
		onAfterMove(pokemon) {
			// It got nobody this time.
			if (!pokemon.adjacentFoes().concat(pokemon.adjacentAllies()).some(other => (other.volatiles[HOLD] || {}).source === pokemon)) pokemon.removeVolatile(LOCK);
		},
		onMoveAborted(pokemon) {
			pokemon.removeVolatile(LOCK);
		},
		onEnd(pokemon) {
			for (const other of this.getAllActive()) if ((other.volatiles[HOLD] || {}).source === pokemon) other.removeVolatile(HOLD);
		},
	};
	return data;
};

exports.CHANGED_MOVES = ['wrap'];
