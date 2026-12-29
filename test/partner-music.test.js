'use strict';
/**
 * The fan games' battle music (data/velvet/partner.js MUSIC, client/js/velvet-data.js): every format of the
 * Fangames section finds music, the choice is one for the battle whoever hears it, the player's own pick
 * goes first, what is taken out of the index is played and listed no more, and nothing is fetched for
 * anyone else. The client's own code is run here. Then the credits page's entries.
 *
 *   node test/partner-music.test.js
 *
 * The index and the tracks are a repository of their own (velvet-bunny-music): the one beside this project,
 * or VELVET_MUSIC_DIR, and with neither the published one, asked over the net.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
let n = 0;
const ok = (cond, what) => { assert.ok(cond, what); n++; };
const same = (a, b, what) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), what); n++; };

const AT = /Config\.velvetMusic = '([^']+)'/.exec(read('client/config/config.js'))[1];
const beside = () => {
	if (process.env.VELVET_MUSIC_DIR) return process.env.VELVET_MUSIC_DIR;
	for (let dir = ROOT; dir !== path.dirname(dir); dir = path.dirname(dir)) {
		const at = path.join(dir, 'velvet-bunny-music');
		if (fs.existsSync(path.join(at, 'index.json'))) return at;
	}
	return null;
};

/** The length of an MP3 of one bit rate, from its first frame's header: [ms, kbps]. */
function mp3(file) {
	const data = fs.readFileSync(file);
	let i = data.toString('latin1', 0, 3) === 'ID3' ? 10 + data.readUInt32BE(6) : 0;
	while (!(data[i] === 0xff && (data[i + 1] & 0xe0) === 0xe0)) i++;
	const kbps = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320][data[i + 2] >> 4];
	const vbr = data.indexOf('Xing', i) > 0 && data.indexOf('Xing', i) < i + 200;
	return [(data.length - i) * 8 / kbps, vbr ? 0 : kbps];
}

/** The client's music player as a page has it, with an index to be had (or not). */
function page({ index, pick, replay }) {
	const asked = [], played = [], store = pick ? { velvetBattleMusic: pick } : {};
	const box = {
		console, setTimeout: () => 0, clearTimeout: () => {}, Math, Object, Array, String, JSON, Promise,
		localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
		location: { origin: 'https://here', pathname: replay ? `/replay/${replay}` : '/' },
		document: { createElement: () => ({}) },
		fetch: url => { asked.push(url); return Promise.resolve(index ? { ok: true, json: () => Promise.resolve(JSON.parse(JSON.stringify(index))) } : { ok: false }); },
		BattleSound: { soundCache: {}, loadBgm: (url, start, end) => ({ url, start, end, resume() { played.push(url); }, pause() {}, stop() {} }) },
		toID: s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''),
	};
	box.window = box;
	vm.createContext(box);
	vm.runInContext(read('client/config/config.js').match(/Config\.velvetMusic = .*/)[0].replace(/^/, 'var Config = {}; '), box);
	vm.runInContext(read('client/js/velvet-partner-data.js'), box);
	const P = read('client/js/velvet-partner.js').replace(/\r\n/g, '\n');
	vm.runInContext(`(function () { var P = window.VelvetPartner, has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
		${P.slice(P.indexOf('\tP.idOf ='), P.indexOf('\tP.isFormat ='))}
		${P.slice(P.indexOf('\tP.musicOf ='), P.indexOf('\n\t};', P.indexOf('\tP.musicOf =')) + 4)} })()`, box);
	const code = read('client/js/velvet-data.js');
	vm.runInContext(/var MUSIC_LOOP = .*/.exec(code)[0] + '\n' + /var TOUHOU_NAMES = .*/.exec(code)[0] + '\n' +
		code.slice(code.indexOf('\tvar NATIVE_MUSIC'), code.indexOf('\t// A new pick takes effect')), box);
	// The scene's hook asks in this order: the line itself, from installEventMusic.
	vm.runInContext(`function ours(scene) { ${/if \((playChosenMusic\(this\).*)\) return; }/.exec(code)[0].slice(0, -2).replace(/\(this\)/g, '(scene)').replace('return;', 'return true;')} return false; }`, box);
	/** What a battle plays, after the index came. */
	const hear = async id => {
		const scene = {
			battle: { id }, bgm: null, bgmNum: 0, updateBgm() { if (!this.bgm) this.rollBgm(); this.bgm.resume(); },
			rollBgm() { this.setBgm(7); },
			setBgm() { if (box.ours(this)) return; this.bgm = { url: 'showdown', resume() { played.push('showdown'); }, stop() {} }; },
		};
		scene.updateBgm();
		for (let i = 0; i < 8; i++) await Promise.resolve();
		return scene.bgm;
	};
	return { box, asked, played, hear };
}

