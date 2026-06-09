class ObjectDetector {
    constructor() {
        this.model = null;
        this.ready = false;
    }

    async load(onStatus) {
        try {
            onStatus && onStatus('Initializing TensorFlow…');
            await tf.ready();
            console.log('[Detector] TF backend:', tf.getBackend());

            onStatus && onStatus('Downloading detection model…');
            this.model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
            this.ready = true;
            console.log('[Detector] COCO-SSD ready');
        } catch (err) {
            console.error('[Detector] Load failed:', err);
            throw err;
        }
    }

    async detect(source) {
        if (!this.ready) return [];
        try {
            return await this.model.detect(source);
        } catch (err) {
            console.warn('[Detector] detect():', err);
            return [];
        }
    }
}
