'use strict';
/**
 * Where this server puts a Pokemon, when it disagrees with Smogon.
 *
 * The RP tiers stand on National Dex's lists, which is the part nobody should
 * invent from scratch: they are built from real usage and they update when
 * Smogon updates. This file is the exception list - the handful of Pokemon this
 * server has decided belong somewhere else, with the reason written down beside
 * each one.
 *
 * A tier here is not a ban. Moving a Pokemon to Ubers does not remove it from
 * the game; it puts it in the tier where the things that answer it live, and
 * the existing banlists do the rest without a line of ours deciding anything.
 *
 * This is deliberately dex-wide rather than RP-only. "RP is its own tier" cuts
 * both ways: the dex this server runs is one dex, and a Gliscor that is Uber in
 * RP OU and OU in National Dex is two different Pokemon wearing one name. Every
 * other thing in data/velvet works the same way.
 */

/**
 * Smogon's tiers, strongest first, with one of ours: UUber, between Ubers and OU (the owner, 30 Dec 2026). Shared shape with data/velvet/za-megas.js -
 * the two files disagreeing about what "above RU" means is a bug waiting to
 * happen.
 */
const LADDER = [
	'AG', 'Uber', 'UUber', 'OU', 'UUBL', 'UU', 'RUBL', 'RU',
	'NUBL', 'NU', 'PUBL', 'PU', 'ZUBL', 'ZU',
];

/**
 * The exceptions, and why.
 *
 * Keep the reason with the entry. A tier change with no reason beside it is
 * impossible to revisit later, because nobody remembers whether it was a
 * considered decision or a bad afternoon.
 */
