'use strict';
/**
 * Pokemon the owner calls top picks of one of our formats, whatever the numbers say.
 *
 * Usage only knows what has been played: Zamazenta has four games here, but on paper it is
 * a top usage pick of RP OU (owner, 31 Dec 2026). Each is
 * put on this share of the bots' drafted teams, on top of the ordinary draw. `sets` are
 * whole sets to use instead of the builder's own; without them it builds one as usual.
 */
const FAST = { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 };
const CASTER = { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 };
const STAPLES = {
	gen9rpou: [
		{ species: 'Zamazenta', share: 0.2 },
		// Mega Flygon Y, new on 1 Jan 2027: nobody has played it yet, so no number brings it. Boomburst is its Ground move.
		{
			species: 'Flygon', share: 0.15, sets: [
				{ item: 'Flygonite Y', ability: 'Levitate', nature: 'Timid', evs: CASTER, moves: ['Boomburst', 'Bug Buzz', 'Draco Meteor', 'U-turn'] },
				{ item: 'Flygonite Y', ability: 'Levitate', nature: 'Timid', evs: CASTER, moves: ['Boomburst', 'Bug Buzz', 'Dragon Pulse', 'Roost'] },
				{ item: 'Flygonite Y', ability: 'Levitate', nature: 'Timid', evs: CASTER, moves: ['Boomburst', 'Bug Buzz', 'Draco Meteor', 'Fire Blast'] },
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
 * prankster/non mega) is pretty troll"), or that the builder's own sets waste. However the builder drew them, they get one of these.
 */
const BULKY = { hp: 252, atk: 252, def: 0, spa: 0, spd: 4, spe: 0 };
const ONLY = {
	gen9rpou: {
		// It got Light Clay, Hidden Power and a Body Press nothing backed up; Zapdos sat in front of it for three games.
		Zamazenta: [
			{ item: 'Heavy-Duty Boots', ability: 'Dauntless Shield', nature: 'Jolly', evs: FAST, moves: ['Close Combat', 'Crunch', 'Stone Edge', 'Ice Fang'] },
			{ item: 'Choice Band', ability: 'Dauntless Shield', nature: 'Jolly', evs: FAST, moves: ['Close Combat', 'Crunch', 'Stone Edge', 'Ice Fang'] },
			{ item: 'Life Orb', ability: 'Dauntless Shield', nature: 'Jolly', evs: FAST, moves: ['Close Combat', 'Crunch', 'Stone Edge', 'Wild Charge'] },
			{ item: 'Leftovers', ability: 'Dauntless Shield', nature: 'Jolly', evs: { hp: 252, atk: 0, def: 4, spa: 0, spd: 0, spe: 252 }, moves: ['Iron Defense', 'Body Press', 'Crunch', 'Stone Edge'] },
		],
		// "mainly trick room settler and screens, either or", Gleamstalk + Lance "being an option rather than always his main set",
		// "could run knock too" (owner, 2 Jan 2027). `slow`: only on a team with slow attackers to bring in (fitTeam).
		Luxray: [
			{ item: 'Light Clay', ability: 'Prankster', nature: 'Adamant', evs: BULKY, moves: ['Reflect', 'Light Screen', 'Voltaic Lance', 'Parting Shot'] },
			{ item: 'Light Clay', ability: 'Prankster', nature: 'Adamant', evs: BULKY, moves: ['Reflect', 'Light Screen', 'Knock Off', 'Parting Shot'] },
			{ item: 'Leftovers', ability: 'Prankster', nature: 'Adamant', evs: BULKY, moves: ['Gleamstalk', 'Voltaic Lance', 'Knock Off', 'Parting Shot'] },
			{ slow: true, item: 'Leftovers', ability: 'Prankster', nature: 'Adamant', evs: BULKY, moves: ['Twilight Exit', 'Voltaic Lance', 'Knock Off', 'Taunt'] },
			{ slow: true, item: 'Leftovers', ability: 'Prankster', nature: 'Adamant', evs: BULKY, moves: ['Twilight Exit', 'Voltaic Lance', 'Knock Off', 'Light Screen'] },
		],
		Raichu: [
			{ item: 'Raichunite X', ability: 'Lightning Rod', nature: 'Jolly', evs: FAST, moves: ['Voltaic Lance', 'Play Rough', 'Knock Off', 'Extreme Speed'] },
			{ item: 'Raichunite X', ability: 'Lightning Rod', nature: 'Jolly', evs: FAST, moves: ['Voltaic Lance', 'Drain Punch', 'Knock Off', 'Encore'] },
		],
		// Its Mega brings its own sun: 135 power Solar Nectar that heals half of it, Weather Ball as Fire ("no weather ball/ep?", 1 Jan 2027).
		Meganium: [
			{ item: 'Meganiumite', ability: 'Overgrow', nature: 'Modest', evs: { hp: 252, spa: 252, spd: 4 }, moves: ['Solar Nectar', 'Weather Ball', 'Earth Power', 'Synthesis'] },
			{ item: 'Meganiumite', ability: 'Overgrow', nature: 'Modest', evs: { hp: 176, spa: 252, spe: 80 }, moves: ['Solar Nectar', 'Weather Ball', 'Earth Power', 'Dazzling Gleam'] },
		],
	},
};
const onlySets = (formatId, species) => (ONLY[formatId] || {})[species] || null;

/** Niche ones the draw brought too often: the share of its draws that count ("Luxray is seen way too often for how niche it is", 2 Jan 2027). */
const SELDOM = { gen9rpou: { Luxray: 0.25 } };
const tooOften = (formatId, species, rng) => { const share = (SELDOM[formatId] || {})[species]; return share !== undefined && rng() >= share; };

/** Whole teams of the owner's, brought as they are once in a while ("this exact team can be brought by the bot"). */
// { format: [{ share, team: 'the export' }] }. Theirs of 31 Dec had Mega Flygon X, banned the same evening.
const WHOLE = {
	gen9rpou: [
		// "The Geneva Suggestions" (the owner, 1 Jan 2027: "have the bot bring it 1/500 time"): all six of them explode.
		{ share: 1 / 500, team: `Landorus-Therian (M) @ Focus Sash
Ability: Intimidate
EVs: 252 Atk / 4 SpD / 252 Spe
Adamant Nature
- Stealth Rock
- Taunt
- Explosion
- Earthquake

Infernape @ Choice Scarf
Ability: Crown of Flame
EVs: 4 HP / 252 Atk / 252 Spe
Jolly Nature
- Pyre Strike
- Ice Punch
- Explosion
- Close Combat

Diancie @ Diancite
Ability: Clear Body
EVs: 4 Atk / 252 SpA / 252 Spe
Hasty Nature
- Diamond Storm
- Earth Power
- Misty Explosion
- Moonblast

Volcanion @ Choice Specs
Ability: Water Absorb
EVs: 4 Def / 252 SpA / 252 Spe
Modest Nature
- Steam Eruption
- Flamethrower
- Sludge Wave
- Explosion

Ferrothorn @ Leftovers
Ability: Iron Barbs
EVs: 252 HP / 4 Atk / 252 Def
Impish Nature
- Spikes
- Knock Off
- Leech Seed
- Explosion

Gengar @ Choice Scarf
Ability: Levitate
EVs: 4 Def / 252 SpA / 252 Spe
Timid Nature
- Shadow Ball
- Focus Blast
- Sludge Wave
- Explosion
` },
	],
};

/** Pokemon whose games in a format were as a Mega since banned from it: they say nothing about the Pokemon itself. */
const BANNED_AS = { gen9rpou: ['Flygon'] };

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
	// Whether the team is slow shows once it is chosen: fitTeam.
	const plain = only && only.filter(s => !s.slow);
	if (plain) return plain[Math.floor(rng() * plain.length)];
	const staple = (STAPLES[formatId] || []).find(s => s.sets && s.species === set.species);
	const sets = staple ? staple.sets.filter(s => s.item === set.item) : [];
	return sets.length ? sets[Math.floor(rng() * sets.length)] : null;
}

/** Put a hand-made set on a built one, sharing nothing with the table (a special set's 0 Attack included). */
const PERFECT = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
function wear(set, own) {
	if (!own) return set;
	const { slow, ...worn } = own;
	return Object.assign(set, worn, { moves: own.moves.slice(), evs: { ...own.evs }, ivs: { ...PERFECT, ...own.ivs } });
}

/** One that Trick Room is for: slow, and it hits. */
function slowAttacker(set, dex) {
	const b = dex.species.get(set.species).baseStats, hits = (set.moves || []).filter(m => dex.moves.get(m).category !== 'Status').length;
	return b.spe <= 60 && Math.max(b.atk, b.spa) >= 100 && hits >= 2;
}
/** Whether this one comes as the Trick Room setter it also is: then two slow attackers come with it. */
const setsRoom = (formatId, species, rng) => (onlySets(formatId, species) || []).some(s => s.slow) && rng() < 0.5;

/** With two slow attackers next to it, a Pokemon with a Trick Room set of its own (`slow`) wears that one. */
function fitTeam(formatId, team, dex, rng) {
	for (const set of team) {
		const sets = (onlySets(formatId, set.species) || []).filter(s => s.slow);
		if (sets.length && team.filter(other => other !== set && slowAttacker(other, dex)).length >= 2) wear(set, sets[Math.floor(rng() * sets.length)]);
	}
}

module.exports = { BANNED_AS, STAPLES, ONLY, onlySets, WHOLE, wholeTeam, drawStaples, ownSet, tooOften, slowAttacker, setsRoom, fitTeam, wear };
