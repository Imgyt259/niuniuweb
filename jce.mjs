// minimal JCE decoder -> JS values
const MAX_DEPTH = 32;
const MAX_COLLECTION = 65536;
const MAX_BYTES = 16 * 1024 * 1024;

export class R {
  constructor(buf) {
    this.b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    this.p = 0;
    this.depth = 0;
  }
  ensure(n) {
    if (!Number.isSafeInteger(n) || n < 0 || n > this.b.length - this.p) {
      throw new RangeError(`JCE bounds at ${this.p} need ${n} len ${this.b.length}`);
    }
  }
  enter() {
    if (++this.depth > MAX_DEPTH) {
      this.depth--;
      throw new RangeError(`JCE max depth ${MAX_DEPTH} exceeded at ${this.p}`);
    }
  }
  u8() {
    if (this.p >= this.b.length) throw new RangeError(`JCE EOF at ${this.p}`);
    return this.b[this.p++];
  }
  i16() { this.ensure(2); const v = this.b.readInt16BE(this.p); this.p += 2; return v; }
  i32() { this.ensure(4); const v = this.b.readInt32BE(this.p); this.p += 4; return v; }
  i64() { this.ensure(8); const v = this.b.readBigInt64BE(this.p); this.p += 8; return v; }
  hdr() {
    const t = this.u8();
    let tag = t >> 4;
    const type = t & 15;
    if (tag === 15) tag = this.u8();
    return { tag, type };
  }
  readCount(max, minBytesPerItem = 1) {
    const n = this.readIntVal();
    if (!Number.isSafeInteger(n) || n < 0 || n > max || n * minBytesPerItem > this.b.length - this.p) {
      throw new RangeError(`JCE invalid length ${n} at ${this.p} rem ${this.b.length - this.p}`);
    }
    return n;
  }
  val(type, tag) {
    switch (type) {
      case 0: return this.u8();
      case 1: return this.i16();
      case 2: return this.i32();
      case 3: return this.i64();
      case 4: { this.ensure(4); const v = this.b.readFloatBE(this.p); this.p += 4; return v; }
      case 5: { this.ensure(8); const v = this.b.readDoubleBE(this.p); this.p += 8; return v; }
      case 6: { const n = this.u8(); this.ensure(n); const s = this.b.subarray(this.p, this.p + n); this.p += n; return s; }
      case 7: {
        const n = this.i32();
        if (n < 0 || n > MAX_BYTES) throw new RangeError(`JCE string4 length ${n} at ${this.p}`);
        this.ensure(n);
        const s = this.b.subarray(this.p, this.p + n);
        this.p += n;
        return s;
      }
      case 8: {
        const n = this.readCount(MAX_COLLECTION, 2);
        this.enter();
        try {
          const m = {};
          for (let i = 0; i < n; i++) {
            const k = String(this.one());
            const v = this.one();
            if (k === '__proto__') Object.defineProperty(m, k, { value: v, enumerable: true, writable: true, configurable: true });
            else m[k] = v;
          }
          return m;
        } finally {
          this.depth--;
        }
      }
      case 9: {
        const n = this.readCount(MAX_COLLECTION, 1);
        this.enter();
        try {
          const a = [];
          for (let i = 0; i < n; i++) a.push(this.one());
          return a;
        } finally {
          this.depth--;
        }
      }
      case 10: {
        this.enter();
        try {
          const o = {};
          while (this.p < this.b.length) {
            const { tag: t, type: ty } = this.hdr();
            if (ty === 11) return o;
            o[t] = this.val(ty, t);
          }
          throw new RangeError(`JCE unterminated struct at ${this.p}`);
        } finally {
          this.depth--;
        }
      }
      case 11: return undefined;
      case 12: return null;
      case 13: {
        this.u8();
        const n = this.readCount(MAX_BYTES, 1);
        const s = this.b.subarray(this.p, this.p + n);
        this.p += n;
        return s;
      }
      default: throw new Error('type? ' + type + ' at ' + this.p);
    }
  }
  readIntVal() {
    const { type } = this.hdr();
    switch (type) {
      case 12: return 0;
      case 0: return this.u8();
      case 1: return this.i16();
      case 2: return this.i32();
      case 3: return Number(this.i64());
      default: throw new RangeError(`JCE expected int length type ${type} at ${this.p}`);
    }
  }
  one() { const { tag, type } = this.hdr(); return this.val(type, tag); }
  all() {
    const out = {};
    while (this.p < this.b.length) {
      const { tag, type } = this.hdr();
      if (type === 11) continue;
      out[tag] = this.val(type, tag);
    }
    return out;
  }
}
