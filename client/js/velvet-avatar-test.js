/*
 * Avatar test station (owner, 20 Dec 2026): try a picture as your avatar before asking for it.
 *
 * Everything happens in this browser. The picture is shrunk to Showdown's 80x80 here, kept in
 * localStorage, and swapped in only where THIS client draws your own avatar: the battle sidebar,
 * your user card and the Options menu. The server never sees it, so nobody else does.
 *
 * "See in-game" sends /avatartestbattle: the server opens a Random Battle against the house bot,
 * which forfeits as soon as it starts (config/showdown-config.js), so the avatar can be seen in a
 * real battle screen.
 *
 * Open it with /avatartest, from Options ("Test a custom avatar") or from the avatar picker.
 *
 * Animated GIFs stay animated (custom avatars can be .gif, as on main Showdown), with "Download GIF"
 * to keep the animation, or a Static mode that shows one chosen frame and downloads it as a PNG.
 * Reading and writing GIFs is lib/omggif.js. A still picture can be given an animation (Breathe, Bounce, Float,
 * Sparkles, Glow, Shimmer) or a GIF of your own on top (Custom), which turns it into an animated GIF the same way.
 */
(function () {
	'use strict';

	var KEY = 'velvetAvatarTest';
	var LOCAL = 'velvet-local-avatar'; // what our own side's avatar becomes in a battle while the test is on
	var SIZE = 80;

	function load() {
		try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; }
	}
	function save(state) {
		try {
			if (state && state.src) localStorage.setItem(KEY, JSON.stringify(state));
			else localStorage.removeItem(KEY);
		} catch (e) { /* storage full or blocked: the test still works until reload */ }
		applyEverywhere();
	}
	function active() {
		var s = load();
		return s.on && s.src ? s.src : '';
	}
	function ownId() {
		return window.app && app.user ? String(app.user.get('userid') || '') : '';
	}

	// ---- Shrinking a picture to 80x80, full body (the server's rule for avatars) ----

	function contentBox(data, w, h) {
		var minX = w, minY = h, maxX = -1, maxY = -1;
		for (var y = 0; y < h; y++) {
			for (var x = 0; x < w; x++) {
				if (data[(y * w + x) * 4 + 3] > 8) {
					if (x < minX) minX = x;
					if (x > maxX) maxX = x;
					if (y < minY) minY = y;
					if (y > maxY) maxY = y;
				}
			}
		}
		if (maxX < 0) return { x: 0, y: 0, w: w, h: h };
		return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
	}

	// Pixel art blown up by a whole number: the size of one art pixel, from the gcd of colour runs.
	function blockSize(data, w, h) {
		function gcd(a, b) { while (b) { var t = a % b; a = b; b = t; } return a; }
		var g = 0;
		var rows = Math.min(h, 64);
		for (var r = 0; r < rows; r++) {
			var y = Math.floor(r * h / rows);
			var run = 1;
			for (var x = 1; x <= w; x++) {
				var same = x < w;
				if (same) {
					var a = (y * w + x) * 4, b = a - 4;
					same = data[a] === data[b] && data[a + 1] === data[b + 1] && data[a + 2] === data[b + 2] && data[a + 3] === data[b + 3];
				}
				if (same) { run++; continue; }
				g = gcd(g, run);
				if (g === 1) return 1;
				run = 1;
			}
		}
		return g || 1;
	}

	function canvas(w, h) {
		var c = document.createElement('canvas');
		c.width = Math.max(1, Math.round(w));
		c.height = Math.max(1, Math.round(h));
		return c;
	}

	// A light unsharp mask, colour only, where there is something to sharpen.
	function sharpen(c, amount) {
		var ctx = c.getContext('2d');
		var img = ctx.getImageData(0, 0, c.width, c.height);
		var d = img.data, w = c.width, h = c.height;
		var src = new Uint8ClampedArray(d);
		for (var y = 1; y < h - 1; y++) {
			for (var x = 1; x < w - 1; x++) {
				var i = (y * w + x) * 4;
				if (src[i + 3] < 200) continue;
				for (var k = 0; k < 3; k++) {
					var blur = (src[i + k - 4] + src[i + k + 4] + src[i + k - w * 4] + src[i + k + w * 4] + src[i + k] * 4) / 8;
					d[i + k] = src[i + k] + (src[i + k] - blur) * amount;
				}
			}
		}
		ctx.putImageData(img, 0, 0);
	}

	/** Returns { src (80x80 PNG data URL), from: [w, h], to: [w, h], pixelArt } */
	function makeAvatar(image, mode) {
		var w0 = image.naturalWidth || image.width, h0 = image.naturalHeight || image.height;
		var c0 = canvas(w0, h0);
		var ctx0 = c0.getContext('2d');
		ctx0.drawImage(image, 0, 0);
		var data = ctx0.getImageData(0, 0, w0, h0).data;
		var box = contentBox(data, w0, h0);

		var cur = canvas(box.w, box.h);
		cur.getContext('2d').drawImage(c0, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);

		var block = blockSize(cur.getContext('2d').getImageData(0, 0, box.w, box.h).data, box.w, box.h);
		var out = shrink(cur, block, mode);
		return { src: out.canvas.toDataURL('image/png'), canvas: out.canvas, from: [w0, h0], to: out.to, pixelArt: out.pixelArt, opaque: box.w === w0 && box.h === h0 && data[3] > 8 };
	}

	// The figure, already cut out of its picture, to 80x80: every frame of an animation goes through here
	// with the same cut-out and block size, so the figure doesn't jump between frames.
	function shrink(cur, block, mode) {
		var pixelArt = mode === 'pixel' || (mode !== 'smooth' && block > 1);
		if (block > 1) {
			// Undo the blow-up first, exactly: every art pixel becomes one pixel again.
			var un = canvas(cur.width / block, cur.height / block);
			var uctx = un.getContext('2d');
			uctx.imageSmoothingEnabled = false;
			uctx.drawImage(cur, 0, 0, un.width, un.height);
			cur = un;
		}

		var scale = Math.min(SIZE / cur.width, SIZE / cur.height);
		var tw = cur.width, th = cur.height;
		if (scale < 1) {
			tw = Math.max(1, Math.round(cur.width * scale));
			th = Math.max(1, Math.round(cur.height * scale));
			if (pixelArt && mode === 'pixel') {
				var nn = canvas(tw, th);
				var nctx = nn.getContext('2d');
				nctx.imageSmoothingEnabled = false;
				nctx.drawImage(cur, 0, 0, tw, th);
				cur = nn;
			} else {
				// Halve while we can (each step averages 2x2), then one last step to size.
				while (cur.width / 2 >= tw && cur.height / 2 >= th) {
					var half = canvas(cur.width / 2, cur.height / 2);
					var hctx = half.getContext('2d');
					hctx.imageSmoothingEnabled = true;
					hctx.imageSmoothingQuality = 'high';
					hctx.drawImage(cur, 0, 0, half.width, half.height);
					cur = half;
				}
				if (cur.width !== tw || cur.height !== th) {
					var fin = canvas(tw, th);
					var fctx = fin.getContext('2d');
					fctx.imageSmoothingEnabled = true;
					fctx.imageSmoothingQuality = 'high';
					fctx.drawImage(cur, 0, 0, tw, th);
					cur = fin;
				}
				sharpen(cur, 0.35);
			}
		}

		// Centred, standing on the bottom edge, like Showdown's own trainer sprites.
		var out = canvas(SIZE, SIZE);
		var octx = out.getContext('2d');
		octx.imageSmoothingEnabled = false;
		octx.drawImage(cur, Math.floor((SIZE - cur.width) / 2), SIZE - cur.height);
		return { canvas: out, to: [cur.width, cur.height], pixelArt: pixelArt };
	}

	// ---- Animated GIFs (lib/omggif.js reads and writes them) ----

	/** Every frame of a GIF as a full-size canvas, as a browser would show it. Null if it isn't animated. */
	function readGif(bytes) {
		if (!window.GifReader) return null;
		var reader = new GifReader(bytes);
		var n = reader.numFrames();
		if (n < 2) return null;
		var w = reader.width, h = reader.height;
		var pixels = new Uint8ClampedArray(w * h * 4);
		var frames = [], delays = [];
		var prev = null, saved = null;
		for (var i = 0; i < n && i < 500; i++) {
			var info = reader.frameInfo(i);
			if (prev && prev.disposal === 2) {
				for (var y = prev.y; y < prev.y + prev.height && y < h; y++) {
					for (var x = prev.x; x < prev.x + prev.width && x < w; x++) {
						var p = (y * w + x) * 4;
						pixels[p] = pixels[p + 1] = pixels[p + 2] = pixels[p + 3] = 0;
					}
				}
			} else if (prev && prev.disposal === 3 && saved) {
				pixels.set(saved);
			}
			saved = info.disposal === 3 ? new Uint8ClampedArray(pixels) : null;
			reader.decodeAndBlitFrameRGBA(i, pixels);
			var c = canvas(w, h);
			c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);
			frames.push(c);
			delays.push(info.delay);
			prev = info;
		}
		return { frames: frames, delays: delays, w: w, h: h };
	}

	/** The same full-body fit as makeAvatar, one cut-out for all the frames. */
	function makeAnimation(gif, mode) {
		var w0 = gif.w, h0 = gif.h;
		var datas = [], box = null, i;
		for (i = 0; i < gif.frames.length; i++) {
			var data = gif.frames[i].getContext('2d').getImageData(0, 0, w0, h0).data;
			var b = contentBox(data, w0, h0);
			datas.push(data);
			if (!box) { box = b; continue; }
			var x2 = Math.max(box.x + box.w, b.x + b.w), y2 = Math.max(box.y + box.h, b.y + b.h);
			box = { x: Math.min(box.x, b.x), y: Math.min(box.y, b.y) };
			box.w = x2 - box.x;
			box.h = y2 - box.y;
		}
		var crops = [], block = 0;
		for (i = 0; i < gif.frames.length; i++) {
			var cur = canvas(box.w, box.h);
			cur.getContext('2d').drawImage(gif.frames[i], box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
			crops.push(cur);
			if (block !== 1) {
				var bs = blockSize(cur.getContext('2d').getImageData(0, 0, box.w, box.h).data, box.w, box.h);
				block = block ? gcdOf(block, bs) : bs;
			}
		}
		var frames = [], out = null;
		for (i = 0; i < crops.length; i++) {
			out = shrink(crops[i], block || 1, mode);
			frames.push(out.canvas);
		}
		var opaque = box.w === w0 && box.h === h0 && datas[0][3] > 8;
		return { frames: frames, delays: gif.delays, from: [w0, h0], to: out.to, pixelArt: out.pixelArt, opaque: opaque };
	}

	function gcdOf(a, b) { while (b) { var t = a % b; a = b; b = t; } return a; }

	// GIF has one transparent colour and 256 colours in all: index 0 is see-through, the rest are the
	// picture's own colours if it has 255 or fewer, or a median cut of them if it has more.
	function palette(frames) {
		var counts = {}, keys = [], i, p;
		for (i = 0; i < frames.length; i++) {
			var d = frames[i];
			for (p = 0; p < d.length; p += 4) {
				if (d[p + 3] < 128) continue;
				var key = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2];
				if (counts[key] === undefined) { counts[key] = 0; keys.push(key); }
				counts[key]++;
			}
		}
		if (keys.length <= 255) return keys;
		var boxes = [keys];
		while (boxes.length < 255) {
			var best = -1, bestRange = 0, bestCh = 0;
			for (i = 0; i < boxes.length; i++) {
				if (boxes[i].length < 2) continue;
				for (var ch = 0; ch < 3; ch++) {
					var shift = 16 - ch * 8, lo = 255, hi = 0;
					for (p = 0; p < boxes[i].length; p++) {
						var v = (boxes[i][p] >> shift) & 255;
						if (v < lo) lo = v;
						if (v > hi) hi = v;
					}
					if (hi - lo > bestRange) { bestRange = hi - lo; best = i; bestCh = shift; }
				}
			}
			if (best < 0) break;
			var sh = bestCh;
			var box = boxes[best].sort(function (a, b) { return ((a >> sh) & 255) - ((b >> sh) & 255); });
			// Split where half the pixels (not half the colours) fall on each side.
			var total = 0, half = 0, cut = 1;
			for (p = 0; p < box.length; p++) total += counts[box[p]];
			for (p = 0; p < box.length - 1; p++) {
				half += counts[box[p]];
				if (half * 2 >= total) { cut = p + 1; break; }
			}
			boxes.splice(best, 1, box.slice(0, cut), box.slice(cut));
		}
		var colours = [];
		for (i = 0; i < boxes.length; i++) {
			var r = 0, g = 0, bl = 0, n = 0;
			for (p = 0; p < boxes[i].length; p++) {
				var k = boxes[i][p], c = counts[k];
				r += (k >> 16 & 255) * c; g += (k >> 8 & 255) * c; bl += (k & 255) * c; n += c;
			}
			colours.push((Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(bl / n));
		}
		return colours;
	}

	/** 80x80 canvases + delays (hundredths of a second) -> animated GIF bytes that loop forever. */
	function encodeGif(canvases, delays) {
		var datas = [], i, p;
		for (i = 0; i < canvases.length; i++) datas.push(canvases[i].getContext('2d').getImageData(0, 0, SIZE, SIZE).data);
		var colours = palette(datas);
		var pal = [0];
		for (i = 0; i < colours.length; i++) pal.push(colours[i]);
		while (pal.length < 256) pal.push(0);
		var nearest = {};
		var lookup = function (key) {
			if (nearest[key] !== undefined) return nearest[key];
			var r = key >> 16 & 255, g = key >> 8 & 255, b = key & 255, best = 1, bestD = Infinity;
			for (var j = 0; j < colours.length; j++) {
				var c = colours[j];
				var dr = (c >> 16 & 255) - r, dg = (c >> 8 & 255) - g, db = (c & 255) - b;
				var dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
				if (dist < bestD) { bestD = dist; best = j + 1; if (!dist) break; }
			}
			nearest[key] = best;
			return best;
		};
		var buf = new Uint8Array(4096 + datas.length * (SIZE * SIZE * 2 + 64));
		var writer = new GifWriter(buf, SIZE, SIZE, { palette: pal, loop: 0 });
		var indexed = new Uint8Array(SIZE * SIZE);
		for (i = 0; i < datas.length; i++) {
			var d = datas[i];
			for (p = 0; p < indexed.length; p++) {
				var q = p * 4;
				indexed[p] = d[q + 3] < 128 ? 0 : lookup((d[q] << 16) | (d[q + 1] << 8) | d[q + 2]);
			}
			// Each frame is whole and is cleared before the next, so see-through parts never keep the last one.
			writer.addFrame(0, 0, SIZE, SIZE, indexed, { delay: delays[i] || 0, disposal: 2, transparent: 0 });
		}
		return buf.subarray(0, writer.end());
	}

	function dataURL(bytes, type) {
		var s = '';
		for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
		return 'data:' + type + ';base64,' + btoa(s);
	}

	// The cleanest still: the frame with the least drawn on it (the fewest raindrops, snowflakes...).
	function cleanestFrame(frames) {
		var best = 0, fewest = Infinity;
		for (var i = 0; i < frames.length; i++) {
			var d = frames[i].getContext('2d').getImageData(0, 0, SIZE, SIZE).data, n = 0;
			for (var p = 3; p < d.length; p += 4) if (d[p] > 8) n++;
			if (n < fewest) { fewest = n; best = i; }
		}
		return best;
	}

	// ---- Animating a still picture (owner, 20 Dec 2026: "no gif adder ... so u cant add an animation to a static image") ----
	// Each effect turns the finished 80x80 still into frames for encodeGif. GIF transparency is on/off, so the
	// effects change shape, position and colour, never see-through-ness.
	var EFFECTS = [['none', 'None (still)'], ['breathe', 'Breathe'], ['bounce', 'Bounce'], ['float', 'Float'], ['sparkles', 'Sparkles'], ['glow', 'Glow'], ['shimmer', 'Shimmer'], ['zoom', 'Zoom in/out']];

	function rng(seed) { return function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }

	// The still drawn into a frame: scaled from its feet (bottom centre) and lifted by dy pixels.
	function drawFrom(base, sx, sy, dy, sharp) {
		var c = canvas(SIZE, SIZE), x = c.getContext('2d');
		x.imageSmoothingEnabled = !sharp;
		if (!sharp) x.imageSmoothingQuality = 'high';
		var w = SIZE * sx, h = SIZE * sy;
		x.drawImage(base, Math.round((SIZE - w) / 2), Math.round(SIZE - h - dy), Math.round(w), Math.round(h));
		return c;
	}
	// How far the figure's top is from the frame's top: movement uses that space before shrinking anything.
	function headroom(base) {
		var d = base.getContext('2d').getImageData(0, 0, SIZE, SIZE).data;
		for (var y = 0; y < SIZE; y++) for (var x = 0; x < SIZE; x++) if (d[(y * SIZE + x) * 4 + 3] > 8) return y;
		return SIZE;
	}
	function mixPixels(c, fn) {
		var x = c.getContext('2d'), img = x.getImageData(0, 0, SIZE, SIZE), d = img.data;
		for (var p = 0; p < SIZE * SIZE; p++) fn(d, p * 4, p % SIZE, (p / SIZE) | 0);
		x.putImageData(img, 0, 0);
		return c;
	}
	// ---- Smart background remover (owner, 20 Dec 2026) ----
	// For pictures with a backdrop: finds the backdrop's colour on the picture's border, grows it inward (it may
	// shade gradually, like a gradient or a soft shadow), clears pockets of the same colour the border can't reach
	// (between the legs, inside an arm), then trims the halo left around the outline. No model download: plain and
	// simple backgrounds work best, busy photos don't. strength 1..100.
	function removeBackground(image, strength) {
		var w0 = image.naturalWidth || image.width, h0 = image.naturalHeight || image.height;
		var k = Math.min(1, 1200 / Math.max(w0, h0));   // the avatar ends up 80 px: no need to work on 12 MP
		var w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
		var c = canvas(w, h), x = c.getContext('2d');
		x.imageSmoothingQuality = 'high';
		x.drawImage(image, 0, 0, w, h);
		var img = x.getImageData(0, 0, w, h), d = img.data, n = w * h, i, j;
		var dist = function (a, r, g, b) { var dr = d[a] - r, dg = d[a + 1] - g, db = d[a + 2] - b; return Math.sqrt((2 * dr * dr + 4 * dg * dg + 3 * db * db) / 9); };
		var tol = 6 + strength * 0.9;
		// the backdrop: the commonest colour on the border (by 16-step buckets), averaged
		var buckets = {}, bestKey = null, best = 0, border = [];
		for (i = 0; i < w; i++) { border.push(i, (h - 1) * w + i); }
		for (j = 0; j < h; j++) { border.push(j * w, j * w + w - 1); }
		border.forEach(function (p) {
			var a = p * 4; if (d[a + 3] < 128) return;
			var key = (d[a] >> 4) + ',' + (d[a + 1] >> 4) + ',' + (d[a + 2] >> 4);
			var b = buckets[key] || (buckets[key] = [0, 0, 0, 0]); b[0] += d[a]; b[1] += d[a + 1]; b[2] += d[a + 2]; b[3]++;
			if (b[3] > best) { best = b[3]; bestKey = key; }
		});
		if (!bestKey) return { canvas: c, removed: 0 };
		var bb = buckets[bestKey], bg = [bb[0] / bb[3], bb[1] / bb[3], bb[2] / bb[3]];
		var gone = new Uint8Array(n), queue = new Int32Array(n), qh = 0, qt = 0;
		border.forEach(function (p) { if (!gone[p] && (d[p * 4 + 3] < 128 || dist(p * 4, bg[0], bg[1], bg[2]) < tol)) { gone[p] = 1; queue[qt++] = p; } });
		// grow: a neighbour joins if it's close to the backdrop, or very close to the backdrop pixel next to it (gradients)
		while (qh < qt) {
			var p = queue[qh++], px = p % w, a = p * 4, nb = [px > 0 ? p - 1 : -1, px < w - 1 ? p + 1 : -1, p - w, p + w];
			for (var m = 0; m < 4; m++) {
				var q = nb[m]; if (q < 0 || q >= n || gone[q]) continue;
				var qa = q * 4;
				if (d[qa + 3] < 128 || dist(qa, bg[0], bg[1], bg[2]) < tol || dist(qa, d[a], d[a + 1], d[a + 2]) < tol * 0.25) { gone[q] = 1; queue[qt++] = q; }
			}
		}
		// pockets: enclosed patches of backdrop colour bigger than a few pixels
		var seen = new Uint8Array(n), minPocket = Math.max(12, n * 0.0004);
		for (i = 0; i < n; i++) {
			if (gone[i] || seen[i] || dist(i * 4, bg[0], bg[1], bg[2]) >= tol * 0.7) continue;
			var comp = [i]; seen[i] = 1;
			for (var ci = 0; ci < comp.length; ci++) {
				var cp = comp[ci], cx2 = cp % w, nn = [cx2 > 0 ? cp - 1 : -1, cx2 < w - 1 ? cp + 1 : -1, cp - w, cp + w];
				for (var mm = 0; mm < 4; mm++) { var cq = nn[mm]; if (cq >= 0 && cq < n && !seen[cq] && !gone[cq] && dist(cq * 4, bg[0], bg[1], bg[2]) < tol * 0.7) { seen[cq] = 1; comp.push(cq); } }
			}
			if (comp.length >= minPocket) for (var z = 0; z < comp.length; z++) gone[comp[z]] = 1;
		}
		// halo: outline pixels still tinted by the backdrop fade out
		var removed = 0;
		for (i = 0; i < n; i++) if (gone[i]) { d[i * 4 + 3] = 0; removed++; }
		for (i = 0; i < n; i++) {
			if (gone[i]) continue;
			var ix = i % w, edge = (ix > 0 && gone[i - 1]) || (ix < w - 1 && gone[i + 1]) || (i >= w && gone[i - w]) || (i < n - w && gone[i + w]);
			if (!edge) continue;
			var dd = dist(i * 4, bg[0], bg[1], bg[2]);
			if (dd < tol * 1.6) d[i * 4 + 3] = Math.min(d[i * 4 + 3], Math.round(255 * Math.max(0, (dd - tol) / (tol * 0.6))));
		}
		x.putImageData(img, 0, 0);
		return { canvas: c, removed: removed / n };
	}

	function hexRgb(h) { var n = parseInt(String(h || '#ffd34d').slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }

	function addEffect(base, effect, colour, sharp) {
		var frames = [], delays = [], i, n, t;
		var room = headroom(base);
		if (effect === 'breathe') {
			n = 16;
			var fitB = room >= 3 ? 1 : (SIZE - 3) / (SIZE - room);   // the in-breath grows ~3 px: keep the head inside the frame
			for (i = 0; i < n; i++) { t = Math.sin(i / n * Math.PI * 2); frames.push(drawFrom(base, fitB * (1 - 0.012 * t), fitB * (1 + 0.03 * t), 0, sharp)); delays.push(8); }
		} else if (effect === 'bounce' || effect === 'float') {
			var lift = effect === 'bounce' ? 6 : 5;
			var fit = room >= lift ? 1 : (SIZE - lift) / (SIZE - room);   // shrink only if the figure has no room above it
			n = effect === 'bounce' ? 12 : 20;
			for (i = 0; i < n; i++) {
				t = i / n;
				var dy = effect === 'bounce' ? Math.abs(Math.sin(t * Math.PI)) * lift : (0.5 - 0.5 * Math.cos(t * Math.PI * 2)) * lift;
				var squash = effect === 'bounce' && i === 0 ? 0.05 : 0;   // a little squash as it lands
				frames.push(drawFrom(base, fit * (1 + squash), fit * (1 - squash), Math.round(dy), sharp));
				delays.push(effect === 'bounce' ? 5 : 7);
			}
		} else if (effect === 'sparkles') {
			var bd = base.getContext('2d').getImageData(0, 0, SIZE, SIZE).data, edge = [], r = rng(SIZE * 7 + 3);
			for (var y = 1; y < SIZE - 1; y++) for (var x = 1; x < SIZE - 1; x++) {
				var o = (y * SIZE + x) * 4;
				if (bd[o + 3] < 128 && (bd[o + 7] > 127 || bd[o - 1] > 127 || bd[o + SIZE * 4 + 3] > 127 || bd[o - SIZE * 4 + 3] > 127)) edge.push([x, y]);
			}
			var stars = [];
			for (i = 0; i < 5 && edge.length; i++) stars.push({ at: edge[Math.floor(r() * edge.length)], phase: i / 5 });
			var col = hexRgb(colour);
			n = 15;
			for (i = 0; i < n; i++) {
				var c = drawFrom(base, 1, 1, 0, true), cx = c.getContext('2d');
				for (var s2 = 0; s2 < stars.length; s2++) {
					var k = Math.sin(((i / n) + stars[s2].phase) * Math.PI * 2);   // grows, shines, shrinks, rests
					if (k <= 0) continue;
					var len = Math.round(k * 3), sxp = stars[s2].at[0], syp = stars[s2].at[1];
					cx.fillStyle = 'rgb(' + col.join(',') + ')';
					cx.fillRect(sxp - len, syp, len * 2 + 1, 1);
					cx.fillRect(sxp, syp - len, 1, len * 2 + 1);
					cx.fillStyle = '#ffffff';
					cx.fillRect(sxp, syp, 1, 1);
				}
				frames.push(c); delays.push(7);
			}
		} else if (effect === 'glow') {
			// A coloured outline that breathes between 1 and 2 pixels wide and dim and bright.
			var a0 = base.getContext('2d').getImageData(0, 0, SIZE, SIZE).data, gc = hexRgb(colour);
			var solid = function (x, y) { return x >= 0 && y >= 0 && x < SIZE && y < SIZE && a0[(y * SIZE + x) * 4 + 3] > 127; };
			var near = function (x, y, rad) { for (var yy = -rad; yy <= rad; yy++) for (var xx = -rad; xx <= rad; xx++) if (xx * xx + yy * yy <= rad * rad + 1 && solid(x + xx, y + yy)) return true; return false; };
			n = 12;
			for (i = 0; i < n; i++) {
				t = 0.5 - 0.5 * Math.cos(i / n * Math.PI * 2);
				var rad = t > 0.5 ? 2 : 1, bright = 0.55 + 0.45 * t;
				frames.push(mixPixels(drawFrom(base, 1, 1, 0, true), function (d, o, x, y) {
					if (d[o + 3] > 127 || !near(x, y, rad)) return;
					d[o] = Math.min(255, gc[0] * bright + 255 * (1 - bright) * 0.35); d[o + 1] = Math.min(255, gc[1] * bright + 255 * (1 - bright) * 0.35); d[o + 2] = Math.min(255, gc[2] * bright + 255 * (1 - bright) * 0.35); d[o + 3] = 255;
				}));
				delays.push(7);
			}
		} else if (effect === 'zoom') {
			// A slow camera push towards the face (the top of the figure) and back out, holding at each end.
			var zb = base.getContext('2d').getImageData(0, 0, SIZE, SIZE).data, top = room, left = SIZE, right = 0;
			for (var zy = 0; zy < SIZE; zy++) for (var zx = 0; zx < SIZE; zx++) if (zb[(zy * SIZE + zx) * 4 + 3] > 8) { if (zx < left) left = zx; if (zx > right) right = zx; }
			var fx0 = (left + right) / 2, fy0 = top + (SIZE - top) * 0.22;
			n = 24;
			for (i = 0; i < n; i++) {
				t = 0.5 - 0.5 * Math.cos(i / n * Math.PI * 2);
				var z = 1 + 0.6 * t, zc = canvas(SIZE, SIZE), zx2 = zc.getContext('2d');
				zx2.imageSmoothingEnabled = !sharp; if (!sharp) zx2.imageSmoothingQuality = 'high';
				// the face drifts toward the middle as it grows
				var cxp = fx0 + (SIZE / 2 - fx0) * t, cyp = fy0 + (SIZE * 0.4 - fy0) * t;
				zx2.drawImage(base, cxp - fx0 * z, cyp - fy0 * z, SIZE * z, SIZE * z);
				frames.push(zc); delays.push(i === 0 || i === n / 2 ? 60 : 6);
			}
		} else if (effect === 'shimmer') {
			// A shine that sweeps across the figure, then a pause.
			n = 18;
			for (i = 0; i < n; i++) {
				var pos = -20 + i * 14;   // along x + y; the figure spans 0..160
				frames.push(mixPixels(drawFrom(base, 1, 1, 0, true), function (d, o, x, y) {
					if (d[o + 3] < 128) return;
					var dist = Math.abs(x + y - pos);
					if (dist > 7) return;
					var m = 0.6 * (1 - dist / 8);
					d[o] += (255 - d[o]) * m; d[o + 1] += (255 - d[o + 1]) * m; d[o + 2] += (255 - d[o + 2]) * m;
				}));
				delays.push(i === n - 1 ? 120 : 5);
			}
		}
		return frames.length ? { frames: frames, delays: delays } : null;
	}

	// ---- Layers (owner: "slap gif on top", "with layering edition and a merge") ----
	// Any GIFs or pictures over (or behind) the avatar. Each layer: size = % of 80 px, x/y = where its centre sits
	// (% across / down), behind = drawn before the avatar. All of them play on one shared clock, so GIFs of
	// different speeds and lengths keep their own timing; the whole thing loops at the longest one (6 s at most).
	function frameAt(seq, t) {
		if (seq.frames.length < 2) return seq.frames[0];
		var total = seq.total, at = t % total, sum = 0;
		for (var i = 0; i < seq.frames.length; i++) { sum += seq.d[i]; if (at < sum) return seq.frames[i]; }
		return seq.frames[seq.frames.length - 1];
	}
	function timed(frames, delays) {
		var d = [], total = 0;
		for (var i = 0; i < frames.length; i++) { d.push(Math.max(2, delays[i] || 10)); total += d[i]; }   // browsers play 0-1 as 10
		return { frames: frames, d: d, total: total };
	}
	function compose(base, layers) {
		var seqs = [timed(base.frames, base.delays)].concat(layers.map(function (l) { return timed(l.frames, l.delays); }));
		var moving = seqs.filter(function (q) { return q.frames.length > 1; });
		var total = 0, step = 0;
		moving.forEach(function (q) { total = Math.max(total, q.total); step = step ? Math.min(step, Math.min.apply(null, q.d)) : Math.min.apply(null, q.d); });
		total = Math.min(total, 600);
		if (!moving.length) { total = 1; step = 1; }
		while (total / step > 150) step++;
		var frames = [], delays = [];
		for (var t = 0; t < total; t += step) {
			var c = canvas(SIZE, SIZE), cx = c.getContext('2d');
			cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
			var draw = function (l, q) {
				var sc = SIZE * l.size / 100 / Math.max(l.w, l.h), w = Math.max(1, Math.round(l.w * sc)), h = Math.max(1, Math.round(l.h * sc));
				cx.drawImage(frameAt(q, t), Math.round(SIZE * l.x / 100 - w / 2), Math.round(SIZE * l.y / 100 - h / 2), w, h);
			};
			layers.forEach(function (l, i) { if (l.behind) draw(l, seqs[i + 1]); });
			cx.imageSmoothingEnabled = false;
			cx.drawImage(frameAt(seqs[0], t), 0, 0);
			cx.imageSmoothingEnabled = true;
			layers.forEach(function (l, i) { if (!l.behind) draw(l, seqs[i + 1]); });
			frames.push(c);
			delays.push(Math.min(step, total - t));
		}
		return { frames: frames, delays: delays };
	}

	// ---- Showing it, on this screen only ----

	function installResolve() {
		if (!window.Dex || !Dex.resolveAvatar) return false;
		if (Dex.__velvetAvatarTest) return true;
		Dex.__velvetAvatarTest = true;
		var original = Dex.resolveAvatar;
		Dex.resolveAvatar = function (avatar) {
			if (avatar === LOCAL) return active() || original.call(this, 'unknown');
			return original.apply(this, arguments);
		};
		return true;
	}

	// The battle sidebar draws side.avatar; for our own side, draw the test picture instead.
	function installBattle() {
		var S = window.BattleScene;
		if (!S || !S.prototype || !S.prototype.getSidebarHTML) return false;
		if (S.prototype.__velvetAvatarTest) return true;
		S.prototype.__velvetAvatarTest = true;
		var original = S.prototype.getSidebarHTML;
		S.prototype.getSidebarHTML = function (side) {
			var mine = side && active() && side.id && side.id === ownId();
			if (!mine) return original.apply(this, arguments);
			var real = side.avatar;
			side.avatar = LOCAL;
			try {
				return original.apply(this, arguments);
			} finally {
				side.avatar = real;
			}
		};
		return true;
	}

	// The Options menu's little avatar is ours too: mark it like the user card marks ours ("yours").
	function installOptions() {
		var P = window.OptionsPopup;
		if (!P || !P.prototype || !P.prototype.update) return false;
		if (P.prototype.__velvetAvatarTest) return true;
		P.prototype.__velvetAvatarTest = true;
		var update = P.prototype.update;
		P.prototype.update = function () {
			var out = update.apply(this, arguments);
			try {
				this.$el.find('img.trainersprite').first().addClass('yours');
				if (!this.$el.find('button[name=velvetAvatarTest]').length) {
					var $btn = $('<p><button class="button" name="velvetAvatarTest">Test a custom avatar</button></p>');
					var $av = this.$el.find('button[name=avatars]').closest('p');
					if ($av.length) $btn.insertAfter($av); else this.$el.prepend($btn);
				}
				swapImages(this.el);
			} catch (e) { /* Options still works */ }
			return out;
		};
		P.prototype.velvetAvatarTest = function () {
			this.close();
			openStation();
		};
		return true;
	}

	function installAvatarsPopup() {
		var P = window.AvatarsPopup;
		if (!P || !P.prototype || !P.prototype.initialize) return false;
		if (P.prototype.__velvetAvatarTest) return true;
		P.prototype.__velvetAvatarTest = true;
		var initialize = P.prototype.initialize;
		P.prototype.initialize = function () {
			var out = initialize.apply(this, arguments);
			try {
				this.$el.prepend('<p><button class="button" name="velvetAvatarTest">Test a custom avatar</button> <small>try your own picture, seen only by you</small></p>');
			} catch (e) { /* the picker still works */ }
			return out;
		};
		P.prototype.velvetAvatarTest = function () {
			this.close();
			openStation();
		};
		return true;
	}

	// /avatartest opens the station here; the server only answers it on the official client.
	function installCommand() {
		var R = window.ConsoleRoom;
		if (!R || !R.prototype || !R.prototype.parseCommand) return false;
		if (R.prototype.__velvetAvatarTest) return true;
		R.prototype.__velvetAvatarTest = true;
		var parse = R.prototype.parseCommand;
		R.prototype.parseCommand = function (text) {
			if (/^\/avatartest\s*$/i.test(String(text))) {
				openStation();
				return false;
			}
			return parse.apply(this, arguments);
		};
		return true;
	}

	// Images of our own avatar outside a battle: the user card and Options both carry class "yours".
	function swapImages(root) {
		var src = active();
		var imgs = (root || document).querySelectorAll('img.trainersprite.yours');
		for (var i = 0; i < imgs.length; i++) {
			var img = imgs[i];
			if (src) {
				if (!img.getAttribute('data-velvet-real')) img.setAttribute('data-velvet-real', img.getAttribute('src') || '');
				if (img.getAttribute('src') !== src) img.setAttribute('src', src);
			} else if (img.getAttribute('data-velvet-real') !== null) {
				img.setAttribute('src', img.getAttribute('data-velvet-real'));
				img.removeAttribute('data-velvet-real');
			}
		}
	}

	var observer = null;
	function installObserver() {
		if (observer || !window.MutationObserver || !document.body) return !!observer;
		var pending = false;
		observer = new MutationObserver(function () {
			if (pending) return;
			pending = true;
			setTimeout(function () { pending = false; swapImages(); }, 0);
		});
		observer.observe(document.body, { childList: true, subtree: true });
		return true;
	}

	// Turning the test on or off redraws what is already on screen.
	function applyEverywhere() {
		swapImages();
		if (!window.app || !app.rooms) return;
		for (var id in app.rooms) {
			var room = app.rooms[id];
			var battle = room && room.battle;
			if (!battle || !battle.scene || !battle.sides || !battle.scene.updateSidebar) continue;
			for (var i = 0; i < battle.sides.length; i++) {
				try { battle.scene.updateSidebar(battle.sides[i]); } catch (e) { /* not drawn yet */ }
			}
		}
	}

	// ---- The station ----

	var StationPopup = null;
	function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

	function previewHTML(src) {
		var cell = function (label, inner, bg) {
			return '<div style="display:inline-block;vertical-align:top;margin:0 10px 8px 0;text-align:center">' +
				'<div style="background:' + bg + ';border:1px solid #888;border-radius:4px;padding:4px;display:inline-block">' + inner + '</div>' +
				'<div><small>' + label + '</small></div></div>';
		};
		var sprite = function (flip) {
			return '<div style="width:80px;height:80px;background:url(' + src + ') no-repeat;' + (flip ? 'transform:scaleX(-1);' : '') + '"></div>';
		};
		return cell('Battle, your side<br />(mirrored)', sprite(true), '#d6e5f5') +
			cell('Battle, other side', sprite(false), '#f5dede') +
			cell('User card, dark', '<img src="' + src + '" width="80" height="80" />', '#222') +
			cell('Options menu', '<img src="' + src + '" width="40" height="40" style="margin:20px" />', '#fff') +
			cell('Zoom x3', '<img src="' + src + '" width="240" height="240" style="image-rendering:pixelated" />', 'repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 0 0/16px 16px');
	}

	function makeStation() {
		if (StationPopup || !window.Popup) return StationPopup;
		StationPopup = window.Popup.extend({
			type: 'semimodal',
			initialize: function () {
				this.mode = 'auto';
				this.effect = 'none';
				this.colour = '#ffd34d';
				this.layers = [];
				this.bgOn = false;
				this.bgStrength = 35;
				this.result = null;
				this.render();
				var self = this;
				this.onPaste = function (e) {
					var items = (e.clipboardData && e.clipboardData.items) || [];
					for (var i = 0; i < items.length; i++) {
						if (items[i].type && items[i].type.indexOf('image/') === 0) {
							self.readFile(items[i].getAsFile());
							e.preventDefault();
							return;
						}
					}
				};
				document.addEventListener('paste', this.onPaste);
			},
			events: {
				'change input[type=file]': 'pickFile',
				'change select[name=mode]': 'pickMode',
				'input input[name=frame]': 'pickFrame',
				'change select[name=effect]': 'pickEffect',
				'change input[name=colour]': 'pickColour',
				'change input[name=overlay]': 'pickOverlay',
				'change input.velvet-ov': 'moveLayer',
				'change input[name=bgon]': 'pickBg',
				'change input[name=bgstrength]': 'pickBgStrength',
				'dragover': 'dragOver',
				'drop': 'dropFile',
			},
			remove: function () {
				document.removeEventListener('paste', this.onPaste);
				return window.Popup.prototype.remove.apply(this, arguments);
			},
			render: function () {
				var state = load();
				var src = (this.result && this.result.src) || state.src || '';
				var on = !!(state.on && state.src);
				var buf = '<h3 style="margin-top:0">Avatar test station</h3>' +
					'<p><small>Try a picture as your avatar. <b>Only you see it</b>: it stays in this browser and is never sent to the server.</small></p>' +
					'<p><label class="button" style="cursor:pointer">Choose a picture&hellip;<input type="file" accept="image/png,image/gif,image/jpeg,image/webp" style="display:none" /></label> ' +
					'<small>or drop / paste one here</small> &nbsp; ' +
					'<label><small>Style:</small> <select name="mode" class="button">' +
					'<option value="auto"' + (this.mode === 'auto' ? ' selected' : '') + '>Auto</option>' +
					'<option value="smooth"' + (this.mode === 'smooth' ? ' selected' : '') + '>Drawing (smooth)</option>' +
					'<option value="pixel"' + (this.mode === 'pixel' ? ' selected' : '') + '>Pixel art (sharp)</option>' +
					'</select></label></p>';
				if (src) {
					buf += '<div class="velvet-avatar-previews">' + previewHTML(src) + '</div>';
					var anim = this.anim;
					if (anim) {
						buf += '<p><small>Animated GIF, ' + anim.frames.length + ' frames:</small> ' +
							'<button class="button' + (anim.animated ? ' cur' : '') + '" name="setAnimated" value="1"><i class="fa fa-film"></i> Animated</button> ' +
							'<button class="button' + (anim.animated ? '' : ' cur') + '" name="setAnimated" value=""><i class="fa fa-image"></i> Static</button>';
						if (!anim.animated) {
							buf += '<br /><label><small>Frame:</small> <input type="range" name="frame" min="0" max="' + (anim.frames.length - 1) + '" value="' + anim.frame + '" style="vertical-align:middle;width:200px" /> ' +
								'<small class="velvet-avatar-frame">' + (anim.frame + 1) + ' / ' + anim.frames.length + '</small></label> ' +
								'<small>pick the cleanest one (the least rain, snow...)</small>';
						}
						buf += '</p>';
					}
					if (this.image && this.result) {
						var self = this;
						buf += '<p><label><small>Add an animation:</small> <select name="effect" class="button">' +
							EFFECTS.map(function (e) { return '<option value="' + e[0] + '"' + (self.effect === e[0] ? ' selected' : '') + '>' + e[1] + '</option>'; }).join('') + '</select></label>' +
							(this.effect === 'sparkles' || this.effect === 'glow' ? ' <label><small>Colour:</small> <input type="color" name="colour" value="' + esc(this.colour) + '" style="vertical-align:middle;width:44px;height:26px;padding:0;border:1px solid #888" /></label>' : '') +
							(this.effect !== 'none' ? ' <small>makes it an animated GIF</small>' : '') + '</p>';
					}
					if (this.image && this.result) {
						buf += '<p><label><input type="checkbox" name="bgon"' + (this.bgOn ? ' checked' : '') + ' /> <small><b>Remove the background</b></small></label>' +
							(this.bgOn ? ' <label><small>Strength</small> <input type="range" name="bgstrength" min="1" max="100" value="' + this.bgStrength + '" style="vertical-align:middle;width:120px" /></label> <small>' +
								(this.result.bgRemoved != null ? Math.round(this.result.bgRemoved * 100) + '% removed. ' : '') + 'Too much gone: lower it. Bits left: raise it. Plain backgrounds work best.</small>' : '') + '</p>';
					}
					if ((this.image || this.gif) && this.result) buf += this.layersHTML();
					var isGif = /^data:image\/gif/.test(src);
					if (this.result) {
						var r = this.result;
						buf += '<p><small>' + esc(r.from[0] + 'x' + r.from[1]) + ' &rarr; ' + esc(r.to[0] + 'x' + r.to[1]) + ' inside 80x80' +
							(r.pixelArt ? ', kept as pixel art' : '') + '.' +
							(r.opaque ? ' <b>The picture has no transparent background</b>, so the box around the figure shows: tick <b>Remove the background</b> below, or use a cut-out PNG.' : '') +
							'</small></p>';
					}
					buf += '<p>' +
						'<button class="button" name="toggle">' + (on && !this.result ? '<i class="fa fa-eye-slash"></i> Stop showing it' : '<i class="fa fa-eye"></i> Show it as my avatar (only me)') + '</button> ' +
						'<button class="button" name="seeInGame"><i class="fa fa-gamepad"></i> See in-game</button> ' +
						'<button class="button" name="download"><i class="fa fa-download"></i> Download ' + (isGif ? 'GIF' : 'PNG') + '</button> ' +
						'<button class="button" name="clear">Clear</button></p>' +
						'<p><small>See in-game opens a quick battle against the bot, which forfeits right away, so you can look at your avatar in a real battle. ' +
						'Nothing is recorded. To get it for real, download the ' + (isGif ? 'GIF' : 'PNG') + ' and send it to the server owner.</small></p>';
				} else {
					buf += '<p style="padding:30px;text-align:center;border:2px dashed #999;border-radius:6px"><small>Pick a picture to start. ' +
						'Avatars are the whole body, 80x80. A PNG with a transparent background works best.</small></p>';
				}
				buf += '<p style="text-align:right"><button class="button" name="close">Close</button></p>';
				this.$el.html(buf).css({ 'max-width': 640 });
			},
			pickEffect: function (e) {
				this.effect = e.currentTarget.value;
				if (this.image) this.process();
			},
			// The layer editor: one row per layer, top of the list = drawn last (on top).
			layersHTML: function () {
				var buf = '<div style="border:1px solid #888;border-radius:6px;padding:6px 8px;margin:6px 0"><p style="margin:2px 0"><b>Layers</b> <small>GIFs or pictures on top of (or behind) your avatar</small></p>';
				var slider = function (i, k, label, min, val) { return '<label style="margin-right:8px"><small>' + label + '</small> <input type="range" class="velvet-ov" data-i="' + i + '" data-k="' + k + '" min="' + min + '" max="100" value="' + val + '" style="vertical-align:middle;width:90px" /></label>'; };
				for (var i = this.layers.length - 1; i >= 0; i--) {
					var l = this.layers[i];
					buf += '<div style="border-top:1px dashed #aaa;padding:4px 0"><small><b>' + (i + 1) + '. ' + esc(l.name) + '</b> (' + l.frames.length + ' frame' + (l.frames.length > 1 ? 's' : '') + ')</small> ' +
						'<button class="button" name="layerSide" value="' + i + '">' + (l.behind ? 'Behind' : 'Front') + '</button> ' +
						'<button class="button" name="layerMove" value="' + i + ',1" title="Up a layer"' + (i === this.layers.length - 1 ? ' disabled' : '') + '>&#9650;</button>' +
						'<button class="button" name="layerMove" value="' + i + ',-1" title="Down a layer"' + (i === 0 ? ' disabled' : '') + '>&#9660;</button> ' +
						'<button class="button" name="layerRemove" value="' + i + '" title="Remove">&#10005;</button><br />' +
						slider(i, 'size', 'Size', 5, l.size) + slider(i, 'x', 'Left/right', 0, l.x) + slider(i, 'y', 'Up/down', 0, l.y) + '</div>';
				}
				buf += '<p style="margin:4px 0"><label class="button" style="cursor:pointer"><i class="fa fa-plus"></i> Add a layer&hellip;<input type="file" name="overlay" accept="image/gif,image/png,image/webp,image/jpeg" style="display:none" /></label> ' +
					(this.layers.length ? '<button class="button" name="mergeLayers"><i class="fa fa-compress"></i> Merge</button> <small>flattens the layers into the picture</small>' : '<small>fire, sparkles, an aura, rain&hellip; anything</small>') + '</p></div>';
				return buf;
			},
			pickOverlay: function (e) {
				var file = e.currentTarget.files && e.currentTarget.files[0];
				if (!file || !/^image\//.test(file.type)) return;
				if (file.size > 20 * 1024 * 1024) { app.addPopupMessage('That GIF is over 20 MB. Try a smaller one.'); return; }
				var self = this, name = file.name.replace(/\.[^.]*$/, '').slice(0, 30) || 'layer';
				var add = function (layer) {
					layer.name = name; layer.size = 100; layer.x = 50; layer.y = 50; layer.behind = false;
					if (self.layers.length >= 8) { app.addPopupMessage('8 layers at most: merge some first.'); return; }
					self.layers.push(layer); self.process();
				};
				var still = function () {
					var url = URL.createObjectURL(file), img = new Image();
					img.onload = function () {
						var c = canvas(img.naturalWidth, img.naturalHeight); c.getContext('2d').drawImage(img, 0, 0);
						URL.revokeObjectURL(url); add({ frames: [c], delays: [10], w: c.width, h: c.height });
					};
					img.onerror = function () { URL.revokeObjectURL(url); app.addPopupMessage("That file couldn't be read as a picture."); };
					img.src = url;
				};
				if (file.type !== 'image/gif' || !file.arrayBuffer) return still();
				file.arrayBuffer().then(function (buffer) {
					var gif = null;
					try { gif = readGif(new Uint8Array(buffer)); } catch (er) { gif = null; }
					if (!gif) return still();
					add(gif);
				}, still);
			},
			moveLayer: function (e) {
				var l = this.layers[parseInt(e.currentTarget.getAttribute('data-i'), 10)];
				if (!l) return;
				l[e.currentTarget.getAttribute('data-k')] = parseInt(e.currentTarget.value, 10) || 0;
				this.process();
			},
			layerSide: function (i) { var l = this.layers[+i]; if (l) { l.behind = !l.behind; this.process(); } },
			layerMove: function (v) {
				var p = String(v).split(','), i = +p[0], j = i + (+p[1]);
				if (j < 0 || j >= this.layers.length) return;
				var t = this.layers[i]; this.layers[i] = this.layers[j]; this.layers[j] = t;
				this.process();
			},
			layerRemove: function (i) { this.layers.splice(+i, 1); this.process(); },
			// Merge: what's shown now (avatar + effect + layers) becomes the picture itself, and the layer list empties,
			// so more can go on top. It becomes an 80x80 GIF (or a still if nothing moves).
			mergeLayers: function () {
				var seq = this.lastSeq;
				if (!seq || !this.layers.length) return;
				this.layers = [];
				this.effect = 'none';
				if (seq.frames.length > 1) {
					this.image = null;
					this.anim = null;
					this.gif = { frames: seq.frames, delays: seq.delays, w: SIZE, h: SIZE };
					this.gifBytes = encodeGif(seq.frames, seq.delays);
					this.process();
				} else {
					var self = this, img = new Image();
					img.onload = function () { self.image = img; self.gif = null; self.anim = null; self.process(); };
					img.src = seq.frames[0].toDataURL('image/png');
				}
			},
			pickBg: function (e) { this.bgOn = e.currentTarget.checked; if (this.image) this.process(); },
			pickBgStrength: function (e) { this.bgStrength = parseInt(e.currentTarget.value, 10) || 35; if (this.image) this.process(); },
			pickColour: function (e) {
				this.colour = e.currentTarget.value;
				if (this.image && this.effect !== 'none') this.process();
			},
			pickMode: function (e) {
				this.mode = e.currentTarget.value;
				if (this.image || this.gif) this.process();
			},
			// Animated or one still frame (rain and the like can look busy at 80x80).
			setAnimated: function (value) {
				if (!this.anim) return;
				this.anim.animated = !!value;
				this.showAnim();
				this.render();
			},
			// Dragging the slider redraws only the previews, so the slider itself isn't replaced mid-drag.
			pickFrame: function (e) {
				if (!this.anim) return;
				this.anim.frame = Math.max(0, Math.min(this.anim.frames.length - 1, parseInt(e.currentTarget.value, 10) || 0));
				var src = this.showAnim();
				this.$el.find('.velvet-avatar-previews').html(previewHTML(src));
				this.$el.find('.velvet-avatar-frame').text((this.anim.frame + 1) + ' / ' + this.anim.frames.length);
			},
			// What the animation shows now, put wherever the old one was: the picture being looked at,
			// or the saved test avatar if it was already being shown.
			showAnim: function () {
				var anim = this.anim;
				var src = anim.animated ? anim.gif : (anim.pngs[anim.frame] || (anim.pngs[anim.frame] = anim.frames[anim.frame].toDataURL('image/png')));
				if (this.result) {
					this.result.src = src;
				} else {
					var state = load();
					if (state.src && state.src !== src) save({ src: src, on: state.on });
				}
				return src;
			},
			pickFile: function (e) {
				var file = e.currentTarget.files && e.currentTarget.files[0];
				if (file) this.readFile(file);
			},
			dragOver: function (e) {
				e.preventDefault();
			},
			dropFile: function (e) {
				e.preventDefault();
				var dt = e.originalEvent && e.originalEvent.dataTransfer;
				var file = dt && dt.files && dt.files[0];
				if (file) this.readFile(file);
			},
			readFile: function (file) {
				if (!file || !/^image\//.test(file.type)) return;
				if (file.size > 20 * 1024 * 1024) { app.addPopupMessage('That picture is over 20 MB. Try a smaller one.'); return; }
				var self = this;
				// An animated GIF is read frame by frame; a still one goes the usual way.
				if (file.type === 'image/gif' && window.GifReader && file.arrayBuffer) {
					file.arrayBuffer().then(function (buffer) {
						var bytes = new Uint8Array(buffer), gif = null;
						try { gif = readGif(bytes); } catch (e) { gif = null; }
						if (!gif) return self.readImage(file);
						self.image = null;
						self.gif = gif;
						self.gifBytes = bytes;
						self.process();
					}, function () {
						self.readImage(file);
					});
					return;
				}
				this.readImage(file);
			},
			readImage: function (file) {
				var self = this;
				var url = URL.createObjectURL(file);
				var image = new Image();
				image.onload = function () {
					self.image = image;
					self.gif = null;
					self.anim = null;
					self.bgOn = false;
					self.process();
					URL.revokeObjectURL(url);
				};
				image.onerror = function () {
					URL.revokeObjectURL(url);
					app.addPopupMessage("That file couldn't be read as a picture.");
				};
				image.src = url;
			},
			process: function () {
				try {
					if (this.gif) {
						var gif = this.gif, old = this.anim;
						var anim;
						if (gif.w === SIZE && gif.h === SIZE) {
							// Already avatar-sized: the file itself is the animation, byte for byte, and its frames are the stills.
							anim = { frames: gif.frames, delays: gif.delays, from: [SIZE, SIZE], to: [SIZE, SIZE], pixelArt: false,
								opaque: gif.frames[0].getContext('2d').getImageData(0, 0, 1, 1).data[3] > 8 };
							anim.gif = dataURL(this.gifBytes, 'image/gif');
						} else {
							anim = makeAnimation(gif, this.mode);
							anim.gif = dataURL(encodeGif(anim.frames, anim.delays), 'image/gif');
						}
						if (this.layers.length) {
							var lseq = compose({ frames: anim.frames, delays: anim.delays }, this.layers);
							anim.frames = lseq.frames; anim.delays = lseq.delays;
							anim.gif = dataURL(encodeGif(lseq.frames, lseq.delays), 'image/gif');
						}
						this.lastSeq = { frames: anim.frames, delays: anim.delays };
						anim.pngs = [];
						var same = old && old.frames.length === anim.frames.length;
						anim.animated = same ? old.animated : true;
						anim.frame = same ? old.frame : cleanestFrame(anim.frames);
						this.anim = anim;
						this.result = { from: anim.from, to: anim.to, pixelArt: anim.pixelArt, opaque: anim.opaque };
						this.showAnim();
					} else {
						this.anim = null;
						var src0 = this.image, cut = null;
						if (this.bgOn) { cut = removeBackground(this.image, this.bgStrength); src0 = cut.canvas; }
						this.result = makeAvatar(src0, this.mode);
						if (cut) { this.result.bgRemoved = cut.removed; this.result.opaque = false; }
						var seq = (this.effect !== 'none' && addEffect(this.result.canvas, this.effect, this.colour, this.result.pixelArt)) || { frames: [this.result.canvas], delays: [0] };
						if (this.layers.length) seq = compose(seq, this.layers);
						this.lastSeq = seq;
						if (seq.frames.length > 1) this.result.src = dataURL(encodeGif(seq.frames, seq.delays), 'image/gif');
						else if (this.layers.length) this.result.src = seq.frames[0].toDataURL('image/png');
					}
				} catch (e) {
					this.result = null;
					this.anim = null;
					app.addPopupMessage("That picture couldn't be converted: " + e.message);
				}
				this.render();
			},
			// Shows the picture being looked at (a new one replaces the old).
			toggle: function () {
				var state = load();
				if (this.result) {
					save({ src: this.result.src, on: true });
					this.result = null;
				} else {
					save({ src: state.src, on: !(state.on && state.src) });
				}
				this.render();
			},
			seeInGame: function () {
				var src = (this.result && this.result.src) || load().src;
				if (!src) return;
				save({ src: src, on: true });
				this.result = null;
				app.send('/avatartestbattle');
				this.close();
			},
			download: function () {
				var src = (this.result && this.result.src) || load().src;
				if (!src) return;
				var a = document.createElement('a');
				a.href = src;
				a.download = (ownId() || 'avatar') + '-avatar.' + (/^data:image\/gif/.test(src) ? 'gif' : 'png');
				document.body.appendChild(a);
				a.click();
				document.body.removeChild(a);
			},
			clear: function () {
				this.result = null;
				this.image = null;
				this.gif = null;
				this.anim = null;
				save(null);
				this.render();
			},
		});
		return StationPopup;
	}

	function openStation() {
		var P = makeStation();
		if (P && window.app && app.addPopup) app.addPopup(P, { sourceEl: null });
	}
	window.velvetAvatarTest = { open: openStation, make: makeAvatar, active: active, readGif: readGif, animate: makeAnimation, encodeGif: encodeGif };

	// The client's classes arrive over several scripts; keep trying until every hook is in.
	var tries = 0;
	(function attach() {
		var done = [installResolve(), installBattle(), installOptions(), installAvatarsPopup(), installCommand(), installObserver()];
		var all = done.every(Boolean);
		if (all) { applyEverywhere(); return; }
		if (++tries < 120) setTimeout(attach, 500);
	})();
})();
