'use strict';
/**
 * Pokemon Champions' first balance update (announced 17-18 Nov 2026, live in the game on 2 Dec 2026),
 * brought to RP by the owner on 18 Nov 2026: "add the new regulation update buffs without the
 * nerfs/downsides". The official Champions formats get it from Showdown when Showdown does.
 *
 *   Moves      Screech, Steel Wing, Metal Sound and Frost Breath: 100% accuracy.
 *              Rock Slide: 95% accuracy. Champions also cut its flinch chance to 20%; RP keeps 30%
 *              (the owner: "like rockslide 95 accuracy without nerfing flinch").
 *   Abilities  Flash Fire: the Fire boost lasts through Mega Evolution.
 *              Stalwart: also hits through Substitute (it already ignored redirection).
 *   Learners   LEARNS below, exactly the update's list; balance-patch-1.js buildBuffs hands them out.
 *
 * Regulation M-D (Champions v1.3.0, live 2 Dec 2026), owner the same day: "add buffs" (its buffs, not
 * its nerfs: Dondozo and the Rock Slide flinch stay as they are here).
 *   Abilities  Toxic Boost: 2x physical power while poisoned (was 1.5x), and bad poison stays at its first
 *              turn's 1/16 instead of growing (the owner, 2 Dec 2026).
 *              Special Order (new): +1 Sp. Atk on entry. It is Mega Tatsugiri's ability, replacing
 *              Commander, which does nothing in singles. Mega Heatran's Water Compaction is the same as
 *              the owner's 26 Nov call (unnerfs.js).
 *
 * Every other Champions buff since launch, owner 6 Dec 2026: "add the MD buffs ... to rp format and champions",
 * "any buffs u missed during champion era as well" (Showdown 7aa073fb's Champions data against plain Gen 9;
 * its nerfs left out: Astral Barrage, Bloodmoon, Bolt Beak, Fishious Rend, Make It Rain, Dire Claw, Iron Head,
 * Moonblast, Freeze-Dry, Salt Cure, Obliteryx).
 *   Moves      the power and accuracy in MOVES below; Crush Claw, Dire Claw, Dragon Claw, Metal Claw and Shadow
 *              Claw are slicing (Sharpness), Double Shock a punch (Iron Fist); Toxic Thread lowers Speed by 2.
 *              Burn Up and Power Shift are legal again ('+move:', config/custom-formats.js), as in Champions.
 *   Abilities  Flash Fire: the boost stays for as long as the Pokemon is in, whatever happens to the ability.
 *              Run Away: nothing traps it (Champions has no running from wild battles, so it escapes trainers).
 *   Learners   every move a Champions Pokemon learns there and couldn't here (ERA_LEARNS below): Porygon-Z's
 *              Volt Switch and Self-Destruct, Terrakion's Head Smash and the rest.
 *
 * The RP Draft stays on its frozen season data (velvet-draft-s1).
 */

const ACCURACY = { screech: 100, steelwing: 100, metalsound: 100, frostbreath: 100, rockslide: 95, crabhammer: 95, syrupbomb: 90, geargrind: 90 };
const POWER = {
	anchorshot: 90, appleacid: 90, beakblast: 120, bonerush: 30, dragonhammer: 100, firelash: 90, firstimpression: 100,
	geargrind: 60, gravapple: 90, hyperdrill: 120, infernalparade: 65, meteorassault: 170, mountaingale: 120, nightdaze: 90,
	psyshieldbash: 90, revelationdance: 100, slash: 80, snipeshot: 85, spiritshackle: 90, tripledive: 35, tropkick: 85,
};
const FLAGS = { crushclaw: 'slicing', direclaw: 'slicing', dragonclaw: 'slicing', metalclaw: 'slicing', shadowclaw: 'slicing', doubleshock: 'punch' };
/** Unobtainable in Scarlet and Violet, back in Champions: legal in RP ('+move:', config/custom-formats.js). */
exports.UNBANNED = ['burnup', 'powershift'];

