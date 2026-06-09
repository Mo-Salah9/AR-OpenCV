class ARRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx    = canvas.getContext('2d');
        // Flash state toggles every 450ms for weapon blink effect
        this.flash = false;
        this._flashTimer = setInterval(() => { this.flash = !this.flash; }, 450);
    }

    destroy() { clearInterval(this._flashTimer); }

    resize(w, h) {
        this.canvas.width  = w;
        this.canvas.height = h;
    }

    clear() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    // analysis comes from SecurityAnalyzer.analyze()
    draw(predictions, analysis, scaleX, scaleY) {
        this.clear();
        if (!predictions.length) return;

        const unattendedKeys = new Set(analysis.unattended.map(b => this._key(b.bbox)));
        const weaponKeys     = new Set(analysis.weapons.map(w => this._key(w.bbox)));

        for (const p of predictions) {
            const key = this._key(p.bbox);
            const isWeapon     = weaponKeys.has(key);
            const isUnattended = unattendedKeys.has(key);
            const isBag        = SecurityAnalyzer.BAG_CLASSES.has(p.class);
            const isPerson     = p.class === 'person';

            let color, tag;

            if (isWeapon) {
                if (this.flash) continue;        // blink effect
                color = '#ff1133';
                tag   = `⚠ WEAPON: ${p.class.toUpperCase()}`;
            } else if (isUnattended) {
                color = '#ff6600';
                tag   = `⚠ UNATTENDED ${p.class.toUpperCase()}`;
            } else if (isPerson && analysis.crowded) {
                color = '#ff8800';
                tag   = `PERSON [CROWD]`;
            } else if (isPerson) {
                color = '#00aaff';
                tag   = `PERSON`;
            } else if (isBag) {
                color = '#cccc00';
                tag   = p.class.toUpperCase();
            } else {
                color = '#668899';
                tag   = p.class.toUpperCase();
            }

            const conf  = Math.round(p.score * 100);
            const label = `${tag}  ${conf}%`;

            const [x, y, w, h] = p.bbox;
            const sx = x * scaleX, sy = y * scaleY;
            const sw = w * scaleX, sh = h * scaleY;

            this._box(sx, sy, sw, sh, color);
            this._corners(sx, sy, sw, sh, color);
            this._label(label, sx, sy, color);
        }
    }

    _key([x, y, w, h]) {
        return `${Math.round(x)},${Math.round(y)}`;
    }

    _box(x, y, w, h, color) {
        const ctx = this.ctx;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth   = 1.5;
        ctx.shadowColor = color;
        ctx.shadowBlur  = 12;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = color + '18';
        ctx.fillRect(x, y, w, h);
        ctx.restore();
    }

    _corners(x, y, w, h, color) {
        const ctx = this.ctx;
        const len = Math.min(24, w * 0.2, h * 0.2);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth   = 3;
        ctx.shadowColor = color;
        ctx.shadowBlur  = 14;
        ctx.lineCap     = 'square';

        const pts = [
            [x,     y,     x+len, y,     x,     y+len],
            [x+w,   y,     x+w-len, y,   x+w,   y+len],
            [x,     y+h,   x+len, y+h,   x,     y+h-len],
            [x+w,   y+h,   x+w-len, y+h, x+w,   y+h-len],
        ];
        for (const [ox,oy,ax,ay,bx,by] of pts) {
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(ox, oy);
            ctx.lineTo(bx, by);
            ctx.stroke();
        }
        ctx.restore();
    }

    _label(text, x, y, color) {
        const ctx = this.ctx;
        const fs  = Math.max(11, Math.min(15, this.canvas.width / 70));
        const pad = 5;
        ctx.font  = `bold ${fs}px 'Courier New', monospace`;
        const tw  = ctx.measureText(text).width;
        const bh  = fs + pad * 2;
        const by  = Math.max(0, y - bh - 1);

        ctx.save();
        ctx.fillStyle   = 'rgba(0,0,0,0.78)';
        ctx.fillRect(x, by, tw + pad * 2, bh);
        ctx.strokeStyle = color;
        ctx.lineWidth   = 1;
        ctx.strokeRect(x, by, tw + pad * 2, bh);
        ctx.fillStyle   = color;
        ctx.fillText(text, x + pad, by + fs + pad * 0.5);
        ctx.restore();
    }
}
