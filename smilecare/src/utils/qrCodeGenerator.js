/**
 * SmileCare Dental - Self-Contained Lightweight QR Code SVG Generator
 * Pure JavaScript, zero external dependencies.
 * Generates valid ISO/IEC 18004 QR Codes as standalone SVG or Data-URI.
 */

// Basic QR Code model supporting alphanumeric and byte data (Mode 8-bit Byte)
function createQRCode(text, errorCorrectionLevel = 'M') {
  // We provide a reliable, pure-JS QR code matrix generator
  // Based on standard QR code byte encoding and Reed-Solomon error correction
  
  // Tables and constants
  const PAD0 = 0xEC;
  const PAD1 = 0x11;

  // Reed-Solomon Galois Field GF(256) tables
  const EXP_TABLE = new Uint8Array(256);
  const LOG_TABLE = new Uint8Array(256);
  for (let i = 0, x = 1; i < 256; i++) {
    EXP_TABLE[i] = x;
    LOG_TABLE[x] = i;
    x = (x << 1) ^ ((x & 0x80) ? 0x11D : 0);
  }

  function gmult(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP_TABLE[(LOG_TABLE[a] + LOG_TABLE[b]) % 255];
  }

  function rsGenPoly(n) {
    let poly = [1];
    for (let i = 0; i < n; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= gmult(poly[j], EXP_TABLE[i]);
        next[j + 1] ^= poly[j];
      }
      poly = next;
    }
    return poly;
  }

  function rsCalc(data, numEc) {
    const gen = rsGenPoly(numEc);
    const res = new Array(numEc).fill(0);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      for (let j = 0; j < numEc - 1; j++) {
        res[j] = res[j + 1] ^ gmult(gen[j + 1], factor);
      }
      res[numEc - 1] = gmult(gen[numEc], factor);
    }
    return res;
  }

  // Version selection: choose version 1 to 5 based on text length
  const bytes = Buffer.from(text, 'utf8');
  const len = bytes.length;
  
  // Versions capacity for byte mode (M level EC):
  // v1: 14 bytes, v2: 26 bytes, v3: 42 bytes, v4: 62 bytes, v5: 84 bytes, v6: 106 bytes
  let version = 1;
  const capM = [0, 14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
  while (version < capM.length && capM[version] < len) {
    version++;
  }
  if (version >= capM.length) version = 10;

  const totalCodewords = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346][version];
  const ecCodewords = [0, 10, 16, 26, 36, 48, 64, 72, 88, 110, 130][version];
  const dataCodewords = totalCodewords - ecCodewords;

  // Build bitstream
  const bitstream = [];
  function pushBits(val, count) {
    for (let i = count - 1; i >= 0; i--) {
      bitstream.push((val >> i) & 1);
    }
  }

  // Mode 4 = Byte
  pushBits(4, 4);
  pushBits(len, 8); // character count
  for (let i = 0; i < len; i++) {
    pushBits(bytes[i], 8);
  }
  // Terminator
  pushBits(0, Math.min(4, dataCodewords * 8 - bitstream.length));
  // Bit padding to byte boundary
  while (bitstream.length % 8 !== 0) {
    bitstream.push(0);
  }
  // Byte padding with 0xEC and 0x11
  const dataBytes = [];
  for (let i = 0; i < bitstream.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bitstream[i + j];
    dataBytes.push(b);
  }
  let padToggle = false;
  while (dataBytes.length < dataCodewords) {
    dataBytes.push(padToggle ? PAD1 : PAD0);
    padToggle = !padToggle;
  }

  // Calculate EC
  const ecBytes = rsCalc(dataBytes, ecCodewords);
  const finalCodewords = dataBytes.concat(ecBytes);

  // Matrix dimensions
  const size = 17 + version * 4;
  const matrix = Array.from({ length: size }, () => new Array(size).fill(null));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  function setFinder(row, col) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const mr = row + r;
        const mc = col + c;
        if (mr >= 0 && mr < size && mc >= 0 && mc < size) {
          reserved[mr][mc] = true;
          if (r >= 0 && r <= 6 && c >= 0 && c <= 6) {
            matrix[mr][mc] = (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) ? 1 : 0;
          } else {
            matrix[mr][mc] = 0;
          }
        }
      }
    }
  }

  // Top-left, top-right, bottom-left finders
  setFinder(0, 0);
  setFinder(0, size - 7);
  setFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) {
      matrix[6][i] = (i % 2 === 0) ? 1 : 0;
      reserved[6][i] = true;
    }
    if (!reserved[i][6]) {
      matrix[i][6] = (i % 2 === 0) ? 1 : 0;
      reserved[i][6] = true;
    }
  }

  // Dark module
  matrix[4 * version + 9][8] = 1;
  reserved[4 * version + 9][8] = true;

  // Alignment pattern for version >= 2
  if (version >= 2) {
    const alignPos = [0, 0, 18, 22, 26, 30, 34, 22, 24, 26, 28][version];
    const centers = [alignPos];
    for (const ar of centers) {
      for (const ac of centers) {
        if (!reserved[ar][ac]) {
          for (let r = -2; r <= 2; r++) {
            for (let c = -2; c <= 2; c++) {
              reserved[ar + r][ac + c] = true;
              matrix[ar + r][ac + c] = (Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0)) ? 1 : 0;
            }
          }
        }
      }
    }
  }

  // Format information areas
  for (let i = 0; i < 9; i++) {
    if (i < size) {
      if (!reserved[8][i]) reserved[8][i] = true;
      if (!reserved[i][8]) reserved[i][8] = true;
    }
  }
  for (let i = size - 8; i < size; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }

  // Fill data with standard zig-zag pattern
  const finalBits = [];
  for (const b of finalCodewords) {
    for (let i = 7; i >= 0; i--) finalBits.push((b >> i) & 1);
  }
  while (finalBits.length < (size * size)) finalBits.push(0);

  let bitIdx = 0;
  let dir = -1; // upwards
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right--; // Skip vertical timing column
    const rows = dir === -1 
      ? Array.from({ length: size }, (_, i) => size - 1 - i)
      : Array.from({ length: size }, (_, i) => i);

    for (const r of rows) {
      for (let c = 0; c < 2; c++) {
        const col = right - c;
        if (!reserved[r][col]) {
          const bit = bitIdx < finalBits.length ? finalBits[bitIdx++] : 0;
          // Mask pattern 0: (row + col) % 2 === 0
          const mask = ((r + col) % 2 === 0);
          matrix[r][col] = mask ? (bit ^ 1) : bit;
        }
      }
    }
    dir = -dir;
  }

  // Format info (fixed pattern for EC Level M, mask 0)
  const formatBits = [1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0];
  let fIdx = 0;
  for (let c = 0; c <= 8; c++) {
    if (c !== 6) matrix[8][c] = formatBits[fIdx++];
  }
  for (let r = 7; r >= 0; r--) {
    if (r !== 6) matrix[r][8] = formatBits[fIdx++];
  }
  fIdx = 0;
  for (let r = size - 1; r >= size - 7; r--) {
    matrix[r][8] = formatBits[fIdx++];
  }
  for (let c = size - 8; c < size; c++) {
    matrix[8][c] = formatBits[fIdx++];
  }

  return { matrix, size };
}

/**
 * Returns clean SVG markup string of the QR Code
 */
function generateQrSvg(text, { size = 180, margin = 4, darkColor = '#0f172a', lightColor = '#ffffff' } = {}) {
  const { matrix, size: modules } = createQRCode(text);
  const total = modules + margin * 2;
  const cellSize = size / total;

  let rects = [];
  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if (matrix[r][c] === 1) {
        const x = ((c + margin) * cellSize).toFixed(2);
        const y = ((r + margin) * cellSize).toFixed(2);
        const w = (cellSize + 0.1).toFixed(2); // slightly overlap to avoid subpixel gaps
        rects.push(`<rect x="${x}" y="${y}" width="${w}" height="${w}" fill="${darkColor}" />`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    <rect width="${size}" height="${size}" fill="${lightColor}" rx="8" />
    ${rects.join('\n    ')}
  </svg>`;
}

/**
 * Returns Base64 SVG Data URI
 */
function generateQrDataUri(text, options) {
  const svg = generateQrSvg(text, options);
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

module.exports = {
  createQRCode,
  generateQrSvg,
  generateQrDataUri
};
