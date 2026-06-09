class SecurityAnalyzer {
    static WEAPON_CLASSES   = new Set(['knife', 'scissors']);
    static BAG_CLASSES      = new Set(['backpack', 'handbag', 'suitcase']);
    static CROWD_THRESHOLD  = 6; // persons in frame triggers crowd alert

    // Min proximity (pixels in video space) for a bag to be considered "attended"
    static BAG_PROXIMITY    = 220;

    constructor() {
        this.alertLog  = [];   // { time, message, level }
        this.lastLevel = 'CLEAR';
    }

    analyze(predictions) {
        const weapons   = predictions.filter(p => SecurityAnalyzer.WEAPON_CLASSES.has(p.class) && p.score > 0.45);
        const bags      = predictions.filter(p => SecurityAnalyzer.BAG_CLASSES.has(p.class)    && p.score > 0.4);
        const persons   = predictions.filter(p => p.class === 'person'                          && p.score > 0.4);
        const others    = predictions.filter(p =>
            !SecurityAnalyzer.WEAPON_CLASSES.has(p.class) &&
            !SecurityAnalyzer.BAG_CLASSES.has(p.class) &&
            p.class !== 'person'
        );

        const unattended = this._findUnattended(bags, persons);
        const crowded    = persons.length >= SecurityAnalyzer.CROWD_THRESHOLD;

        // ── Determine level ──────────────────
        let level = 'CLEAR';
        const newAlerts = [];

        if (weapons.length > 0) {
            level = 'CRITICAL';
            weapons.forEach(w => newAlerts.push(
                `WEAPON DETECTED: ${w.class.toUpperCase()} [${Math.round(w.score * 100)}%]`
            ));
        }

        if (crowded) {
            if (level !== 'CRITICAL') level = 'CRITICAL';
            newAlerts.push(`CROWD ALERT: ${persons.length} PERSONS IN FRAME`);
        }

        if (unattended.length > 0 && level === 'CLEAR') {
            level = 'SUSPICIOUS';
            unattended.forEach(b => newAlerts.push(
                `UNATTENDED ${b.class.toUpperCase()} DETECTED`
            ));
        }

        if (bags.length > 0 && level === 'CLEAR') {
            level = 'WATCH';
        }

        // Log only on change or new critical alerts
        newAlerts.forEach(msg => this._addLog(msg, level));

        this.lastLevel = level;

        return {
            level,
            weapons,
            bags,
            persons,
            others,
            unattended,
            crowded,
            personCount: persons.length,
            bagCount:    bags.length,
            weaponCount: weapons.length,
        };
    }

    _findUnattended(bags, persons) {
        if (bags.length === 0) return [];
        // If no person in frame at all → all bags are unattended
        if (persons.length === 0) return bags;

        const thresh = SecurityAnalyzer.BAG_PROXIMITY;
        return bags.filter(bag => {
            const bc = this._center(bag.bbox);
            return !persons.some(p => {
                const pc = this._center(p.bbox);
                return Math.hypot(bc.x - pc.x, bc.y - pc.y) < thresh;
            });
        });
    }

    _center([x, y, w, h]) {
        return { x: x + w / 2, y: y + h / 2 };
    }

    _addLog(message, level) {
        const t = new Date().toTimeString().slice(0, 8);
        this.alertLog.unshift({ time: t, message, level });
        if (this.alertLog.length > 40) this.alertLog.pop();
    }

    clearLog() { this.alertLog = []; }
}
