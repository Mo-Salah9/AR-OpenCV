class ARApp {
    constructor() {
        this.video       = document.getElementById('video');
        this.canvas      = document.getElementById('canvas');
        this.statusIcon  = document.getElementById('status-icon');
        this.statusText  = document.getElementById('status-text');
        this.fpsEl       = document.getElementById('fps-counter');
        this.startBtn    = document.getElementById('start-btn');
        this.xrBtn       = document.getElementById('xr-btn');
        this.loadingEl   = document.getElementById('loading');
        this.loadingText = document.getElementById('loading-text');
        this.countEl     = document.getElementById('detection-count');

        this.detector  = new ObjectDetector();
        this.renderer  = new ARRenderer(this.canvas);

        this.stream      = null;
        this.running     = false;
        this.rafId       = null;
        this.xrSession   = null;

        // FPS tracking
        this.fpsFrames = 0;
        this.fpsT0     = performance.now();

        this._init();
    }

    async _init() {
        this._setStatus('Loading model…', false);

        try {
            await this.detector.load(msg => { this.loadingText.textContent = msg; });
            this.loadingEl.classList.add('hidden');
            this._setStatus('Ready', false);
            this.startBtn.disabled = false;
        } catch (err) {
            this.loadingEl.classList.add('hidden');
            this._setStatus('Model error: ' + err.message, false);
        }

        this.startBtn.addEventListener('click',  () => this._onStartClick());
        this.xrBtn.addEventListener('click',     () => this._enterXR());
        window.addEventListener('resize',        () => this._onResize());
        this._onResize();

        await this._checkXR();
    }

    async _checkXR() {
        if (!navigator.xr) return;
        try {
            const ok = await navigator.xr.isSessionSupported('immersive-ar');
            if (ok) this.xrBtn.classList.remove('hidden');
        } catch (_) {}
    }

    _onStartClick() {
        if (this.running) this._stop();
        else this._start();
    }

    async _start() {
        this.startBtn.disabled = true;
        this._setStatus('Requesting camera…', false);

        try {
            this.stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: 'environment',   // rear camera on Quest / phone
                    width:  { ideal: 1280 },
                    height: { ideal: 720 }
                },
                audio: false
            });

            this.video.srcObject = this.stream;
            await new Promise(res => { this.video.onloadedmetadata = res; });
            await this.video.play();

            this._onResize();
            this.running = true;
            this._setStatus('Detecting…', true);
            this.startBtn.textContent = 'Stop';
            this.startBtn.disabled = false;
            this._loop();
        } catch (err) {
            this._setStatus('Camera error: ' + err.message, false);
            this.startBtn.disabled = false;
        }
    }

    _stop() {
        this.running = false;
        if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
        if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
        this.video.srcObject = null;
        this.renderer.clear();
        this._setStatus('Stopped', false);
        this.startBtn.textContent = 'Start Camera';
        this.countEl.textContent  = 'No objects detected';
    }

    async _loop() {
        if (!this.running) return;

        if (this.video.readyState >= 2) {
            const preds = await this.detector.detect(this.video);

            const sx = this.canvas.width  / (this.video.videoWidth  || 1);
            const sy = this.canvas.height / (this.video.videoHeight || 1);
            this.renderer.draw(preds, sx, sy);

            const n = preds.length;
            this.countEl.textContent =
                n === 0 ? 'No objects detected' :
                n === 1 ? '1 object detected'   :
                          `${n} objects detected`;

            this._tickFPS();
        }

        this.rafId = requestAnimationFrame(() => this._loop());
    }

    _tickFPS() {
        this.fpsFrames++;
        const now = performance.now();
        const dt  = now - this.fpsT0;
        if (dt >= 1000) {
            const fps = Math.round(this.fpsFrames * 1000 / dt);
            this.fpsEl.textContent = `${fps} FPS`;
            this.fpsFrames = 0;
            this.fpsT0     = now;
        }
    }

    // ── WebXR (Quest AR passthrough) ─────────────────────────────────────────
    async _enterXR() {
        if (!navigator.xr) return;

        if (this.xrSession) {
            await this.xrSession.end();
            return;
        }

        try {
            this.xrSession = await navigator.xr.requestSession('immersive-ar', {
                requiredFeatures: ['local'],
                optionalFeatures: ['dom-overlay', 'camera-access'],
                domOverlay: { root: document.getElementById('app') }
            });

            this.xrBtn.textContent = 'Exit AR Mode';

            this.xrSession.addEventListener('end', () => {
                this.xrSession = null;
                this.xrBtn.textContent = 'Enter AR Mode';
            });

            // Start camera detection alongside XR session
            if (!this.running) await this._start();

        } catch (err) {
            this._setStatus('XR error: ' + err.message, false);
        }
    }

    _onResize() {
        this.canvas.width  = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    _setStatus(text, active) {
        this.statusText.textContent = text;
        this.statusIcon.className   = active ? 'active' : '';
    }
}

document.addEventListener('DOMContentLoaded', () => new ARApp());
