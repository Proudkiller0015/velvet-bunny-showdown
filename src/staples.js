'use strict';
/**
 * Pokemon the owner calls top picks of one of our formats, whatever the numbers say.
 *
 * Usage only knows what has been played: Zamazenta has four games here and Mega Flygon X is
 * days old, but both are top usage picks of RP OU on paper (owner, 31 Dec 2026). Each is
 * put on this share of the bots' drafted teams, on top of the ordinary draw. `sets` are
 * whole sets to use instead of the builder's own; without them it builds one as usual.
 */
const FAST = { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 };
const STAPLES = {
	gen9rpou: [
		{ species: 'Zamazenta', share: 0.2 },
		// Arena Trap keeps in what it can beat. Its own learnset draw gave it Boomburst.
		{
			species: 'Flygon', share: 0.2, sets: [
				{ item: 'Flygonite X', ability: 'Levitate', nature: 'Jolly', evs: FAST, moves: ['Dragon Dance', 'Earthquake', 'Dragon Rush', 'Stone Edge'] },
				{ item: 'Flygonite X', ability: 'Levitate', nature: 'Jolly', evs: FAST, moves: ['Dragon Dance', 'Earthquake', 'Dragon Rush', 'Fire Punch'] },
				{ item: 'Flygonite X', ability: 'Levitate', nature: 'Adamant', evs: FAST, moves: ['Dragon Dance', 'Earthquake', 'Dragon Claw', 'Fire Punch'] },
				{ item: 'Flygonite X', ability: 'Levitate', nature: 'Jolly', evs: FAST, moves: ['Earthquake', 'Dragon Rush', 'First Impression', 'U-turn'] },
			],
		},
		/*
		 * A nudge, not a place (owner, same day: "i like its teams its original so dont fully
		 * overwrite em"): these are considered more often - their own team of the day, and what
		 * they named next to it - but the bot still picks the six that fit together.
		 */
		...Object.entries({ 'Great Tusk': 0.3, Dragapult: 0.2, Greninja: 0.2, Volcarona: 0.2, 'Landorus-Therian': 0.1, Dragonite: 0.1 })
			.map(([species, share]) => ({ species, share, nudge: true })),
		// "azelf is more of a lead niche pick like glimmora": seldom, and as a lead.
		{
			species: 'Azelf', share: 0.08, nudge: true, sets: [
				{ item: 'Focus Sash', ability: 'Unbending Will', nature: 'Jolly', evs: FAST, moves: ['Stealth Rock', 'Taunt', 'Explosion', 'Resolute Strike'] },
			],
		},
	],
};

/*
 * Pokemon that are only worth a place one way (owner, 31 Dec 2026: "raichu and luxray (non
 * prankster/non mega) is pretty troll"). However the builder drew them, they get one of these.
 */
const BULKY = { hp: 252, atk: 252, def: 0, spa: 0, spd: 4, spe: 0 };
const ONLY = {
	gen9rpou: {
		Luxray: [
			{ item: 'Leftovers', ability: 'Prankster', nature: 'Adamant', evs: BULKY, moves: ['Gleamstalk', 'Voltaic Lance', 'Knock Off', 'Parting Shot'] },
			{ item: 'Life Orb', ability: 'Prankster', nature: 'Adamant', evs: FAST, moves: ['Swords Dance', 'Voltaic Lance', 'Sucker Punch', 'Play Rough'] },
			{ item: 'Leftovers', ability: 'Prankster', nature: 'Adamant', evs: BULKY, moves: ['Taunt', 'Voltaic Lance', 'Knock Off', 'Parting Shot'] },
		],
		Raichu: [
			{ item: 'Raichunite X', ability: 'Lightning Rod', nature: 'Jolly', evs: FAST, moves: ['Voltaic Lance', 'Play Rough', 'Knock Off', 'Extreme Speed'] },
			{ item: 'Raichunite X', ability: 'Lightning Rod', nature: 'Jolly', evs: FAST, moves: ['Voltaic Lance', 'Drain Punch', 'Knock Off', 'Encore'] },
		],
	},
};
const onlySets = (formatId, species) => (ONLY[formatId] || {})[species] || null;

/** Whole teams of the owner's, brought as they are once in a while ("this exact team can be brought by the bot"). */
const WHOLE = {
	gen9rpou: [{
		share: 0.05, team: `
Flygon @ Flygonite X
Ability: Levitate
EVs: 252 Atk / 4 SpD / 252 Spe
Adamant Nature
- Earthquake
- Dragon Claw
- Fire Punch
- Dragon Dance

Azelf @ Focus Sash
Ability: Unbending Will
EVs: 252 Atk / 252 Spe
Jolly Nature
- Resolute Strike
- Stealth Rock
- Explosion
- Taunt

Dragonite @ Heavy-Duty Boots
Ability: Multiscale
EVs: 220 HP / 32 Atk / 4 SpD / 252 Spe
Adamant Nature
- Dragon Dance
- Earthquake
- Dual Wingbeat
- Ice Punch

Greninja-Bond @ Choice Specs
Ability: Battle Bond
EVs: 4 HP / 252 SpA / 252 Spe
Timid Nature
- Water Shuriken
- Hydro Pump
- Dark Pulse
- Flip Turn

Gholdengo @ Choice Scarf
Ability: Good as Gold
EVs: 4 HP / 252 SpA / 252 Spe
Timid Nature
IVs: 0 Atk
- Nasty Plot
- Make It Rain
- Shadow Ball
- Trick

Volcarona @ Firium Z
Ability: Flame Body
EVs: 252 SpA / 4 SpD / 252 Spe
Modest Nature
IVs: 0 Atk
- Quiver Dance
- Fire Blast
- Bug Buzz
- Hidden Power [Ground]
`,
	}],
};

/** One of those teams' text, or null most of the time. */
function wholeTeam(formatId, rng) {
	const drawn = (WHOLE[formatId] || []).find(t => rng() < t.share);
	return drawn ? drawn.team : null;
}

/** Which staples this team gets: [{ species, set, nudge }]. */
function drawStaples(formatId, rng) {
	return (STAPLES[formatId] || []).filter(s => rng() < s.share)
		.map(s => ({ species: s.species, nudge: !!s.nudge, set: s.sets ? s.sets[Math.floor(rng() * s.sets.length)] : null }));
}

/** The hand-made sets for a staple the ordinary draw brought with the same item, or null. */
function ownSet(formatId, set, rng) {
	const only = onlySets(formatId, set.species);
	if (only) return only[Math.floor(rng() * only.length)];
	const staple = (STAPLES[formatId] || []).find(s => s.sets && s.species === set.species);
	const sets = staple ? staple.sets.filter(s => s.item === set.item) : [];
	return sets.length ? sets[Math.floor(rng() * sets.length)] : null;
}

/** Put a hand-made set on a built one, sharing nothing with the table (a special set's 0 Attack included). */
const PERFECT = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
const wear = (set, own) => (own ? Object.assign(set, own, { moves: own.moves.slice(), evs: { ...own.evs }, ivs: { ...PERFECT, ...own.ivs } }) : set);

module.exports = { STAPLES, ONLY, onlySets, WHOLE, wholeTeam, drawStaples, ownSet, wear };
