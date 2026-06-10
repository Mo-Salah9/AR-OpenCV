class ARRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.classColors = {};
        this.palette = [
            '#00ff88', '#00ccff', '#ff6600', '#ff00cc',
            '#ffcc00', '#cc00ff', '#00ffcc', '#ff4488',
            '#88ff00', '#ff8800'
        ];
        this.paletteIdx = 0;
    }

    resize(w, h) {
        this.canvas.width = w;
        this.canvas.height = h;
    }

    colorFor(label) {
        if (!this.classColors[label]) {
            this.classColors[label] = this.palette[this.paletteIdx++ % this.palette.length];
        }
        return this.classColors[label];
    }

    clear() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    // predictions: [{class, score, bbox:[x,y,w,h]}]
    // scaleX/Y: canvas-to-video scale factors
    draw(predictions, scaleX, scaleY) {
        this.clear();
        for (const p of predictions) {
            const [x, y, w, h] = p.bbox;
            const sx = x * scaleX, sy = y * scaleY;
            const sw = w * scaleX, sh = h * scaleY;
            const color = this.colorFor(p.class);
            const label = `${p.class}  ${Math.round(p.score * 100)}%`;

            this._drawBox(sx, sy, sw, sh, color);
            this._drawCorners(sx, sy, sw, sh, color);
            this._drawLabel(label, sx, sy, color);
        }
    }

    _drawBox(x, y, w, h, color) {
        const ctx = this.ctx;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = color + '1a';
        ctx.fillRect(x, y, w, h);
        ctx.restore();
    }

    _drawCorners(x, y, w, h, color) {
        const ctx = this.ctx;
        const len = Math.min(22, w * 0.22, h * 0.22);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.lineCap = 'square';

        const corners = [
            // [startX, startY, endX1, endY1, endX2, endY2]
            [x,     y,     x + len, y,       x,       y + len],
            [x + w, y,     x+w-len, y,       x + w,   y + len],
            [x,     y + h, x + len, y + h,   x,       y+h-len],
            [x + w, y + h, x+w-len, y + h,   x + w,   y+h-len],
        ];

        for (const [ox, oy, ex1, ey1, ex2, ey2] of corners) {
            ctx.beginPath();
            ctx.moveTo(ex1, ey1);
            ctx.lineTo(ox, oy);
            ctx.lineTo(ex2, ey2);
            ctx.stroke();
        }
        ctx.restore();
    }

    _drawLabel(text, x, y, color) {
        const ctx = this.ctx;
        const fs = Math.max(13, Math.min(17, this.canvas.width / 50));
        const pad = 6;
        ctx.font = `bold ${fs}px 'Courier New', monospace`;
        const tw = ctx.measureText(text).width;
        const bh = fs + pad * 2;
        const by = Math.max(0, y - bh);

        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(x, by, tw + pad * 2, bh);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, by, tw + pad * 2, bh);
        ctx.fillStyle = color;
        ctx.fillText(text, x + pad, by + fs + pad * 0.5);
        ctx.restore();
    }
}
