// WebSocket для локальной разработки: в Node нет своего сервера WebSocket, а ставить пакеты ради него не хочется.
// Умеет ровно то, что нужно комнатам Vibelock: текстовые сообщения одним кадром, ping, close. На сервере не используется.
import { createHash } from 'node:crypto';
import { Room, ROOM_CODE } from './vibelock.js';

class Socket extends EventTarget {
  constructor(raw) {
    super(); this.raw = raw; this.data = Buffer.alloc(0);
    raw.setNoDelay(true);
    raw.on('data', (b) => this.read(b));
    raw.on('error', () => raw.destroy());
    raw.on('end', () => raw.end());
    raw.on('close', () => this.dispatchEvent(new Event('close')));
  }
  frame(code, body) {
    if (this.raw.destroyed || this.raw.writableEnded) return;
    const n = body.length, head = Buffer.alloc(n < 126 ? 2 : n < 65536 ? 4 : 10);
    head[0] = 128 | code;
    if (n < 126) head[1] = n; else if (n < 65536) { head[1] = 126; head.writeUInt16BE(n, 2); } else { head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
    this.raw.write(Buffer.concat([head, body]));
  }
  send(text) { this.frame(1, Buffer.from(text)); }
  close() { this.frame(8, Buffer.alloc(0)); this.raw.end(); }
  read(b) {
    this.data = Buffer.concat([this.data, b]);
    while (this.data.length >= 2) {
      const code = this.data[0] & 15; let n = this.data[1] & 127, at = 2;
      if (!(this.data[1] & 128) || n === 127) return this.raw.destroy();
      if (n === 126) { if (this.data.length < 4) return; n = this.data.readUInt16BE(2); at = 4; }
      if (this.data.length < at + 4 + n) return;
      const body = Buffer.from(this.data.subarray(at + 4, at + 4 + n)).map((v, i) => v ^ this.data[at + (i % 4)]);
      this.data = this.data.subarray(at + 4 + n);
      if (code === 8) return this.close();
      if (code === 9) this.frame(10, body);
      if (code === 1) this.dispatchEvent(new MessageEvent('message', { data: body.toString() }));
    }
  }
}

const rooms = new Map();
export function vibelockUpgrade(times) {
  return (req, raw) => {
    const code = new URL(req.url, 'http://x').pathname.replace(/^\/api/, '').replace(/^\/vibelock\//, '');
    if (!ROOM_CODE.test(code)) return raw.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    raw.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    if (!rooms.has(code)) rooms.set(code, new Room(times));
    rooms.get(code).connect(new Socket(raw));
  };
}