const TIERS = {
	// Poison Heal plus Protect plus Toxic plus Substitute is a Pokemon that wins
	// by not losing, and the things that break it through are largely the things
	// already in Ubers. Moved up rather than banned outright so it still has a
	// tier to be played in. Then unbanned back to OU by the owner's call (Patch 1.5).
	gliscor: 'OU',

	// Gale Wings is back to Generation 6 (unnerfs.js): a Brave Bird that always goes first,
	// which is what made Talonflame OU in X and Y. Up from UU with it (the owner, 21 Oct 2026).
	talonflame: 'UUBL', // the owner, 30 Dec 2026

	/*
	 * The two that National Dex tiered under a Terastal ban this server does
	 * not have.
	 *
	 * RP stands on National Dex's lists and then hands Terastallization back,
	 * which is the tier's defining decision - see UNBAN_TERA in the format
	 * file. For almost everything that is a small change. For these two it is
	 * the change their whole tier placement was resting on, so the number
	 * National Dex arrived at is answering a different question than the one
	 * this server asks.
	 */

	// National Dex calls it OU because under a Terastal ban it never becomes
	// Terapagos-Stellar: 160 / 105 / 110 / 130 / 110 / 85, seven hundred base
	// stats, behind Tera Shell halving everything on a full HP bar. With Tera
	// handed back that forme is one turn away, and it is Uber in every format
	// that can actually reach it - including Smogon's own ninth-generation OU,
	// which bans the base Pokemon outright.
	terapagos: 'UUber', // tier shift, 30 Dec 2026

	// Wonder Guard says only super-effective moves land, and National Dex tiered
	// that at RU on the assumption that the typing deciding "super-effective" is
	// fixed at team preview. Terastallization is what breaks the assumption: the
	// defending type is chosen after the other player has committed to their
	// coverage, so the four moves they brought to answer a Bug/Ghost are
	// answering something else by the time they are used.
	shedinja: 'UUber', // tier shift, 30 Dec 2026

	/*
	 * The three monkeys, which this server rebuilt.
	 *
	 * National Dex has them at RU, and that tier describes the Pokemon Game
	 * Freak shipped: 498 base stats, a bad movepool and an ability nobody wants.
	 * Ours have a terrain setter in the second slot, the priority move that goes
	 * with it, and thirty-odd moves each that they did not have - Simisage alone
	 * gained Grassy Glide, Jungle Rush, Swords Dance, Close Combat and U-turn.
	 *
	 * A tier set against the old sheet is not a judgement about these any more,
	 * so they move up two to UU. Two rather than one because the change is a
	 * whole set rather than a single addition, and not further than UU because
	 * 101 Speed and 63 / 63 defences is still what they have to work with.
	 *
	 * This is the case the file was written for: a tier we invalidated
	 * ourselves, moved by us rather than left to drift.
	 */
	// And then to OU, by the owner's call (Patch 1.5): with the Elemental Banana,
	// their terrain and the Rush moves they are built to be played with the best,
	// and OU is where people will actually meet them.
	simisage: 'UUber', // tier shift, 30 Dec 2026
	simisear: 'UUber', // tier shift, 30 Dec 2026
	simipour: 'UUber', // tier shift, 30 Dec 2026

	// Infernape, with Crown of Flame (Patch 1.5): up from RU beside the monkey it
	// was being measured against.
	infernape: 'OU',
	// And the rest of its trio, rebuilt the same way (Patch 1.5).
	torterra: 'UU',
	empoleon: 'OU',

	// Walking Wake, unbanned by the owner's call (Patch 1.5) "for the funny".
	walkingwake: 'OU', // tier shift, 30 Dec 2026
	// Slaking with Comatose (no more Truant turns): "Raise straight to uubl" (the owner, 8 Dec 2026).
	slaking: 'UUber', // tier shift, 30 Dec 2026
	// The rivals after their rework (Patch 3.2), both from ZU (the owner, 27 Dec 2026).
	seviper: 'RU',
	zangoose: 'RU',
	// Dragapult too (Patch 1.5), by the owner's call.
	dragapult: 'OU',
	// Derived Uber from its 700 base stats; unbanned by the owner's call (Patch 1.5).
	dragonitemega: 'OU',
	// Deoxys-Speed, unbanned by the owner's call (Patch 1.5).
	deoxysspeed: 'OU', // tier shift, 30 Dec 2026
	// Regular Deoxys, unbanned from Ubers to OU (the owner, 29 Sep 2026). Attack Forme stays Uber.
	deoxys: 'UUber', // tier shift, 30 Dec 2026
	// Sneasler too, Ubers to OU (the owner, same day).
	sneasler: 'UUber', // tier shift, 30 Dec 2026

	/*
	 * 29 Sep 2026, the owner's calls:
	 *   Suspect tests in OU: Reshiram, Solgaleo, Lugia (announced in the Lobby).
	 *   Unbanned to OU: Mega Metagross (Melmetal and Rapid Strike Urshifu above).
	 *   Every UUBL dropped to UU.
	 */
	reshiram: 'UUber', // tier shift, 30 Dec 2026
	solgaleo: 'UUber', // tier shift, 30 Dec 2026
	lugia: 'UUber', // tier shift, 30 Dec 2026
	// And from AG down to Ubers, as suspects (the owner, same day).
	xerneas: 'Uber',
	koraidon: 'Uber',

	// The owner's confirmed tier review (29 Sep 2026, on paper).
	blissey: 'OU',
	mew: 'OU',
	// All four Tapus are UUber (the owner, 30 Dec 2026).
	tapukoko: 'UUber',
	tapulele: 'UUber',
	tapubulu: 'UUber',
	tapufini: 'UUber',
	regirock: 'UU',
	registeel: 'OU', // straight to OU (the owner, 30 Sep 2026)
	suicune: 'OU', // tier shift, 30 Dec 2026
	cresselia: 'RUBL',
	leavanny: 'OU', // the owner, 30 Dec 2026
	// By eye for now, each with its new ability (30 Dec 2026).
	meowsticmmega: 'OU', // Psychic Surge; UU to OU on a player's feedback (the owner, 30 Dec 2026)
	meowsticfmega: 'OU',
	// The rest of that feedback ("all mons she pointed OU go OU"): up for their coverage, power and staying power,
	// and further down Ursaluna up, Clefable (Unaware is common now) and Gengar down.
	dragalgemega: 'OU',
	meganiummega: 'OU',
	tatsugiricurlymega: 'OU',
	tatsugiridroopymega: 'OU',
	tatsugiristretchymega: 'OU',
	flygon: 'RU', // Dragonize
	walrein: 'PU', // Unaware
	mudsdale: 'UU', // the owner, 30 Sep 2026
	sylveon: 'UU',
	primarina: 'OU', // tier shift, 30 Dec 2026
	enamorus: 'UU',
	metagrossmega: 'UUber', // tier shift, 30 Dec 2026
	charizardmegax: 'UUBL', // the owner, 30 Dec 2026
	pinsirmega: 'UU',
	gyarados: 'UU',
	gyaradosmega: 'OU', // tier shift, 30 Dec 2026
	mawilemega: 'UU',
	medichammega: 'UU',
	latiosmega: 'OU', // tier shift, 30 Dec 2026
	gallademega: 'UU',
	manaphy: 'UU',
	thundurustherian: 'UU',
	greninja: 'OU', // tier shift, 30 Dec 2026
	xurkitree: 'UU',
	dondozo: 'OU', // tier shift, 30 Dec 2026
	ironhands: 'UU',
	ironmoth: 'OU', // tier shift, 30 Dec 2026
	okidogi: 'UU',
	ogerponcornerstone: 'UU',
	ogerponcornerstonetera: 'UU',
	ironcrown: 'UU',
	pecharunt: 'OU', // tier shift, 30 Dec 2026
	// Magearna, both colours, unbanned by the owner's call (Patch 1.5). Its Mega stays Uber.
	magearna: 'UUber', // tier shift, 30 Dec 2026
	magearnaoriginal: 'UUber', // tier shift, 30 Dec 2026
	// Roaring Moon, unbanned by the owner's call (Patch 1.5).
	roaringmoon: 'UUber', // tier shift, 30 Dec 2026
	// Bloodmoon Ursaluna too (Patch 1.5).
	ursalunabloodmoon: 'UUber', // tier shift, 30 Dec 2026
	// Mega Zeraora (base Zeraora was already UU), unbanned by the owner's call (Patch 1.5).
	zeraoramega: 'UUber', // tier shift, 30 Dec 2026
	// Mega Heatran, now with Water Compaction (unnerfs.js), unbanned by the owner's call (Patch 1.5).
	heatranmega: 'UUber', // tier shift, 30 Dec 2026
	// Mega Blaziken, unbanned by the owner's call (Patch 1.5).
	blazikenmega: 'UUber', // tier shift, 30 Dec 2026
	// Pheromosa, unbanned by the owner's call (Patch 1.5).
	pheromosa: 'UUber', // tier shift, 30 Dec 2026
	// Genesect, every Drive, unbanned by the owner's call (Patch 1.5).
	genesect: 'UUber', // tier shift, 30 Dec 2026
	genesectdouse: 'UUber', // tier shift, 30 Dec 2026
	genesectshock: 'UUber', // tier shift, 30 Dec 2026
	genesectburn: 'UUber', // tier shift, 30 Dec 2026
	genesectchill: 'UUber', // tier shift, 30 Dec 2026
	// Zygarde (50%), unbanned by the owner's call (Patch 1.5). Its Mega stays Uber.
	zygarde: 'UUber', // tier shift, 30 Dec 2026
	// Mega Garchomp Z, unbanned by the owner's call (Patch 1.5).
	garchompmegaz: 'OU',
	// Smogon's 'OU by technicality', which our table read as UU (the owner, 30 Dec 2026).
	garchompmega: 'OU',

	// Spiritomb, rebuilt with Keystone Legion, Strength Sap and Parting Shot (Patch 1.5).
	// Raised to OU by the owner's call once it had shown what the keystone does.
	spiritomb: 'UUber', // tier shift, 30 Dec 2026
	// Roserade, rebuilt with Venom Garden and Thorned Bouquet (Patch 1.5).
	roserade: 'UU',

	// Its only ability is Shadow Tag. Base Chandelure can pick Flash Fire and go
	// on being an RU Pokemon, and the ability ban in the tiers below Ubers
	// already stops the trapping set there - but a Mega has one ability slot and
	// this one is always the trapper, so there is no version of it that belongs
	// anywhere else. Derived tiering put it at RUBL off its base form, which is
	// the right answer for a Mega and the wrong one for this Mega.
	chandeluremega: 'Uber',

	/*
	 * The Z-A Megas that are not an OU problem so much as an OU ending.
	 *
	 * Derived tiering puts a Mega one step above its base form, which is the
	 * right guess for most of forty-nine and visibly wrong for these. Each is
	 * here for something specific rather than for being strong.
	 */

	// 651 base stats - second only to Zygarde-Mega in the whole set. It landed in
	// RU because its base form is an unevolved Pokemon and the derived rule had
	// nothing better to say; that is the rule failing, not a judgement.
	floettemega: 'Uber',
	// Not in SV, so it had no tier at all and was legal everywhere, RU and below included.
	// OU (the owner, 15 Oct 2026), and banned from the Kagura Draft League.
	floetteeternal: 'UUber', // tier shift, 30 Dec 2026

	// Huge Power. That is the ability that put Mega Mawile in Ubers, on 120
	// Speed rather than 50.
	starmiemega: 'UUber', // tier shift, 30 Dec 2026

	// Adaptability on 164 Special Attack at 151 Speed. It was Uber for that; the
	// owner unbanned it (Patch 1.5), along with Mega Dragonite below.
	lucariomegaz: 'UUber', // tier shift, 30 Dec 2026

	// 154 Attack at 151 Speed behind Magic Bounce, so the hazards and status
	// that would otherwise wear it down bounce back at whoever tried.
	// ...which it no longer has: released with Sharpness (unnerfs.js), and unbanned by
	// the owner's call (Patch 1.5).
	absolmegaz: 'UUBL', // tier shift, 30 Dec 2026

	/*
	 * And two that are our fault rather than Game Freak's.
	 *
	 * Both are Pokemon this server made stronger this session, and a tier that
	 * was set against the weaker version does not describe them any more.
	 */

	// Protean, un-nerfed back to changing type on every move, on 630 base stats
	// at 142 Speed. The OU tier it was derived into assumed the Generation 9
	// once-per-switch-in version.
	greninjamega: 'UUber', // tier shift, 30 Dec 2026

	// Battle Bond, un-nerfed back to becoming Ash-Greninja: 640 base stats, 153
	// Special Attack, 132 Speed and a Water Shuriken that hits three times.
	// That is precisely the set Smogon banned from OU when it last existed, and
	// we put it back.
	// ...and then unbanned by the owner's call (Patch 1.5): OU.
	greninjabond: 'OU',

	// Balance Patch 1 took Slow Start away and gave it Colossus Unbound (Mold
	// Breaker, Clear Body, 1.2x Attack above half HP) and Continental Heave, a
	// 110 power move that ignores Protect and shatters screens. 160 base Attack
	// with all of that is not a ZU Pokemon any more; it is an Ubers one.
	regigigas: 'Uber', // UUber for a few hours on 30 Dec 2026, then back here: the owner's call

	// Patch 1.7: Extreme Speed on a Guts Obstagoon with Obstruct and Knock Off is a
	// priority wallbreaker - UU, the owner's call.
	obstagoon: 'UU',

	// Balance Patch 1's second legend, aimed low on purpose: Polar Mantle halves
	// the Rock damage that kept Articuno out of every tier and sets snow, and
	// Aurora Squall gives it a spread Ice attack. A solid RU pick, no more.
	// Raised to UU in the second tier review (Calm Mind + Velvet Press, Chilling Mist).
	articuno: 'UU',

	// The rest of Balance Patch 1's "Legends Rise": each got a signature (Regice's
	// Permafrost Core, the lake trio's Memory Wipe, Soul Resonance and Resolute
	// Strike) aimed at RU; after the lake trio's rework (110 power, guaranteed effects, Mind Keeper and Heartfelt Resolve) all three are UU.
	regice: 'UU',
	uxie: 'UU',
	mesprit: 'UU',
	azelf: 'UU',

	// Guzzlord's buff (29 Sep 2026: Grand Feast, Devour, Endless Hunger): RU to UU, then UUBL in the tier review.
	guzzlord: 'UUber', // the owner, 30 Dec 2026; banned from the draft too

	/*
	 * Balance Patch 1's tier review: the few that the patch lifted out of the tier
	 * below RU they were in. These only move the ninth-generation tier (the NU,
	 * PU and ZU lists); National Dex has nothing below RU, so they stay RU there.
	 * Everything else the patch touched was reviewed and left where it was, to be
	 * revisited once real usage comes in.
	 */

	/*
	 * The eeveelutions' signatures, tested in UU. Each turns a stat they could
	 * never use into a plan - Solstice and Diamond Dust bring their own weather
	 * and double Speed in it, Kindled Fury is a turn-one Guts burn that Speed
	 * Boosts, Prescience is Magic Guard and Magic Bounce, Liquid Body is Water
	 * Absorb and Regenerator on 130 HP, Moonlit Venom shuts out status. Checked
	 * with short sims: a Choice Band Kindled Fury Facade does about a third to a
	 * physically defensive Corviknight, a Life Orb Solar Blade half to Garchomp;
	 * strong, not unanswerable. Jolteon and Sylveon gained less and stay put.
	 * To be revisited with real usage.
	 */
	leafeon: 'UUber', // tier shift, 30 Dec 2026
	// Glaceon sets its own snow with Diamond Dust and doubles its Speed in it: an OU sweeper
	// in practice, raised by the owner's call.
	glaceon: 'UUber', // tier shift, 30 Dec 2026
	flareon: 'UUBL', // the owner, 30 Dec 2026
	umbreon: 'OU', // the owner, 30 Sep 2026
	vaporeon: 'UU',

	// Luxray, Electric/Dark with Prankster and Gleamstalk: a Prankster paralysis
	// that also gives +2 Speed and a Charge. The charged Life Orb Supercell Slam
	// after it removes a full-health physically defensive Toxapex. Tested in OU.
	luxray: 'UUBL', // the owner, 30 Dec 2026

	// Pikachu with its Let's Go partner stats (45/80/50/75/60/120): a Light Ball
	// doubles both attacks on 120 Speed, which is not ZU. Eevee keeps its LC tier
	// (partner stats plus Eviolite are strong there; one to watch).
	pikachu: 'PU',

	// Espeon with Prescience (Magic Guard + Magic Bounce + Regenerator). Tried in OU,
	// dropped to UU by the owner's call.
	espeon: 'UU',

	/*
	 * UUBL Pokemon strong enough for OU, moved up at the owner's call: Weavile,
	 * and the ones that already bullied UU - Speed Boost Blaziken, Hoopa-Unbound,
	 * Kartana, Latios, Galarian Zapdos, Meowscarada - plus Kommo-o and Hawlucha,
	 * which this patch gave Shuffle Jab. The niche UUBL Pokemon stay UUBL.
	 */
	weavile: 'UU', // the owner, 30 Dec 2026
	blaziken: 'UU', // the owner, 30 Sep 2026
	hoopaunbound: 'UUBL', // the owner, 30 Dec 2026
	kartana: 'OU',
	meowscarada: 'OU', // traded places with Zarude (the owner, 30 Dec 2026)
	kommoo: 'UU', // the owner, 30 Dec 2026

	/*
	 * And back down again, by the owner's call, after they had been played with:
	 * Latios, Galarian Zapdos and Hawlucha (its Mega with it - a Mega belongs in
	 * the same tier as what it Mega Evolves from, or the tier below it is the
	 * tier the Mega really plays in).
	 */
	latios: 'UU', // the owner, 30 Sep 2026
	absolmega: 'NU', // the owner, 30 Dec 2026
	raichumegax: 'UUBL', // the owner, 30 Dec 2026
	dugtrio: 'OU', // the owner, 30 Dec 2026
	meloettapirouette: 'NU', // with the Reveal Glass, as Meloetta (both to RU in February, the owner)
	ceruledge: 'UUBL', // the owner, 30 Dec 2026 (OU for a few hours in the tier shift)
	// Archaludon: Uber in the ninth generation's own tiers, brought back to UU by the owner's call,
	// then up to OU (29 Sep 2026).
	archaludon: 'OU',
	// Regieleki: Uber for its Speed and Transistor; the owner brought it straight to OU.
	regieleki: 'OU',
	zapdosgalar: 'UU',
	hawlucha: 'UU',
	hawluchamega: 'UU',

	// Melmetal: banned to Ubers at the owner's call, then unbanned to OU (29 Sep 2026).
	melmetal: 'UUber', // tier shift, 30 Dec 2026

	// Urshifu, both styles: banned to Ubers at the owner's call. Rapid Strike (the
	// Water one) unbanned to OU on 29 Sep 2026; Single Strike stays Uber.
	urshifu: 'UUber', // tier shift, 30 Dec 2026
	urshifurapidstrike: 'UUber', // tier shift, 30 Dec 2026

	// Reckless Brave Bird and Double-Edge on 110 Speed, and now Hustle Up and
	// U-turn beside them.
	dodrio: 'PU',
	// Quiver Dance and Sleep Powder already made it ZU's best sweeper; Earth
	// Power, Sludge Bomb and Solar Nectar remove what used to wall it.
	lilligant: 'PU',

	// The owner's confirmed second tier review (29 Sep 2026, on paper).
	hatterene: 'OU', // tier shift, 30 Dec 2026
	latias: 'UU', // the owner, 30 Sep 2026
	donphan: 'RU',
	swampert: 'UU', // with Regenerator, by eye for now (30 Dec 2026)
	// The owner, 28 Oct 2026, with Harvest Lantern: every size.
	gourgeist: 'NU',
	gourgeistsmall: 'NU',
	gourgeistlarge: 'NU',
	gourgeistsuper: 'NU',
	alakazam: 'UU',
	gengar: 'UU', // OU for a few hours on 30 Dec 2026, back on a player's feedback (the owner)
	regidrago: 'RUBL',
	reuniclus: 'RU',
	milotic: 'NU',
	grimmsnarl: 'UUBL', // the owner, 30 Dec 2026
	pawmot: 'RU', // tier shift, 30 Dec 2026
	kingdra: 'PU',
	venomoth: 'PU',
	bellossom: 'PU',
	lapras: 'PU',
	banette: 'NU', // tier shift, 30 Dec 2026
	granbull: 'NU', // tier shift, 30 Dec 2026
	venusaur: 'PU',

	// The owner's confirmed RU tier simulation (29 Sep 2026, 1,617 bot games), then the
	// owner's rule: an RU sim moves a Pokemon one step (overperformers to UU, lower tiers to
	// RU, underperformers to NU) - the teams only met RU-level opponents. Mega Delphox is
	// the owner's exception and goes to OU.
	delphoxmega: 'OU',
	scovillainmega: 'UU',
	golisopodmega: 'UU',
	sharpedo: 'NU',
	articunogalar: 'NU',
	slurpuff: 'NU',
	drednaw: 'NU',

	// The owner's calls, 30 Sep 2026: unbanned to OU, and OU Pokemon dropped to UU.
	lucariomega: 'UUber', // tier shift, 30 Dec 2026
	shayminsky: 'UUber', // tier shift, 30 Dec 2026
	palafin: 'UUber', // tier shift, 30 Dec 2026
	palafinhero: 'UUber', // tier shift, 30 Dec 2026
	ogerponhearthflame: 'UUber', // tier shift, 30 Dec 2026
	kangaskhanmega: 'UUber', // tier shift, 30 Dec 2026
	darmanitangalar: 'UUber', // tier shift, 30 Dec 2026
	darmanitangalarzen: 'UUber', // tier shift, 30 Dec 2026
	alakazammega: 'OU',
	landorus: 'UUber', // tier shift, 30 Dec 2026
	espathra: 'UUber', // tier shift, 30 Dec 2026
	slowkinggalar: 'OU', // tier shift, 30 Dec 2026
	zapdos: 'OU', // tier shift, 30 Dec 2026
	tyranitarmega: 'OU', // tier shift, 30 Dec 2026
	tornadustherian: 'OU', // tier shift, 30 Dec 2026
	rillaboom: 'OU', // tier shift, 30 Dec 2026
	moltres: 'OU', // tier shift, 30 Dec 2026

	// The owner's calls, 30 Sep 2026: unbanned to OU, and OU Pokemon dropped to UU.
	froslassmega: 'UU',
	porygonz: 'UU',
	scizormega: 'OU', // tier shift, 30 Dec 2026
	latiasmega: 'OU', // tier shift, 30 Dec 2026
	swampertmega: 'RU',

	// The owner's calls, 30 Sep 2026: unbanned to OU, and OU Pokemon dropped to UU.
	staraptormega: 'UU',

	// The owner's calls, 30 Sep 2026: unbanned to OU, and OU Pokemon dropped to UU.
	weezinggalar: 'UU',

	// The owner's calls, 30 Sep 2026: unbanned to OU, and OU Pokemon dropped to UU.
	darkrai: 'UUber', // tier shift, 30 Dec 2026
	darkraimega: 'UUber', // tier shift, 30 Dec 2026
	spectrier: 'UUber', // tier shift, 30 Dec 2026
	gougingfire: 'UUber', // tier shift, 30 Dec 2026

	// The owner's calls, 30 Sep 2026: unbanned to OU, and OU Pokemon dropped to UU.
	annihilape: 'UUber', // tier shift, 30 Dec 2026

	// The owner's calls, 30 Sep 2026: unbanned to OU, and OU Pokemon dropped to UU.
	whimsicott: 'OU', // the owner, 30 Dec 2026

	// Nuzleaf was UU for its Broken Pact (15 Oct 2026). With the item banned under Ubers it is an NFE again (the owner, 30 Dec 2026).

	/*
	 * The tier shift of 30 Dec 2026 (the owner): UUber holds what was unbanned from Ubers to OU, the
	 * Season 2 draft bans, and the Ubers that are weak there. Shedinja and Terapagos are only Uber for
	 * what Terastallization does for them, and no tier under Ubers has it any more.
	 */
	kyurem: 'UUber',
	kingambit: 'UUber',
	gholdengo: 'OU', // back in OU the same day (the owner); still banned from the draft
	arceusbug: 'UUber',
	arceuselectric: 'UUber',
	arceusfighting: 'UUber',
	arceusfire: 'UUber',
	arceusflying: 'UUber',
	arceusgrass: 'UUber',
	arceusice: 'UUber',
	arceuspsychic: 'UUber',
	arceusrock: 'UUber',
	deoxysattack: 'UUber',
	kyuremblack: 'UUber',
	kyuremwhite: 'UUber',
	zekrom: 'UUber',
	naganadel: 'UUber',
	dracovish: 'UUber',
	baxcalibur: 'UUber',
	ironbundle: 'UUber',
	blastoisemega: 'UUber',
	zeraora: 'OU',
	zarude: 'UU', // traded places with Meowscarada (the owner, 30 Dec 2026)

	// Raised by eye in the same shift: buffed here and never moved up for it, or better off with the bans in OU.
	clefable: 'UU', // the same
	excadrill: 'OU',
	volcanion: 'UU',
	ursaluna: 'OU', // the same: Guts under Trick Room
	mamoswine: 'UU',
	azumarill: 'UU',
	togekiss: 'UU',
	entei: 'UU',
	mimikyu: 'UU',
	ampharosmega: 'UU',
	barbaraclemega: 'UU',
	raichumegay: 'UUber', // the owner, 30 Dec 2026
	cetitan: 'RU',
	pangoro: 'RU',
	lucario: 'RU',
	raikou: 'RU',
	goodra: 'RU',
	rhyperior: 'RU',
	arcanine: 'NU',
	florges: 'NU',
	snorlax: 'NU',
	hoopa: 'NU',
	tentacruel: 'NU',
	ninetalesalola: 'NU',
	emboar: 'PU',
	electrodehisui: 'PU',
	jolteon: 'RU', // the owner, 30 Dec 2026
	dewgong: 'PU',
	beheeyem: 'PU',
	farigiraf: 'PU',
	ampharos: 'PU',
	froslass: 'PU',
	stunfisk: 'PU',
	liepard: 'PU',
	sableye: 'PU',
	honchkrow: 'PU',
};

