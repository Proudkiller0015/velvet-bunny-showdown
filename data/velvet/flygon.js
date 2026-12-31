'use strict';
/**
 * Mega Flygon X (v.2's design, sent in by the owner, 31 Dec 2026) and Mega Flygon Y (the owner's).
 *
 *   Flygon-Mega-X   Ground/Dragon, 80 / 180 / 110 / 60 / 80 / 110 (Flygon's 520 + 100), Arena Trap
 *   Flygon-Mega-Y   Bug/Dragon, 80 / 129 / 60 / 165 / 60 / 126 (also + 100), Desert Song: Tinted Lens,
 *                   its Ground moves get STAB although it is no Ground type ("so triple stab"), and its
 *                   Normal moves become Ground at 1.1x power
 *
 * X's pictures are the designer's own. Insurgence's Mega Flygon is another one, "Flygon-Mega".
 *
 * The owner wants Desert Song's Boomburst as strong as it is, and Y in OU once it is out.
 * Y WAITS FOR ITS SPRITE (the owner: "add it in the files with the ability, once we have a sprite we
 * add it in"). Until then it is in no list and its stone does not exist. To let it out: `ready: true`
 * below, and in client/js/velvet-data.js its pictures in ART and its row in SPECIES, both like X's.
 */

const ABILITY = 'Desert Song';
const DESIGNS = [
	{
		id: 'flygonmegax', name: 'Flygon-Mega-X', forme: 'Mega-X', stone: 'Flygonite X', stoneId: 'flygonitex', num: 3027, ready: true,
		types: ['Ground', 'Dragon'], ability: 'Arena Trap',
		baseStats: { hp: 80, atk: 180, def: 110, spa: 60, spd: 80, spe: 110 },
		// The owner, 31 Dec 2026: OU "for a bit", and the same evening "ban mega flygon to uber, way too strong for even UUber".
		tier: 'Uber', text: 'ability Arena Trap',
	},
	{
		id: 'flygonmegay', name: 'Flygon-Mega-Y', forme: 'Mega-Y', stone: 'Flygonite Y', stoneId: 'flygonitey', num: 3028,
		ready: typeof process !== 'undefined' && !!process.env && process.env.FLYGON_Y === '1', // for its test (the calculator has no process)
		types: ['Bug', 'Dragon'], ability: ABILITY,
		baseStats: { hp: 80, atk: 129, def: 60, spa: 165, spd: 60, spe: 126 },
		tier: 'OU', text: "ability Desert Song (resisted moves deal double damage, Ground moves get STAB, and Normal moves become Ground at 1.1x power)",
	},
];
const FORMES = DESIGNS.filter(f => f.ready);

exports.pokedex = (data) => {
	const base = data.flygon;
	if (!base) return data;
	base.otherFormes = [...(base.otherFormes || [])];
	base.formeOrder = [...(base.formeOrder || ['Flygon'])];
	for (const f of FORMES) {
		data[f.id] = {
			num: base.num, name: f.name, baseSpecies: 'Flygon', forme: f.forme,
			types: f.types, baseStats: f.baseStats, abilities: { 0: f.ability },
			heightm: base.heightm, weightkg: base.weightkg, color: base.color, eggGroups: base.eggGroups,
			requiredItem: f.stone,
			// The Megas' generation, so they are legal wherever Megas are (Gen 6 on).
			gen: 7,
		};
		if (!base.otherFormes.includes(f.name)) base.otherFormes.push(f.name);
		if (!base.formeOrder.includes(f.name)) base.formeOrder.push(f.name);
	}
	return data;
};

exports.formatsData = (data) => {
	for (const f of FORMES) data[f.id] = { tier: f.tier, natDexTier: f.tier };
	return data;
};

exports.items = (data) => {
	const stone = data.abomasite;
	if (!stone) return data;
	for (const f of FORMES) {
		const like = f.forme === 'Mega-Y' ? data.garchompitez : data.garchompite;
		data[f.stoneId] = {
			...stone,
			name: f.stone, num: f.num, gen: 7, spritenum: (like || stone).spritenum,
			megaStone: { Flygon: f.name }, itemUser: ['Flygon'],
			// Not 'Past', or the National Dex RP ladders refuse it (see halloween.js).
			isNonstandard: null,
			desc: `If held by a Flygon, this item allows it to Mega Evolve in battle: ${f.types.join('/')}, ${Object.values(f.baseStats).join('/')}, ${f.text}.`,
			shortDesc: 'If held by a Flygon, this item allows it to Mega Evolve in battle.',
		};
	}
	return data;
};

exports.abilities = (data) => {
	if (!FORMES.some(f => f.ability === ABILITY)) return data;
	data.desertsong = {
		name: ABILITY, num: -324, gen: 9, rating: 4.5,
		// Normal moves become Ground at 1.1 (Pixilate and its kind have 1.2).
		onModifyTypePriority: -1,
		onModifyType(move, pokemon) {
			const own = ['judgment', 'multiattack', 'naturalgift', 'revelationdance', 'technoblast', 'terrainpulse', 'weatherball'];
			if (move.type !== 'Normal' || move.category === 'Status' || own.includes(move.id)) return;
			if ((move.isZ && move.category !== 'Status') || (move.name === 'Tera Blast' && pokemon.terastallized)) return;
			move.type = 'Ground';
			move.typeChangerBoosted = this.effect;
		},
		onBasePowerPriority: 23,
		onBasePower(basePower, pokemon, target, move) {
			if (move.typeChangerBoosted === this.effect) return this.chainModify([4506, 4096]);
		},
		onModifyMove(move) {
			if (move.type === 'Ground' && move.category !== 'Status') move.forceSTAB = true;
		},
		// Tinted Lens.
		onModifyDamage(damage, source, target, move) {
			if (target.getMoveHitData(move).typeMod < 0) return this.chainModify(2);
		},
		flags: {},
		desc: "This Pokemon's attacks that are not very effective on a target deal double damage, its Ground-type attacks get the same-type attack bonus even if it is not a Ground type, and its Normal-type attacks become Ground type with 1.1x power.",
		shortDesc: "Resisted attacks: 2x damage. Ground attacks: STAB. Normal attacks: Ground type, 1.1x power.",
	};
	return data;
};

exports.FORMES = FORMES;
exports.ITEM_IDS = FORMES.map(f => f.stoneId);
exports.ABILITY_IDS = FORMES.some(f => f.ability === ABILITY) ? ['desertsong'] : [];