exports.moves = (data) => {
	for (const [id, accuracy] of Object.entries(ACCURACY)) {
		if (data[id]) data[id] = { ...data[id], accuracy };
	}
	for (const [id, basePower] of Object.entries(POWER)) {
		if (data[id]) data[id] = { ...data[id], basePower };
	}
	for (const [id, flag] of Object.entries(FLAGS)) {
		if (data[id]) data[id] = { ...data[id], flags: { ...data[id].flags, [flag]: 1 } };
	}
	if (data.toxicthread) {
		data.toxicthread = { ...data.toxicthread, boosts: { spe: -2 }, shortDesc: "Lowers the target's Speed by 2 and poisons it.", desc: "Lowers the target's Speed by 2 stages and poisons it." };
	}
	return data;
};

exports.abilities = (data) => {
	if (data.toxicboost) {
		data.toxicboost = {
			...data.toxicboost,
			onBasePower(basePower, attacker, defender, move) {
				if ((attacker.status === 'psn' || attacker.status === 'tox') && move.category === 'Physical') {
					return this.chainModify(2);
				}
			},
			// Badly poisoned: the first turn's 1/16 every turn, never more.
			onDamage(damage, target, source, effect) {
				if (effect && effect.id === 'tox') return this.clampIntRange(target.baseMaxhp / 16, 1);
			},
			shortDesc: "While poisoned, physical attacks have 2x power. Bad poison doesn't worsen.",
			desc: "While this Pokemon is poisoned, the power of its physical attacks is doubled. If it is badly poisoned, it loses 1/16 of its maximum HP each turn, as on the first turn, instead of more each turn.",
		};
	}
	data.specialorder = {
		onStart(pokemon) {
			this.boost({ spa: 1 }, pokemon);
		},
		flags: {},
		name: "Special Order",
		rating: 4,
		num: 320,
		shortDesc: "On switch-in or Mega Evolution, this Pokemon's Sp. Atk is raised by 1 stage.",
		desc: "On switch-in, or when it Mega Evolves, this Pokemon's Special Attack is raised by 1 stage.",
	};
	if (data.flashfire) {
		const flashfire = data.flashfire;
		// As in Champions now (Showdown 412331b9): once lit, the boost lasts until the Pokemon leaves the field,
		// through Mega Evolution, a lost or suppressed ability, anything.
		const boost = function (/** @type {number} */ stat, /** @type {any} */ attacker, /** @type {any} */ defender, /** @type {any} */ move) {
			if (move.type === 'Fire') {
				this.debug('Flash Fire boost');
				return this.chainModify(1.5);
			}
		};
		data.flashfire = {
			...flashfire,
			onEnd: undefined,
			condition: {
				...flashfire.condition,
				onModifyAtk: boost,
				onModifySpA: boost,
			},
			shortDesc: "This Pokemon's Fire attacks do 1.5x damage if hit by one Fire move; Fire immunity. The boost lasts while it stays in.",
			desc: "This Pokemon is immune to Fire-type moves. The first time it is hit by a Fire-type move, its attacking stat is multiplied by 1.5 while using a Fire-type attack, for as long as it stays in, even if it Mega Evolves or loses this Ability. If this Pokemon is frozen, it cannot be defrosted by Fire-type attacks.",
		};
	}
	if (data.runaway) {
		data.runaway = {
			...data.runaway,
			onTrapPokemonPriority: -10,
			onTrapPokemon(/** @type {any} */ pokemon) {
				pokemon.trapped = false;
			},
			onMaybeTrapPokemonPriority: -10,
			onMaybeTrapPokemon(/** @type {any} */ pokemon) {
				pokemon.maybeTrapped = false;
			},
			rating: 2,
			shortDesc: "This Pokemon can always switch out or flee; nothing traps it.",
			desc: "This Pokemon can always switch out, and can always flee from a wild battle: no move or Ability can trap it.",
		};
	}
	if (data.stalwart) {
		const stalwart = data.stalwart;
		data.stalwart = {
			...stalwart,
			onModifyMove(move, pokemon, target) {
				if (stalwart.onModifyMove) stalwart.onModifyMove.call(this, move, pokemon, target);
				// Through Substitute only: not through screens, as Infiltrator would be.
				move.flags = { ...move.flags, bypasssub: 1 };
			},
			shortDesc: "This Pokemon's moves ignore redirection and the target's Substitute.",
			desc: "This Pokemon's moves cannot be redirected to a different target by any effect, and they hit the target through its Substitute.",
		};
	}
	return data;
};

