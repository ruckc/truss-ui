import { inflateSync } from 'node:zlib';

/** Decode an 8-bit, non-interlaced RGB(A) PNG (what Playwright writes) into raw pixels. */
export function decodePng(buf: Buffer): { w: number; h: number; bpp: number; px: Buffer } {
	let pos = 8;
	let w = 0, h = 0, bpp = 4;
	const idat: Buffer[] = [];
	while (pos < buf.length) {
		const len = buf.readUInt32BE(pos);
		const type = buf.toString('ascii', pos + 4, pos + 8);
		const data = buf.subarray(pos + 8, pos + 8 + len);
		if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bpp = data[9] === 2 ? 3 : 4; }
		else if (type === 'IDAT') idat.push(data);
		pos += 12 + len;
	}
	const raw = inflateSync(Buffer.concat(idat));
	const stride = w * bpp;
	const px = Buffer.alloc(h * stride);
	for (let y = 0; y < h; y++) {
		const f = raw[y * (stride + 1)];
		const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
		for (let x = 0; x < stride; x++) {
			const a = x >= bpp ? px[y * stride + x - bpp] : 0;
			const b = y > 0 ? px[(y - 1) * stride + x] : 0;
			const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
			let v = line[x];
			if (f === 1) v += a;
			else if (f === 2) v += b;
			else if (f === 3) v += (a + b) >> 1;
			else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
			px[y * stride + x] = v & 255;
		}
	}
	return { w, h, bpp, px };
}

/** How two PNGs differ: the number of pixels that differ at all, and the largest channel difference. */
export function pngDiff(a: Buffer, b: Buffer): { pixels: number; maxDelta: number } {
	const A = decodePng(a), B = decodePng(b);
	if (A.w !== B.w || A.h !== B.h) return { pixels: Infinity, maxDelta: 255 };
	let pixels = 0, maxDelta = 0;
	for (let i = 0; i < A.w * A.h; i++) {
		let d = 0;
		for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(A.px[i * A.bpp + k] - B.px[i * B.bpp + k]));
		if (d) { pixels++; maxDelta = Math.max(maxDelta, d); }
	}
	return { pixels, maxDelta };
}
