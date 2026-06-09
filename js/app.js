class ARApp {
    constructor() {
        // DOM refs
        this.video       = document.getElementById('video');
        this.canvas      = document.getElementById('canvas');
        this.loadingEl   = document.getElementById('loading');
        this.loadingText = document.getElementById('loading-text');
        this.alertFlash  = document.getElementById('alert-flash');

        // HUD
        this.threatText  = document.getElementById('threat-text');
        this.clockEl     = document.getElementById('clock');
        this.modelStatus = document.getElementById('model-status');
        this.statPersons = document.getElementById('stat-persons');
        this.statBags    = document.getElementById('stat-bags');
        this.statWeapons = document.getElementById('stat-weapons');
        this.statFps     = document.getElementById('stat-fps');
        this.weaponRow   = document.getElementById('weapon-row');
        this.alertLogEl  = document.getElementById('alert-log');

        // Buttons
        this.startBtn    = document.getElementById('start-btn');
        this.xrBtn       = document.getElementById('xr-btn');
        this.muteBtn     = document.getElementById('mute-btn');
        this.clearLogBtn = document.getElementById('clear-log-btn');

        // Core modules
        this.detector  = new ObjectDetector();
        this.renderer  = new ARRenderer(this.canvas);
        this.analyzer  = new SecurityAnalyzer();

        // State
        this.stream    = null;
        this.running   = false;
        this.rafId     = null;
        this.xrSession = null;
        this.muted     = false;
        this.audioCtx  = null;

        // FPS
        this.fpsFrames = 0;
        this.fpsT0     = performance.now();
        this.lastLevel = 'CLEAR';

        this._init();
    }

    async _init() {
        this._tickClock();
        setInterval(() => this._tickClock(), 1000);

        try {
            await this.detector.load(msg => { this.loadingText.textContent = msg; });
            this.loadingEl.classList.add('hidden');
            this.modelStatus.textContent = '● MODEL READY';
            this.modelStatus.classList.add('ready');
            this.startBtn.disabled = false;
        } catch (err) {
            this.loadingEl.classList.add('hidden');
            this.modelStatus.textContent = '● MODEL ERROR: ' + err.message;
        }

        this.startBtn.addEventListener('click',   () => this._onStartClick());
        this.muteBtn.addEventListener('click',    () => this._toggleMute());
        this.clearLogBtn.addEventListener('click',() => this._clearLog());
        this.xrBtn.addEventListener('click',      () => this._enterXR());
        window.addEventListener('resize',         () => this._onResize());
        this._onResize();

        await this._checkXR();
    }

    // ── Clock ─────────────────────────────────────────────────────────────────
    _tickClock() {
        this.clockEl.textContent = new Date().toTimeString().slice(0, 8);
    }

    // ── Camera ────────────────────────────────────────────────────────────────
    _onStartClick() {
        if (this.running) this._stop(); else this._start();
    }

    async _start() {
        this.startBtn.disabled = true;
        try {
            this.stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
                audio: false
            });
            this.video.srcObject = this.stream;
            await new Promise(res => { this.video.onloadedmetadata = res; });
            await this.video.play();
            this._onResize();
            this.running = true;
            this.startBtn.textContent = '■ STOP';
            this.startBtn.classList.add('danger');
            this.startBtn.disabled = false;
            this._loop();
        } catch (err) {
            this.modelStatus.textContent = '● CAM ERROR: ' + err.message;
            this.startBtn.disabled = false;
        }
    }

    _stop() {
        this.running = false;
        if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
        if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
        this.video.srcObject = null;
        this.renderer.clear();
        this._setThreat({ level: 'CLEAR', personCount: 0, bagCount: 0, weaponCount: 0 });
        this.startBtn.textContent = '▶ START';
        this.startBtn.classList.remove('danger');
        this.alertFlash.className = '';
    }

    // ── Detection loop ────────────────────────────────────────────────────────
    async _loop() {
        if (!this.running) return;

        if (this.video.readyState >= 2) {
            const preds    = await this.detector.detect(this.video);
            const analysis = this.analyzer.analyze(preds);

            const sx = this.canvas.width  / (this.video.videoWidth  || 1);
            const sy = this.canvas.height / (this.video.videoHeight || 1);
            this.renderer.draw(preds, analysis, sx, sy);

            this._setThreat(analysis);
            this._updateLog();
            this._tickFPS();
        }

        this.rafId = requestAnimationFrame(() => this._loop());
    }

    // ── Threat UI ─────────────────────────────────────────────────────────────
    _setThreat(analysis) {
        const { level, personCount, bagCount, weaponCount } = analysis;

        document.body.dataset.threat = level;
        this.threatText.textContent  = level;

        // Update ladder rungs
        document.querySelectorAll('.rung').forEach(r => {
            r.classList.toggle('active', r.dataset.lvl === level);
        });

        // Stats
        this.statPersons.textContent = personCount ?? 0;
        this.statBags.textContent    = bagCount    ?? 0;
        this.statWeapons.textContent = weaponCount ?? 0;
        this.weaponRow.classList.toggle('alert', weaponCount > 0);

        // Flash border
        this.alertFlash.className =
            level === 'CRITICAL'   ? 'flash'             :
            level === 'SUSPICIOUS' ? 'flash-suspicious'  : '';

        // Sound on level escalation
        if (level !== this.lastLevel) {
            if (level === 'CRITICAL')   this._beep(1100, 180);
            if (level === 'SUSPICIOUS') this._beep(660, 120);
            this.lastLevel = level;
        }
    }

    // ── Alert log ─────────────────────────────────────────────────────────────
    _updateLog() {
        const log = this.analyzer.alertLog;
        // Only re-render when new entries arrive
        const rendered = this.alertLogEl.dataset.count | 0;
        if (log.length === rendered) return;

        this.alertLogEl.innerHTML = log.map(e => `
            <div class="log-entry">
                <span class="log-time">${e.time}</span>
                <span class="log-msg ${e.level}">${e.message}</span>
            </div>
        `).join('');
        this.alertLogEl.dataset.count = log.length;
    }

    _clearLog() {
        this.analyzer.clearLog();
        this.alertLogEl.innerHTML = '';
        this.alertLogEl.dataset.count = 0;
    }

    // ── FPS ───────────────────────────────────────────────────────────────────
    _tickFPS() {
        this.fpsFrames++;
        const now = performance.now();
        const dt  = now - this.fpsT0;
        if (dt >= 1000) {
            const fps = Math.round(this.fpsFrames * 1000 / dt);
            this.statFps.textContent = fps;
            this.fpsFrames = 0;
            this.fpsT0     = now;
        }
    }

    // ── Audio alert ───────────────────────────────────────────────────────────
    _beep(freq = 880, ms = 150) {
        if (this.muted) return;
        try {
            this.audioCtx = this.audioCtx || new (window.AudioContext || window.webkitAudioContext)();
            const osc  = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.frequency.value = freq;
            osc.type            = 'square';
            gain.gain.setValueAtTime(0.25, this.audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + ms / 1000);
            osc.start();
            osc.stop(this.audioCtx.currentTime + ms / 1000);
        } catch (_) {}
    }

    _toggleMute() {
        this.muted = !this.muted;
        this.muteBtn.textContent = this.muted ? '🔇 MUTED' : '🔔 SOUND ON';
    }

    // ── Resize ────────────────────────────────────────────────────────────────
    _onResize() {
        this.canvas.width  = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    // ── WebXR (Quest AR passthrough) ──────────────────────────────────────────
    async _checkXR() {
        if (!navigator.xr) return;
        const ok = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
        if (ok) this.xrBtn.classList.remove('hidden');
    }

    async _enterXR() {
        if (!navigator.xr) return;
        if (this.xrSession) { await this.xrSession.end(); return; }
        try {
            this.xrSession = await navigator.xr.requestSession('immersive-ar', {
                requiredFeatures: ['local'],
                optionalFeatures: ['dom-overlay'],
                domOverlay: { root: document.getElementById('app') }
            });
            this.xrBtn.textContent = 'EXIT AR';
            this.xrSession.addEventListener('end', () => {
                this.xrSession = null;
                this.xrBtn.textContent = 'AR MODE';
            });
            if (!this.running) await this._start();
        } catch (err) {
            this.modelStatus.textContent = '● XR ERROR: ' + err.message;
        }
    }
}

document.addEventListener('DOMContentLoaded', () => new ARApp());
