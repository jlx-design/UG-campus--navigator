// Draws building name boards into one texture atlas (navy board, white capitals, like the halls' real signs).
export class SignAtlas {
  canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; slots = new Map<string, [number, number, number, number]>(); n = 0;
  constructor(public W = 1024, public H = 1024, public cw = 512, public ch = 80) {
    this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = H; this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#ffffff'; this.ctx.fillRect(0, 0, W, H);
  }
  get = (name: string, crest = false): [number, number, number, number] | null => {
    const key = (crest ? '§' : '') + name.trim(); if (!name.trim()) return null;
    const have = this.slots.get(key); if (have) return have;
    const cols = Math.floor(this.W / this.cw), rows = Math.floor(this.H / this.ch); if (this.n >= cols * rows) return null;
    const x = (this.n % cols) * this.cw, y = Math.floor(this.n / cols) * this.ch; this.n++;
    const c = this.ctx; c.fillStyle = '#1c2f6b'; c.fillRect(x + 2, y + 2, this.cw - 4, this.ch - 4);
    c.strokeStyle = '#d9b64a'; c.lineWidth = 3; c.strokeRect(x + 6, y + 6, this.cw - 12, this.ch - 12);
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    let x0 = x, w0 = this.cw;
    if (crest) { // white panel with a simple blue shield, like the boards at the halls
      c.fillStyle = '#ffffff'; c.fillRect(x + 6, y + 6, this.ch - 12, this.ch - 12);
      c.fillStyle = '#1c2f6b'; const sx = x + this.ch / 2, sy = y + 16; c.beginPath(); c.moveTo(sx - 18, sy); c.lineTo(sx + 18, sy); c.lineTo(sx + 18, sy + 26); c.quadraticCurveTo(sx, sy + 50, sx - 18, sy + 26); c.closePath(); c.fill();
      c.fillStyle = '#ffffff'; c.fillRect(sx - 8, sy + 8, 16, 3); c.fillRect(sx - 8, sy + 15, 16, 3);
      x0 = x + this.ch; w0 = this.cw - this.ch; }
    c.fillStyle = '#ffffff';
    const words = name.trim().toUpperCase(); const lines = crest && / HALL$/.test(words) ? [words.replace(/ HALL$/, ''), 'HALL'] : [words];
    let fs = lines.length > 1 ? 30 : 40; const fit = () => { c.font = `700 ${fs}px Arial, Helvetica, sans-serif`; return lines.every(l => c.measureText(l).width < w0 - 30); };
    while (!fit() && fs > 12) fs -= 2;
    lines.forEach((l, i) => c.fillText(l, x0 + w0 / 2, y + this.ch / 2 + (i - (lines.length - 1) / 2) * fs * 1.05 + 2));
    const uv: [number, number, number, number] = [x / this.W, y / this.H, (x + this.cw) / this.W, (y + this.ch) / this.H];
    this.slots.set(key, uv); return uv;
  };
}
