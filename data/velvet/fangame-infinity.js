'use strict';
/**
 * Partner: Fangame: what Pokémon Infinity has in its own format beyond partner-infinity.js and the numbers in
 * fangame-infinity.json: two moves and an ability that the Dawn / Chromatic server leaves out, and the
 * official moves and items that work differently there.
 *
 * Credit: Pokémon Infinity (Atomic Reactor and the Pokémon Infinity team). Ported from the gen6infinity and
 * gen9infinity mods of Pokéathlon (github.com/pokeathlon/pokemon-showdown), under the MIT License
 * (partner-licenses.txt).
 */

const ABILITIES = {
	livingprism: {
		num: -2300, name: 'Living Prism', rating: 4, flags: {},
		desc: "This Pokemon's type changes to the type of the move it is about to use, and that of a target it hits, without fainting it, to the type of that move.",
		shortDesc: "Protean; also turns a target it hits into the move's type.",
		onPrepareHit(source, target, move) {
			if (move.hasBounced || move.flags['futuremove'] || move.sourceEffect === 'snatch') return;
			const { type } = move;
			if (!type || type === '???' || source.getTypes().join() === type || !source.setType(type)) return;
			this.add('-start', source, 'typechange', type, '[from] ability: Living Prism');
		},
		onSourceAfterMoveSecondary(target, source, move) {
			const { type } = move;
			if (!target.hp || !target.isActive || move.category === 'Status' || type === '???' || target.hasType(type) || !target.setType(type)) return;
			this.add('-start', target, 'typechange', type, '[from] ability: Living Prism');
		},
	},
};

const MOVES = {
	sizzleslam: {
		num: -2300, name: 'Sizzle Slam', type: 'Fire', category: 'Physical', basePower: 75, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1 },
		secondary: { chance: 100, status: 'brn' },
		desc: 'Has a 100% chance to burn the target. The target loses its held item if it is a Berry or a Gem.',
		shortDesc: "100% chance to burn. Destroys foe's Berry/Gem.",
		onHit(target, source) {
			const item = target.getItem();
			if ((item.isBerry || item.isGem) && target.takeItem(source)) this.add('-enditem', target, item.name, '[from] move: Incinerate');
		},
	},
	omnihowl: {
		num: -2301, name: 'Omni Howl', type: 'Normal', category: 'Special', basePower: 140, accuracy: 100, pp: 10,
		flags: { protect: 1, mirror: 1, sound: 1, bypasssub: 1 },
		target: 'allAdjacent',
		desc: 'No additional effect. Hits adjacent Pokemon.',
		shortDesc: 'No additional effect. Hits adjacent Pokemon.',
	},
};
/** The official move each is animated as (scripts/build-fangame.js). */
const LIKE = { sizzleslam: 'flamecharge', omnihowl: 'boomburst' };

function patch({ Moves, Abilities, Items }, change) {
	// Hail is the ninth generation's snow: no damage, and Ice types have 1.5x Defense.
	Moves.hail = {
		...Moves.hail, weather: 'snowscape',
		desc: 'For 5 turns, the weather becomes Snow. During the effect, the Defense of Ice-type Pokemon is multiplied by 1.5. Lasts for 8 turns if the user is holding Icy Rock.',
		shortDesc: "For 5 turns, snow falls: Ice types' Defense is 1.5x.",
	};
	Abilities.snowwarning = {
		...Abilities.snowwarning,
		onStart(source) {
			this.field.setWeather('snowscape');
		},
		desc: 'On switch-in, this Pokemon summons Snow.', shortDesc: 'On switch-in, this Pokemon summons Snow.',
	};
	// Sky Drop is an attack of one turn that brings its target down, as Smack Down does.
	const { num, name, type, category, pp, contestType } = Moves.skydrop;
	Moves.skydrop = {
		num, name, type, category, pp, contestType, basePower: 75, accuracy: 100, priority: 0, target: 'any',
		flags: { protect: 1, mirror: 1, nonsky: 1, metronome: 1 },
		volatileStatus: 'smackdown', secondary: null, isNonstandard: null,
		desc: "If the target is a Flying type or has Levitate, it loses its immunity to Ground-type attacks as long as it remains active. The effects of Magnet Rise and Telekinesis end for it.",
		shortDesc: "Removes the target's Ground immunity.",
	};
	change(Items, 'luckypunch', 'onModifyCritRatio', own => function (critRatio, user) {
		if (user.baseSpecies.name === 'Chansey-Egho') return critRatio + 2;
		return own.call(this, critRatio, user);
	});
	Items.luckypunch.itemUser = ['Chansey', 'Chansey-Egho'];
}

module.exports = { ABILITIES, MOVES, LIKE, patch };
