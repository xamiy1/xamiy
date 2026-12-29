/* XAMİY QR encoder — byte mode, ECC level L, versions 1-10, fixed mask 0.
   Compact self-contained encoder (no dependencies). window.XQR(text) -> PNG data URL.
   The core qrMatrix(text) is also exported for Node tests. */
(function () {
  'use strict';
  var CAPS = [17, 32, 53, 78, 106, 134, 154, 192, 230, 271]; // byte-mode capacities, ECC L, V1..V10
  var BLOCKS = { 1: [7, 1, 19, 0, 0], 2: [10, 1, 34, 0, 0], 3: [15, 1, 55, 0, 0], 4: [20, 1, 80, 0, 0], 5: [26, 1, 108, 0, 0], 6: [18, 2, 68, 0, 0], 7: [20, 2, 78, 0, 0], 8: [24, 2, 97, 0, 0], 9: [30, 2, 116, 0, 0], 10: [18, 2, 68, 2, 69] };
  var ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
  var REM = { 1: 0, 2: 7, 3: 7, 4: 7, 5: 7, 6: 7, 7: 0, 8: 0, 9: 0, 10: 0 };

  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); if (((y >>> i) & 1) !== 0) z ^= x; }
    return z;
  }
  function rsDivisor(deg) {
    var res = new Array(deg).fill(0); res[deg - 1] = 1;
    var root = 1;
    for (var i = 0; i < deg; i++) {
      for (var j = 0; j < res.length; j++) {
        res[j] = gfMul(res[j], root);
        if (j + 1 < res.length) res[j] ^= res[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return res;
  }
  function rsRemainder(data, divisor) {
    var res = new Array(divisor.length).fill(0);
    data.forEach(function (b) {
      var factor = b ^ res.shift();
      res.push(0);
      divisor.forEach(function (coef, i) { res[i] ^= gfMul(coef, factor); });
    });
    return res;
  }

  function qrMatrix(text) {
    var bytes = new TextEncoder().encode(String(text));
    var ver = -1;
    for (var i = 0; i < 10; i++) if (bytes.length <= CAPS[i]) { ver = i + 1; break; }
    if (ver < 0) throw new Error('qr: text too long (' + bytes.length + ' bytes)');
    var blk = BLOCKS[ver], eccPer = blk[0];
    var dataCwTotal = blk[1] * blk[2] + blk[3] * blk[4];
    var bits = [];
    function pushBits(val, len) { for (var k = len - 1; k >= 0; k--) bits.push((val >>> k) & 1); }
    pushBits(0x4, 4);
    pushBits(bytes.length, ver <= 9 ? 8 : 16);
    bytes.forEach(function (b) { pushBits(b, 8); });
    var capBits = dataCwTotal * 8;
    pushBits(0, Math.min(4, capBits - bits.length));
    while (bits.length % 8) bits.push(0);
    var data = [];
    for (var bi = 0; bi < bits.length; bi += 8) { var v = 0; for (var bj = 0; bj < 8; bj++) v = (v << 1) | bits[bi + bj]; data.push(v); }
    for (var p = 0xec; data.length < dataCwTotal; p ^= 0xec ^ 0x11) data.push(p);
    var divisor = rsDivisor(eccPer);
    var blocks = [], off = 0;
    function mkBlock(len) { var d = data.slice(off, off + len); off += len; return { d: d, e: rsRemainder(d, divisor) }; }
    for (var b1 = 0; b1 < blk[1]; b1++) blocks.push(mkBlock(blk[2]));
    for (var b2 = 0; b2 < blk[3]; b2++) blocks.push(mkBlock(blk[4]));
    var finalBits = [];
    function pushByte(v) { for (var k = 7; k >= 0; k--) finalBits.push((v >>> k) & 1); }
    var maxLen = Math.max.apply(null, blocks.map(function (b) { return b.d.length; }));
    for (var ii = 0; ii < maxLen; ii++) blocks.forEach(function (b) { if (ii < b.d.length) pushByte(b.d[ii]); });
    for (var ei = 0; ei < eccPer; ei++) blocks.forEach(function (b) { pushByte(b.e[ei]); });
    for (var ri = 0; ri < REM[ver]; ri++) finalBits.push(0);

    var size = ver * 4 + 17;
    var m = [], fn = [];
    for (var ry = 0; ry < size; ry++) { m.push(new Array(size).fill(0)); fn.push(new Array(size).fill(false)); }
    function set(x, y, val) { if (x >= 0 && x < size && y >= 0 && y < size) { m[y][x] = val; fn[y][x] = true; } }
    function finder(x0, y0) {
      for (var dy = -1; dy <= 7; dy++) for (var dx = -1; dx <= 7; dx++) {
        var edge = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6 && (dx === 0 || dx === 6 || dy === 0 || dy === 6);
        var core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        set(x0 + dx, y0 + dy, (edge || core) ? 1 : 0);
      }
    }
    finder(0, 0); finder(size - 7, 0); finder(0, size - 7);
    for (var ti = 8; ti < size - 8; ti++) { set(ti, 6, ti % 2 === 0 ? 1 : 0); set(6, ti, ti % 2 === 0 ? 1 : 0); }
    ALIGN[ver].forEach(function (a) {
      ALIGN[ver].forEach(function (b) {
        if ((a === 6 && b === 6) || (a === 6 && b === size - 7) || (a === size - 7 && b === 6)) return;
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
          set(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0);
        }
      });
    });
    if (ver >= 7) {
      var rem = ver;
      for (var vi = 0; vi < 12; vi++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      var vbits = (ver << 12) | rem;
      for (var ii2 = 0; ii2 < 18; ii2++) {
        var bit = (vbits >>> ii2) & 1;
        var ax = size - 11 + (ii2 % 3), ay = Math.floor(ii2 / 3);
        set(ax, ay, bit); set(ay, ax, bit);
      }
    }
    // format bits: ECC L (01), mask 0
    var fdata = (1 << 3) | 0, frem = fdata;
    for (var fi = 0; fi < 10; fi++) frem = (frem << 1) ^ ((frem >>> 9) * 0x537);
    var fbits = ((fdata << 10) | frem) ^ 0x5412;
    function fbit(i) { return (fbits >>> i) & 1; }
    for (var i0 = 0; i0 <= 5; i0++) set(8, i0, fbit(i0));
    set(8, 7, fbit(6)); set(8, 8, fbit(7)); set(7, 8, fbit(8));
    for (var i9 = 9; i9 < 15; i9++) set(14 - i9, 8, fbit(i9));
    for (var i8 = 0; i8 < 8; i8++) set(size - 1 - i8, 8, fbit(i8));
    for (var i15 = 8; i15 < 15; i15++) set(8, size - 15 + i15, fbit(i15));
    set(8, size - 8, 1);
    // data placement, mask 0
    var bitIdx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var j = 0; j < 2; j++) {
          var x = right - j;
          var upward = ((right + 1) & 2) === 0;
          var y = upward ? size - 1 - vert : vert;
          if (!fn[y][x]) {
            var bit = bitIdx < finalBits.length ? finalBits[bitIdx++] : 0;
            if ((x + y) % 2 === 0) bit ^= 1;
            m[y][x] = bit;
          }
        }
      }
    }
    return m;
  }

  function qrDataUrl(text, modulePx) {
    var matrix = qrMatrix(text);
    var size = matrix.length, quiet = 4, px = modulePx || 8;
    var dim = (size + quiet * 2) * px;
    var cv = document.createElement('canvas');
    cv.width = dim; cv.height = dim;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#000000';
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      if (matrix[y][x]) ctx.fillRect((x + quiet) * px, (y + quiet) * px, px, px);
    }
    return cv.toDataURL('image/png');
  }

  var api = { matrix: qrMatrix, dataUrl: qrDataUrl };
  if (typeof window !== 'undefined') {
    window.XQR = function (text) { try { return qrDataUrl(text); } catch (e) { return null; } };
    window.XQRMatrix = qrMatrix;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