/** Mega Tatsugiri: Special Order, as in Regulation M-D. */
const SPECIES_ABILITIES = {
	tatsugiricurlymega: { 0: 'Special Order' },
	tatsugiridroopymega: { 0: 'Special Order' },
	tatsugiristretchymega: { 0: 'Special Order' },
};

exports.pokedex = (data) => {
	for (const [id, abilities] of Object.entries(SPECIES_ABILITIES)) {
		if (data[id]) data[id] = { ...data[id], abilities: { ...abilities } };
	}
	return data;
};

/** Who learns what, exactly as the update lists it. */
exports.LEARNS = {
	psychup: [
		'alakazam', 'starmie', 'mrmime', 'mawile', 'altaria', 'castform', 'absol', 'roserade', 'weavile',
		'rotom', 'rotomheat', 'rotomwash', 'rotomfrost', 'rotomfan', 'rotommow',
		'liepard', 'musharna', 'audino', 'cofagrigus', 'slurpuff', 'drampa', 'annihilape',
	],
	slackoff: ['emboar'],
	roost: ['beedrill', 'hydreigon'],
	tailwind: ['emolga'],
	wonderroom: ['umbreon'],
	playrough: ['vaporeon', 'jolteon', 'flareon', 'espeon', 'umbreon', 'leafeon', 'glaceon'],
};