(async () => {
	const dir = beside();
	const index = dir ? JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')) : await (await fetch(AT + 'index.json')).json();
	const file = t => `${t.game}/${t.id}.mp3`;

	// ---- The index: each track there, its loop inside it, of one bit rate (Chrome's seeks in a VBR file miss).
	ok(index.tracks.length > 0, 'there are tracks');
	same(new Set(index.tracks.map(file)).size, index.tracks.length, 'none twice');
	for (const t of index.tracks) {
		ok(index.games.some(g => g.id === t.game), `${file(t)}: its game is listed`);
		ok(t.title && t.maker && /^https:\/\//.test(t.source), `${file(t)}: title, maker, source`);
		ok(/^(wild|trainer|gym|rival|elite|champion|villain|legendary|boss)$/.test(t.use), `${file(t)}: what it plays for`);
		let length = t.length;
		if (dir) {
			ok(fs.existsSync(path.join(dir, file(t))), `${file(t)} is there`);
			const [ms, kbps] = mp3(path.join(dir, file(t)));
			ok(kbps === 128, `${file(t)}: CBR, 128 kbps`);
			ok(Math.abs(ms - t.length) < 200, `${file(t)}: as long as the index says (${ms} ms)`);
			length = Math.min(ms, length);
		} else ok((await fetch(AT + file(t), { method: 'HEAD' })).ok, `${file(t)} is there`);
		ok(t.start >= 0 && t.end - t.start > 10000, `${file(t)}: a loop`);
		ok(t.end + 2000 <= length, `${file(t)}: goes on for 2 s after the loop's end, for a late jump`);
	}
	for (const g of index.games) ok(index.tracks.some(t => t.game === g.id), `${g.name} has a track`);

	// ---- Every format: music, of its own game, the same for everybody.
	const formats = [...Object.keys(partner.GAMES).map(partner.formatId), partner.formatId(), ...partner.FIELDS_FORMATS];
	const here = page({ index });
	same(here.box.VelvetPartner.music, partner.MUSIC, 'the client has the table (scripts/build-partner.js)');
	const count = {};
	for (const format of formats) {
		const from = here.box.VelvetPartner.musicOf(format);
		const heard = new Set();
		for (let i = 1; i <= 120; i++) {
			const { url, start, end } = await here.hear(`battle-${format}-${i}`);
			ok(url !== 'showdown', `${format} ${i} has music`);
			heard.add(url);
			if (!url.startsWith(AT)) { ok(from.some(id => /^(ps|ours):/.test(id) && url === `audio/${id.replace(/^\w+:/, '')}.mp3`), `${format}: ${url} is one of its`); continue; }
			const t = index.tracks.find(t => AT + file(t) === url);
			ok(t && (from.includes('all') || from.includes(t.game)), `${format}: ${url} is one of its`);
			same([start, end], [t.start, t.end], 'with its loop');
		}
		ok(heard.size > 2, `${format}: not always the same`);
		count[format] = heard.size;
	}
	ok(here.asked.length === 1, 'the index is asked for once');
	// (An old name of a format, a private room's password, a watcher, the replay: the same battle.)
	for (const i of [3, 44, 1207]) {
		const { url } = await here.hear(`battle-gen9vega-${i}`);
		same((await page({ index }).hear(`battle-gen9vega-${i}-k3tpw`)).url, url, 'a private battle');
		same((await page({ index, replay: `gen9vega-${i}-tqsjdz` }).hear('')).url, url, 'the replay');
		same((await page({ index, replay: `gen9partnervega-${i}-tqsjdz` }).hear('')).url, url, 'an old replay');
	}
	const fields = here.box.VelvetPartner.musicOf(partner.FIELDS_FORMAT);
	same(fields, here.box.VelvetPartner.musicOf(partner.formatId('rejuvenationreborn')), 'the Fields share Rejuvenation / Reborn\'s');
	// The games' own formats ([Gen 6] Uranium OU) go by their game; the rulesets (Rebalanced, GPT) have Showdown's.
	const { fan } = here.box.VelvetPartner;
	ok(fan.gen6uraniumou, 'the client has them');
	for (const [format, { id }] of Object.entries(fan)) {
		const { url } = await here.hear(`battle-${format}-5`);
		const own = partner.MUSIC[id] || [id];
		if (partner.GAMES[id]) ok(own.some(from => url.startsWith(`${AT}${from}/`) || url === `audio/${from.replace(/^\w+:/, '')}.mp3`), `${format} plays its game's`);
		else if (partner.MUSIC[format]) ok(url !== 'showdown', `${format} has music`); // (all games together)
		else same(url, 'showdown', `${format}: Showdown's`);
		ok(JSON.parse(read('client/credits.json')).games.some(e => e.id === id || (!partner.GAMES[id] && e.id === 'rulesets')), `${format} is credited`);
	}

	// ---- Nobody else: another format asks for nothing and plays Showdown's.
	const others = page({ index });
	for (const id of ['battle-gen9ou-12', 'battle-gen9rpbattle-3', 'battle-gen9nationaldex-9', '']) same((await others.hear(id)).url, 'showdown', `${id}: as ever`);
	same(others.asked, [], 'and nothing is fetched');

	// ---- The player's own pick first; out of the index is out of the page; no index, Showdown's music.
	const [mine] = index.tracks;
	same((await page({ index, pick: `fan:${mine.game}/${mine.id}` }).hear('battle-gen9ou-12')).url, AT + file(mine), 'a pick plays on the ladder');
	same((await page({ index, pick: 'ps:xy-rival' }).hear('battle-gen9vega-12')).url, 'audio/xy-rival.mp3', "a pick goes before the game's own");
	const without = { ...index, tracks: index.tracks.filter(t => t.game !== 'vega' && t !== mine) };
	same((await page({ index: without }).hear('battle-gen9vega-12')).url, 'showdown', 'a game taken out');
	same((await page({ index: without, pick: `fan:${mine.game}/${mine.id}` }).hear('battle-gen9ou-12')).url, 'showdown', 'a pick taken out');
	const { url } = await here.hear('battle-gen9uranium-8');
	const one = { ...index, tracks: index.tracks.filter(t => t.game !== 'uranium' || AT + file(t) !== url) };
	const kept = await page({ index: one }).hear('battle-gen9uranium-8');
	ok(kept.url.startsWith(AT) && kept.url !== url, 'a track taken out: another of the game');
	same((await page({ index: null }).hear('battle-gen9vega-12')).url, 'showdown', "no index: Showdown's");
	ok((await page({ index: null }).hear('battle-gen9blazingemerald-12')).url.startsWith('audio/'), 'no index: its official themes');

	// ---- The credits: an entry for every game, and every track under one.
	const credits = JSON.parse(read('client/credits.json')).games;
	for (const [id, { name }] of Object.entries({ ...partner.GAMES, fields: { name: 'Fields' } })) ok(credits.some(e => e.id === id && e.by), `${name} is credited`);
	for (const g of index.games) ok(credits.some(e => (e.music || []).includes(g.id)), `${g.name}'s music is listed`);
	for (const text of [read('client/credits.html'), read('client/credits.json'), read('README.md').slice(read('README.md').indexOf('## Credits'))]) {
		ok(!/[\w.+-]+@[\w-]+\.\w/.test(text), 'no e-mail address');
		ok(!/\bPartner\b/.test(text), 'the section is Fangames');
	}
	console.log(`partner-music: ${n} checks, ${index.tracks.length} tracks (${dir ? 'the files here' : 'the published ones'}); heard in 120 battles: ${Object.entries(count).map(([f, c]) => `${f.slice(4)} ${c}`).join(', ')}`);
})().catch(e => { console.error(e); process.exit(1); });
