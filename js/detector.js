class ObjectDetector {
    constructor() {
        this.model = null;
        this.ready = false;
    }

    async load(onStatus) {
        try {
            onStatus && onStatus('Initializing TensorFlow...');
            await tf.ready();

            // Use WebGL backend when available (Quest has WebGL2)
            const backend = tf.getBackend();
            console.log('[Detector] TF backend:', backend);

            onStatus && onStatus('Downloading COCO-SSD model...');
            // lite_mobilenet_v2 is faster and lighter — good for Quest / mobile
            this.model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });

            this.ready = true;
            console.log('[Detector] Model loaded');
        } catch (err) {
            console.error('[Detector] Load error:', err);
            throw err;
        }
    }

    async detect(source) {
        if (!this.ready || !this.model) return [];
        try {
            return await this.model.detect(source);
        } catch (err) {
            console.warn('[Detector] Detect error:', err);
            return [];
        }
    }
}
