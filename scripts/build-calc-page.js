'use strict';
/**
 * Build our damage calculator from Showdown's own.
 *
 *   node scripts/build-calc-page.js [--offline]
 *
 * The official calculator at calc.pokemonshowdown.com is the one everybody already knows how to use, and it
 * is wrong about this server in one way: it has never heard of anything we invented. So we serve theirs,
 * with ours added.
 *
 * Its page, its calculation and its controls belong together: they are fetched together and kept together,
 * in client/calc/official, as they were on that day. (Until December 2026 only the page was kept and the
 * rest came from their host as it was at the time; a page of September with the controls of December had
 * terrains that could not be turned off again.) Run this once in a while for their newest, and then
 * scripts/check-calc.js. What cannot fall out of step still comes from their host: the libraries, the
 * pictures and the sets.
 *
 * Ours are two files, after their calculation and before their controls:
 *
 *   - js/velvet-calc-rulesets.js, which rulesets there are (build-calc-engine.js)
 *   - js/velvet-calc.js, which makes them work
 *
 * The rulesets themselves are in client/calc and fetched when one is picked: see docs/calculators.md.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

const SOURCE = 'https://calc.pokemonshowdown.com/';
const CLIENT = path.join(__dirname, '..', 'client');
const OUT = path.join(CLIENT, 'calc.html');
const KEPT = path.join(CLIENT, 'calc', 'official');
const CACHE = path.join(CLIENT, '.upstream-calc.html');
/** Theirs that we keep: the calculation, the controls and the looks. */
const KEEP = /^(calc\/.+\.js|js\/[^/]+\.js|css\/[^/]+\.css)$/;

function fetchText(url) {
	return new Promise((resolve, reject) => {
		https.get(url, { headers: { 'User-Agent': 'velvet-bunny-showdown build' } }, res => {
			if (res.statusCode !== 200) return reject(new Error(`${url} returned ${res.statusCode}`));
			let body = '';
			res.setEncoding('utf8');
			res.on('data', chunk => body += chunk);
			res.on('end', () => resolve(body));
		}).on('error', reject);
	});
}

function build(upstream) {
	const kept = [];
	// Everything of theirs is addressed relatively: what we keep is here, the rest is on their host.
	let html = upstream.replace(/(src|href)="\.\/([^"?]+)(\?[^"]*)?"/g, (m, attr, file, query) => {
		if (!KEEP.test(file)) return `${attr}="${SOURCE}${file}${query || ''}"`;
		kept.push(file);
		return `${attr}="calc/official/${file}"`;
	});
	html = html.replace(/srcset="[^"]*"/g, set => set.replace(/\.\//g, SOURCE));
	// The other modes (one against all, random battles, Champions) are pages of theirs.
	html = html.replace(/<body/, `<body data-official="${SOURCE}"`);

	// Not ours to run, on someone else's server.
	html = html.replace(/<script[^>]*googletagmanager[^>]*>[\s\S]*?<\/script>\n?/g, '');
	html = html.replace(/<script>[\s\S]*?gtag\([\s\S]*?<\/script>\n?/g, '');

	// Whose calculator this is.
	html = html.replace(/<title>[^<]*<\/title>/,
		'<title>Velvet Bunny damage calculator</title>\n' +
		'<link rel="icon" href="/favicon.ico" />\n' +
		'<meta name="theme-color" content="#1a0d1a" />');
	html = html.replace(/<link rel="icon" type="image\/x-icon"[^>]*>\s*/, '');
	html = html.replace('</head>', '\t<link type="text/css" rel="stylesheet" href="style/velvet-calc.css" />\n</head>');

	/*
	 * Ours: the tables can only be changed once they are there, and our buttons have to be there before
	 * the controls look for theirs.
	 */
	html = html.replace(/([ \t]*)(<script[^>]*src="calc\/official\/js\/shared_controls\.js")/, (m, space, controls) =>
		`${space}<!-- Ours, and only ours: RP and the fan games. -->\n${space}<script src="js/velvet-calc-rulesets.js"></script>\n${space}<script src="js/velvet-calc.js"></script>\n${space}${controls}`);
	return { html, kept };
}

async function main() {
	const offline = process.argv.includes('--offline');
	let upstream;
	if (offline) {
		upstream = fs.readFileSync(CACHE, 'utf8');
		console.log(`offline: using ${CACHE}`);
	} else {
		upstream = await fetchText(SOURCE);
		fs.writeFileSync(CACHE, upstream);
		console.log(`fetched ${SOURCE} (${Math.round(upstream.length / 1024)}KB)`);
	}

	const { html, kept } = build(upstream);
	if (!offline) {
		for (const file of kept) {
			const text = (await fetchText(SOURCE + file)).replace(/url\((['"]?)\.\.\//g, `url($1${SOURCE}`);
			fs.mkdirSync(path.dirname(path.join(KEPT, file)), { recursive: true });
			fs.writeFileSync(path.join(KEPT, file), text);
		}
		console.log(`fetched ${kept.length} files of theirs into ${KEPT}`);
	}
	fs.writeFileSync(OUT, html);
	console.log(`wrote ${OUT} (${Math.round(html.length / 1024)}KB)`);

	// The checks worth having are the ones that catch their page changing shape
	// under us, which is the only way this file can quietly produce a calculator
	// that looks fine and has none of our data in it.
	const problems = [];
	const at = file => html.indexOf(`src="${file}"`);
	for (const file of ['js/velvet-calc-rulesets.js', 'js/velvet-calc.js', 'calc/official/calc/index.js', 'calc/official/js/shared_controls.js']) if (at(file) < 0) problems.push(`${file} is missing`);
	if (!(at('calc/official/calc/index.js') < at('js/velvet-calc.js') && at('js/velvet-calc.js') < at('calc/official/js/shared_controls.js'))) problems.push('our scripts are not between their calculation and their controls');
	if (/(src|href)="\.\//.test(html)) problems.push('some relative URLs were not rewritten');
	if (html.includes('googletagmanager')) problems.push('analytics survived');
	for (const file of kept) if (!fs.existsSync(path.join(KEPT, file))) problems.push(`${file} is not in ${KEPT}`);
	// What js/velvet-calc.js holds on to in their page and their controls.
	for (const part of ['label class="btn btn-small btn-right" for="gen9"', 'aria-labelledby="selectWeatherInstruction"', 'aria-labelledby="selectTerrainInstruction"', 'class="field"', 'class="abilityToggle calc-trigger"']) if (!html.includes(part)) problems.push(`their page has no ${part} any more`);
	const controls = fs.readFileSync(path.join(KEPT, 'js', 'shared_controls.js'), 'utf8');
	for (const part of ['function createField()', 'weatherAbilitiesSVChampions', 'terrainAbilities', '$(".gen").change(']) if (!controls.includes(part)) problems.push(`their controls have no ${part} any more`);
	if (problems.length) {
		console.error('problems:\n  ' + problems.join('\n  '));
		process.exit(1);
	}
	console.log('checked: their files are kept together, ours are in their place, analytics are out');
}

main().catch(e => { console.error(e.message); process.exit(1); });