/** The rest of the Champions era (6 Dec 2026): what each Pokemon learns in Champions and couldn't learn here. */
const ERA_LEARNS = {
	acidspray: ['scolipede'],
	aerialace: ['pinsir', 'sirfetchd'],
	agility: ['medicham', 'golisopod'],
	airslash: ['clefable', 'hawlucha'],
	alluringvoice: ['floetteeternal'],
	ancientpower: ['starmie', 'garbodor', 'goodrahisui', 'avalugghisui', 'kleavor'],
	aquacutter: ['barbaracle'],
	aquajet: ['starmie'],
	aquaring: ['swampert'],
	assurance: ['ariados', 'gliscor', 'zoroarkhisui'],
	batonpass: ['floetteeternal'],
	belch: ['simisage', 'simipour'],
	bite: ['liepard', 'perrserker'],
	blazekick: ['medicham', 'staraptor', 'simisear', 'talonflame'],
	bodyslam: ['drampa'],
	boomburst: ['chimecho'],
	bounce: ['zoroarkhisui'],
	brickbreak: ['staraptor'],
	brutalswing: ['machamp', 'feraligatr', 'pangoro'],
	bugbuzz: ['beedrill'],
	bulkup: ['starmie', 'staraptor', 'perrserker'],
	burningjealousy: ['camerupt'],
	burnup: ['arcaninehisui', 'skeledirge', 'armarouge', 'ceruledge'],
	chargebeam: ['starmie'],
	charm: ['mawile', 'roserade', 'musharna', 'floetteeternal'],
	chillingwater: ['starmie', 'sharpedo', 'castform', 'audino', 'vanilluxe', 'floetteeternal', 'barbaracle', 'aurorus', 'golisopod', 'grapploct', 'mrrime'],
	circlethrow: ['pinsir', 'heracross'],
	closecombat: ['barbaracle'],
	coaching: ['medicham'],
	comeuppance: ['pangoro'],
	confuseray: ['absol', 'porygonz', 'cofagrigus', 'runerigus'],
	cottonguard: ['lopunny'],
	crosspoison: ['beedrill'],
	crunch: ['furfrou'],
	dazzlinggleam: ['raichu', 'raichualola', 'meganium'],
	detect: ['pinsir', 'pangoro'],
	doubleedge: ['watchog', 'furfrou'],
	doublehit: ['beedrill', 'scolipede', 'aegislash', 'malamar', 'barbaracle', 'golisopod', 'falinks', 'scovillain'],
	doubleteam: ['thievul'],
	dragoncheer: ['tyrantrum', 'drampa'],
	dragonrush: ['gyarados', 'sceptile'],
	drainingkiss: ['lopunny', 'floetteeternal'],
	drainpunch: ['raichu', 'machamp'],
	dualwingbeat: ['beedrill', 'pidgeot'],
	dynamicpunch: ['lopunny', 'scrafty', 'garganacl'],
	earthpower: ['drampa'],
	endure: ['watchog', 'furfrou'],
	fakeout: ['zangoose'],
	featherdance: ['corviknight', 'sirfetchd'],
	firefang: ['liepard', 'furfrou'],
	firespin: ['scovillain'],
	firstimpression: ['kecleon', 'thievul'],
	fissure: ['krookodile', 'diggersby'],
	flareblitz: ['scovillain'],
	flashcannon: ['chimecho'],
	flipturn: ['simipour', 'greninja'],
	focusblast: ['staraptor'],
	focusenergy: ['emboar', 'mabosstiff'],
	frostbreath: ['mrrime', 'baxcalibur'],
	futuresight: ['klefki'],
	gigadrain: ['cofagrigus', 'goodra', 'runerigus'],
	gigaimpact: ['ceruledge'],
	grassyglide: ['florges'],
	growth: ['chesnaught'],
	gunkshot: ['scolipede', 'golisopod'],
	hardpress: ['pinsir'],
	haze: ['mrrime'],
	headlongrush: ['golurk', 'pangoro'],
	headsmash: ['terrakion'],
	hornleech: ['virizion'],
	hyperbeam: ['floetteeternal', 'armarouge'],
	hypnosis: ['grumpig', 'aromatisse', 'gourgeist'],
	icefang: ['liepard', 'furfrou'],
	icehammer: ['abomasnow'],
	icespinner: ['starmie', 'vanilluxe', 'aurorus', 'mrrime'],
	iciclespear: ['crabominable'],
	ironhead: ['blastoise', 'krookodile', 'golurk'],
	irontail: ['arcaninehisui', 'taurospaldeacombat', 'taurospaldeablaze', 'taurospaldeaaqua', 'dondozo'],
	leafblade: ['meganium'],
	leechlife: ['scolipede'],
	lightscreen: ['floetteeternal'],
	liquidation: ['starmie'],
	lunge: ['beedrill', 'pinsir', 'squawkabilly'],
	machpunch: ['lopunny', 'crabominable', 'grapploct'],
	megahorn: ['taurospaldeacombat', 'taurospaldeablaze', 'taurospaldeaaqua', 'excadrill', 'gogoat'],
	megakick: ['typhlosionhisui', 'zoroarkhisui'],
	metalburst: ['registeel'],
	metalsound: ['chimecho', 'porygonz'],
	meteorbeam: ['rampardos'],
	mirrorcoat: ['regice'],
	morningsun: ['heliolisk'],
	muddywater: ['eelektross'],
	mudshot: ['feraligatr', 'watchog', 'garbodor'],
	mysticalfire: ['typhlosionhisui'],
	nastyplot: ['froslass'],
	nightslash: ['sableye', 'golisopod', 'mimikyu'],
	paraboliccharge: ['ampharos', 'toxtricitylowkey'],
	payback: ['zoroarkhisui'],
	phantomforce: ['absol', 'froslass'],
	pinmissile: ['gliscor'],
	poisonfang: ['eelektross'],
	poisonjab: ['garbodor', 'malamar', 'dragalge'],
	pollenpuff: ['beedrill', 'meganium', 'floetteeternal'],
	poltergeist: ['aegislash'],
	pounce: ['beedrill', 'manectric', 'lopunny', 'scolipede', 'emolga', 'heliolisk', 'golisopod'],
	powerwhip: ['seviper', 'kecleon', 'gliscor'],
	psychicfangs: ['liepard', 'eelektross', 'furfrou'],
	psyshock: ['runerigus'],
	risingvoltage: ['ampharos', 'eelektross'],
	roar: ['thievul'],
	rockclimb: ['nidoqueen', 'nidoking', 'golduck', 'mankey', 'primeape', 'poliwrath', 'machop', 'machoke', 'cubone', 'marowak', 'hitmonlee', 'hitmonchan', 'chansey', 'blissey', 'electabuzz', 'electivire', 'magmar', 'magmortar', 'omastar', 'kabutops', 'munchlax', 'mewtwo', 'mew', 'granbull', 'ursaring', 'raikou', 'entei', 'suicune', 'ludicolo', 'vigoroth', 'slaking', 'exploud', 'makuhita', 'hariyama', 'groudon', 'turtwig', 'grotle', 'chimchar', 'monferno', 'cranidos', 'drapion', 'croagunk', 'giratina', 'darkrai', 'arceus'],
	round: ['arcaninehisui', 'taurospaldeacombat', 'taurospaldeablaze', 'taurospaldeaaqua', 'zoroarkhisui'],
	safeguard: ['starmie', 'espeon', 'sableye', 'regieleki', 'regidrago'],
	scaleshot: ['seviper', 'kecleon'],
	scorchingsands: ['houndoom', 'emboar', 'simisear', 'pyroar'],
	screech: ['beedrill', 'chimecho', 'tinkaton'],
	seedbomb: ['falinks', 'squawkabilly'],
	selfdestruct: ['starmie', 'chimecho', 'porygonz', 'cofagrigus', 'gourgeist', 'runerigus'],
	shadowpunch: ['sableye', 'banette', 'metagross', 'cofagrigus', 'trevenant', 'runerigus', 'gholdengo'],
	shadowsneak: ['absol'],
	shedtail: ['heliolisk'],
	sheercold: ['mrrime'],
	sing: ['indeedeef'],
	skillswap: ['floetteeternal'],
	skittersmack: ['beedrill', 'swalot', 'greninja'],
	skyattack: ['talonflame'],
	slash: ['banette', 'salamence', 'sirfetchd'],
	sludgebomb: ['swampert'],
	sludgewave: ['venusaur'],
	snore: ['arcaninehisui', 'taurospaldeacombat', 'taurospaldeablaze', 'taurospaldeaaqua', 'zoroarkhisui'],
	snowscape: ['castform', 'aurorus', 'mrrime'],
	solarblade: ['emboar', 'simisage'],
	spikes: ['perrserker'],
	steelroller: ['forretress', 'bastiodon', 'chesnaught'],
	storedpower: ['floetteeternal'],
	stormthrow: ['machamp', 'emboar', 'grapploct', 'annihilape'],
	stuffcheeks: ['simisage', 'simisear', 'simipour'],
	supercellslam: ['manectric'],
	superpower: ['samurotthisui'],
	surf: ['gholdengo'],
	swagger: ['scovillain', 'houndstone'],
	swordsdance: ['lopunny'],
	thunderfang: ['liepard', 'furfrou', 'scovillain'],
	thunderwave: ['perrserker'],
	torment: ['annihilape'],
	toxicspikes: ['victreebel', 'slowbrogalar', 'grafaiai'],
	trailblaze: ['farfetchd', 'manectric', 'absol', 'roserade', 'lopunny', 'watchog', 'liepard', 'scolipede', 'diggersby', 'floetteeternal', 'furfrou', 'heliolisk', 'thievul'],
	triattack: ['drampa'],
	trick: ['floetteeternal'],
	tripleaxel: ['tatsugiri'],
	uproar: ['taurospaldeacombat', 'taurospaldeablaze', 'taurospaldeaaqua', 'zoroarkhisui'],
	uturn: ['golisopod'],
	voltswitch: ['porygonz'],
	waterfall: ['eelektross', 'barbaracle'],
	wavecrash: ['swampert'],
	whirlwind: ['dragonite', 'talonflame', 'vivillon', 'drampa'],
	wish: ['latios', 'meowstic', 'indeedee', 'indeedeef'],
	woodhammer: ['tinkaton'],
	zapcannon: ['toxtricity'],
	zenheadbutt: ['starmie', 'banette', 'aegislash', 'malamar', 'houndstone'],
};
for (const [move, ids] of Object.entries(ERA_LEARNS)) {
	exports.LEARNS[move] = [...new Set([...(exports.LEARNS[move] || []), ...ids])];
}

exports.CHANGED_MOVES = [...new Set([...Object.keys(ACCURACY), ...Object.keys(POWER), ...Object.keys(FLAGS), 'toxicthread'])];
exports.CHANGED_ABILITIES = ['flashfire', 'stalwart', 'toxicboost', 'runaway'];
exports.NEW_ABILITIES = ['specialorder'];
exports.CHANGED_SPECIES = Object.keys(SPECIES_ABILITIES);
