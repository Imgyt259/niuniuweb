(function (root) {
  'use strict';

  const MAX_DEPTH = 32;
  const MAX_COLLECTION = 65536;
  const MAX_BYTES = 4 * 1024 * 1024;
  const DEFAULT_WS_URL = 'wss://cdnws.api.huya.com';
  const HEARTBEAT_MS = 25000;
  const MAX_SEEN_IDS = 2048;

  const textDecoder = new TextDecoder('utf-8');
  const textEncoder = new TextEncoder();

  function toUint8(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    return new Uint8Array(0);
  }

  function bytesToStr(val) {
    if (val == null) return '';
    if (typeof val === 'string') return val;
    if (val instanceof Uint8Array) return textDecoder.decode(val);
    return String(val);
  }

  class JceReader {
    constructor(buf) {
      this.b = toUint8(buf);
      this.dv = new DataView(this.b.buffer, this.b.byteOffset, this.b.byteLength);
      this.p = 0;
      this.depth = 0;
    }

    ensure(n) {
      if (!Number.isSafeInteger(n) || n < 0 || n > this.b.length - this.p) {
        throw new RangeError('JCE bounds exceeded');
      }
    }

    enter() {
      if (++this.depth > MAX_DEPTH) {
        this.depth--;
        throw new RangeError('JCE max depth exceeded');
      }
    }

    u8() {
      if (this.p >= this.b.length) throw new RangeError('JCE EOF');
      return this.b[this.p++];
    }

    i8() {
      this.ensure(1);
      const v = this.dv.getInt8(this.p);
      this.p += 1;
      return v;
    }

    i16() {
      this.ensure(2);
      const v = this.dv.getInt16(this.p, false);
      this.p += 2;
      return v;
    }

    i32() {
      this.ensure(4);
      const v = this.dv.getInt32(this.p, false);
      this.p += 4;
      return v;
    }

    i64() {
      this.ensure(8);
      const hi = this.dv.getInt32(this.p, false);
      const lo = this.dv.getUint32(this.p + 4, false);
      this.p += 8;
      return hi * 4294967296 + lo;
    }

    hdr() {
      const t = this.u8();
      let tag = t >> 4;
      const type = t & 15;
      if (tag === 15) tag = this.u8();
      return { tag, type };
    }

    readIntVal() {
      const t = this.u8();
      const type = t & 15;
      if ((t >> 4) === 15) this.u8();
      switch (type) {
        case 12: return 0;
        case 0: return this.i8();
        case 1: return this.i16();
        case 2: return this.i32();
        case 3: return this.i64();
        default: throw new RangeError('JCE expected int');
      }
    }

    readCount(max, minBytesPerItem) {
      const n = this.readIntVal();
      if (!Number.isSafeInteger(n) || n < 0 || n > max || n * minBytesPerItem > this.b.length - this.p) {
        throw new RangeError('JCE invalid collection length');
      }
      return n;
    }

    val(type) {
      switch (type) {
        case 0: return this.i8();
        case 1: return this.i16();
        case 2: return this.i32();
        case 3: return this.i64();
        case 4: {
          this.ensure(4);
          const v = this.dv.getFloat32(this.p, false);
          this.p += 4;
          return v;
        }
        case 5: {
          this.ensure(8);
          const v = this.dv.getFloat64(this.p, false);
          this.p += 8;
          return v;
        }
        case 6: {
          const n = this.u8();
          this.ensure(n);
          const s = this.b.subarray(this.p, this.p + n);
          this.p += n;
          return s;
        }
        case 7: {
          const n = this.i32();
          if (n < 0 || n > MAX_BYTES) throw new RangeError('JCE invalid string4 length');
          this.ensure(n);
          const s = this.b.subarray(this.p, this.p + n);
          this.p += n;
          return s;
        }
        case 8: {
          const n = this.readCount(MAX_COLLECTION, 2);
          this.enter();
          try {
            const m = Object.create(null);
            for (let i = 0; i < n; i++) {
              const k = bytesToStr(this.one());
              m[k] = this.one();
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
            const arr = [];
            for (let i = 0; i < n; i++) arr.push(this.one());
            return arr;
          } finally {
            this.depth--;
          }
        }
        case 10: {
          this.enter();
          try {
            const o = Object.create(null);
            while (this.p < this.b.length) {
              const { tag, type: ty } = this.hdr();
              if (ty === 11) return o;
              o[tag] = this.val(ty);
            }
            throw new RangeError('JCE unterminated struct');
          } finally {
            this.depth--;
          }
        }
        case 11: return undefined;
        case 12: return 0;
        case 13: {
          this.u8();
          const n = this.readCount(MAX_BYTES, 1);
          this.ensure(n);
          const s = this.b.subarray(this.p, this.p + n);
          this.p += n;
          return s;
        }
        default:
          throw new RangeError('JCE unknown type ' + type);
      }
    }

    one() {
      const { type } = this.hdr();
      return this.val(type);
    }

    struct() {
      const o = Object.create(null);
      while (this.p < this.b.length) {
        const { tag, type } = this.hdr();
        if (type === 11) break;
        o[tag] = this.val(type);
      }
      return o;
    }
  }

  function writeTagHead(out, tag, type) {
    if (tag < 15) {
      out.push((tag << 4) | type);
    } else {
      out.push((15 << 4) | type, tag & 0xff);
    }
  }

  function writeInt(out, tag, n) {
    const v = Math.trunc(Number(n) || 0);
    if (v === 0) {
      writeTagHead(out, tag, 12);
    } else if (v >= -128 && v <= 127) {
      writeTagHead(out, tag, 0);
      out.push(v & 0xff);
    } else if (v >= -32768 && v <= 32767) {
      writeTagHead(out, tag, 1);
      out.push((v >> 8) & 0xff, v & 0xff);
    } else {
      writeTagHead(out, tag, 2);
      out.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
    }
  }

  function writeBytes(out, tag, bytes) {
    const u8 = toUint8(bytes);
    writeTagHead(out, tag, 13);
    out.push(0);
    writeInt(out, 0, u8.length);
    for (let i = 0; i < u8.length; i++) out.push(u8[i]);
  }

  function encodeCmd(cmdType, payload) {
    const out = [];
    writeInt(out, 0, cmdType);
    if (payload && payload.length) {
      writeBytes(out, 1, payload);
    }
    return new Uint8Array(out);
  }

  function encodeHeartbeat() {
    return encodeCmd(20, null);
  }

  function encodeSubscribe(presenterUid) {
    const uid = String(presenterUid || '').trim();
    if (!/^\d{1,20}$/.test(uid)) return null;
    const groups = [`live:${uid}`, `chat:${uid}`];
    const body = [0x09, 0x00, groups.length];
    for (const g of groups) {
      const b = textEncoder.encode(g);
      body.push(0x06, b.length);
      for (let i = 0; i < b.length; i++) body.push(b[i]);
    }
    body.push(0x16, 0x00);
    return encodeCmd(16, new Uint8Array(body));
  }

  function formatColorHex(rawColor) {
    const n = Number(rawColor);
    if (!Number.isFinite(n) || n <= 0 || n > 0xffffff) return '';
    return '#' + Math.floor(n).toString(16).padStart(6, '0');
  }

  function decodeChatBody(body, msgId) {
    const m = new JceReader(body).struct();
    const content = bytesToStr(m[3]).trim();
    if (!content) return null;
    const u = m[0] && typeof m[0] === 'object' ? m[0] : null;
    const nick = u ? bytesToStr(u[2]).trim() : '';
    const fmt = m[6] && typeof m[6] === 'object' ? m[6] : null;
    const color = fmt ? formatColorHex(fmt[0]) : '';
    return {
      id: msgId != null ? String(msgId) : '',
      nick: nick || '水友',
      content: content.slice(0, 120),
      color,
      ts: Date.now(),
    };
  }

  function decodeWsFrame(buffer) {
    const messages = [];
    let event = 'data';
    try {
      const c = new JceReader(buffer).struct();
      const cmdType = Number(c[0] ?? 0);
      if (cmdType === 17) return { event: 'sub_ack', messages };
      if (cmdType === 21) return { event: 'hb_ack', messages };
      const payload = toUint8(c[1]);
      if (!payload.length) return { event, messages };

      if (cmdType === 7) {
        const r = new JceReader(payload).struct();
        const uri = Number(r[1] ?? 0);
        if (uri === 1400 && r[2]) {
          const msg = decodeChatBody(r[2], r[5]);
          if (msg) messages.push(msg);
        }
      } else if (cmdType === 22) {
        const r = new JceReader(payload).struct();
        const items = Array.isArray(r[1]) ? r[1] : [];
        for (const it of items) {
          if (!it || typeof it !== 'object') continue;
          const uri = Number(it[0] ?? 0);
          if (uri === 1400 && it[1]) {
            const msg = decodeChatBody(it[1], it[2]);
            if (msg) messages.push(msg);
          }
        }
      }
    } catch {
      return { event: 'error', messages: [] };
    }
    return { event, messages };
  }

  function createClient({ presenterUid, wsUrl = DEFAULT_WS_URL, onMessage, onStatus } = {}) {
    const subFrame = encodeSubscribe(presenterUid);
    const hbFrame = encodeHeartbeat();
    let ws = null;
    let closed = false;
    let hbTimer = null;
    let reconnectTimer = null;
    let backoffMs = 2000;
    const seenIds = new Set();

    function emitStatus(st) {
      if (typeof onStatus === 'function') {
        try { onStatus(st); } catch {}
      }
    }

    function rememberId(id) {
      if (!id || id === '0') return false;
      if (seenIds.has(id)) return true;
      seenIds.add(id);
      if (seenIds.size > MAX_SEEN_IDS) {
        const first = seenIds.values().next().value;
        if (first !== undefined) seenIds.delete(first);
      }
      return false;
    }

    function clearTimers() {
      if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    }

    function scheduleReconnect() {
      if (closed) return;
      clearTimers();
      const delay = Math.min(30000, backoffMs);
      backoffMs = Math.min(30000, backoffMs * 2);
      reconnectTimer = setTimeout(() => {
        if (!closed) connect();
      }, delay);
    }

    function connect() {
      if (closed || !subFrame) return;
      if (typeof WebSocket === 'undefined') {
        emitStatus('unsupported');
        return;
      }
      clearTimers();
      emitStatus('connecting');
      try {
        ws = new WebSocket(wsUrl);
        ws.binaryType = 'arraybuffer';
      } catch {
        emitStatus('error');
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (closed) {
          try { ws.close(); } catch {}
          return;
        }
        backoffMs = 2000;
        try {
          ws.send(subFrame);
          emitStatus('connected');
        } catch {
          emitStatus('error');
        }
        hbTimer = setInterval(() => {
          if (closed || !ws || ws.readyState !== WebSocket.OPEN) return;
          try { ws.send(hbFrame); } catch {}
        }, HEARTBEAT_MS);
      };

      ws.onmessage = (ev) => {
        if (closed || !ev || !ev.data) return;
        const decoded = decodeWsFrame(ev.data);
        for (const msg of decoded.messages) {
          if (msg.id && rememberId(msg.id)) continue;
          if (typeof onMessage === 'function') {
            try { onMessage(msg); } catch {}
          }
        }
      };

      ws.onerror = () => {
        if (!closed) emitStatus('error');
      };

      ws.onclose = () => {
        if (!closed) {
          emitStatus('disconnected');
          scheduleReconnect();
        }
      };
    }

    function close() {
      closed = true;
      clearTimers();
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        try { ws.close(); } catch {}
        ws = null;
      }
      seenIds.clear();
      emitStatus('closed');
    }

    connect();
    return { close };
  }

  root.NNHuyaDanmaku = {
    JceReader,
    encodeCmd,
    encodeHeartbeat,
    encodeSubscribe,
    decodeWsFrame,
    createClient,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