/**
 * Put the decisions into the tier tables.
 *
 * `natDexTier` always, and `tier` as well wherever the Pokemon exists. The
 * first is what a plain ninth-generation format reads and the second is what
 * National Dex reads, and the RP tiers are built on National Dex - so the one
 * that matters here is the second. They are kept in step rather than allowed to
 * drift, because two numbers describing one Pokemon is how it ends up legal in
 * one place and not its mirror; the one exception is a Pokemon that is not in
 * this generation at all, and the note below says why.
 */
exports.applyTiers = (FormatsData, Pokedex, log = () => {}) => {
	const applied = {};
	for (const [id, tier] of Object.entries(TIERS)) {
		if (!LADDER.includes(tier)) {
			log(`${id} is set to "${tier}", which is not a tier - skipped`);
			continue;
		}

		/*
		 * A forme often has no tier row of its own and inherits its base form's.
		 *
		 * Greninja-Bond is the case that matters: it is a separate Pokemon you
		 * can put on a team, and it had no row, so re-tiering it silently did
		 * nothing and it went on being UUBL like ordinary Greninja. Giving it a
		 * row of its own is the whole point - the two are not the same Pokemon
		 * any more, one of them turns into Ash-Greninja.
		 *
		 * Only for something that actually exists, so a typo in the table above
		 * is a warning rather than a row for a Pokemon nobody has heard of.
		 */
		let data = FormatsData[id];
		if (!data) {
			if (!Pokedex || !Pokedex[id]) {
				log(`${id} is not a Pokemon, so it cannot be re-tiered`);
				continue;
			}
			data = FormatsData[id] = {};
		}

		/*
		 * A Pokemon that is not in this generation keeps its Illegal.
		 *
		 * `tier` is what a plain ninth-generation format reads and `natDexTier`
		 * is what National Dex reads, and Shedinja is the case that separates
		 * them: it is not in Scarlet and Violet at all, so its ninth-generation
		 * tier is Illegal and that is the true answer there. Writing Uber over
		 * it would say this server had added a Pokemon to SV that it has not -
		 * harmless to the validator, which refuses it on `isNonstandard: 'Past'`
		 * anyway, and not harmless in the builder, which labels from the tier
		 * and would call it Uber in a format it cannot be picked in.
		 *
		 * So the decision lands where the decision applies. RP reads the second
		 * one.
		 */
		if (data.tier !== 'Illegal') data.tier = tier;
		// National Dex stops at RU, so a tier below it only moves the SV list.
		const belowRU = LADDER.indexOf(tier) > LADDER.indexOf('RU');
		// ...and a Pokemon that is not in SV (Sharpedo, Slurpuff) has no SV list to
		// move: the RP ladders would fall back to its old Gen 8 tier. rpLowTier is
		// read first by lowTierOf() (config/custom-formats.js) and the tier sim.
		// RU itself too: Mega Swampert set to RU fell back to its Gen 7 OU.
		if (LADDER.indexOf(tier) >= LADDER.indexOf('RU') && data.tier === 'Illegal') data.rpLowTier = tier;
		// A tier below RU with a National Dex tier above it (Swampert was UU there) would still be read as
		// that higher tier by the RP ladders, which check National Dex first: cap it at RU.
		const ndAbove = LADDER.indexOf(data.natDexTier) >= 0 && LADDER.indexOf(data.natDexTier) < LADDER.indexOf('RU');
		data.natDexTier = belowRU ? (ndAbove ? 'RU' : (data.natDexTier || 'RU')) : tier;
		applied[id] = tier;
	}
	return applied;
};

exports.TIERS = TIERS;
exports.LADDER = LADDER;
