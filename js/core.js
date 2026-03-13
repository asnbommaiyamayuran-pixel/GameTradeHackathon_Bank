/* ============================================
   HARVEST VAULT - Core Engine
   EventBus, State Manager, Utilities
   ============================================ */

window.HV = window.HV || {};

// ---- Utilities ----
HV.Utils = {
    random: (min, max) => Math.random() * (max - min) + min,
    randomInt: (min, max) => Math.floor(Math.random() * (max - min + 1)) + min,
    clamp: (val, min, max) => Math.max(min, Math.min(max, val)),
    lerp: (a, b, t) => a + (b - a) * t,
    easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
    easeInOutQuad: (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
    formatMoney: (n) => {
        if (n < 0) return '-$' + Math.abs(Math.round(n)).toLocaleString();
        return '$' + Math.round(n).toLocaleString();
    },
    randomChoice: (arr) => arr[Math.floor(Math.random() * arr.length)],
    shuffleArray: (arr) => {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    },
    chance: (pct) => Math.random() * 100 < pct,
    delay: (ms) => new Promise(r => setTimeout(r, ms)),
    generateId: () => Math.random().toString(36).substr(2, 9),
    hexToRgba: (hex, alpha) => {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r},${g},${b},${alpha})`;
    },
    colorInterp: (c1, c2, t) => {
        const r1 = parseInt(c1.slice(1, 3), 16), g1 = parseInt(c1.slice(3, 5), 16), b1 = parseInt(c1.slice(5, 7), 16);
        const r2 = parseInt(c2.slice(1, 3), 16), g2 = parseInt(c2.slice(3, 5), 16), b2 = parseInt(c2.slice(5, 7), 16);
        const r = Math.round(r1 + (r2 - r1) * t), g = Math.round(g1 + (g2 - g1) * t), b = Math.round(b1 + (b2 - b1) * t);
        return `rgb(${r},${g},${b})`;
    }
};

// ---- EventBus ----
HV.EventBus = {
    _listeners: {},
    on(event, callback) {
        if (!this._listeners[event]) this._listeners[event] = [];
        this._listeners[event].push(callback);
    },
    off(event, callback) {
        if (!this._listeners[event]) return;
        this._listeners[event] = this._listeners[event].filter(cb => cb !== callback);
    },
    emit(event, data) {
        if (!this._listeners[event]) return;
        this._listeners[event].forEach(cb => cb(data));
    },
    once(event, callback) {
        const wrapper = (data) => { callback(data); this.off(event, wrapper); };
        this.on(event, wrapper);
    }
};

// ---- Crop Definitions ----
HV.CROPS = {
    corn: { name: 'Corn', emoji: '🌽', plantCost: 10, baseValue: 25, growTime: 1, riskFactor: 0.5, color: '#F9A825' },
    wheat: { name: 'Wheat', emoji: '🌾', plantCost: 5, baseValue: 14, growTime: 1, riskFactor: 0.2, color: '#D4A24C' },
    rice: { name: 'Rice', emoji: '🌿', plantCost: 15, baseValue: 42, growTime: 1, riskFactor: 0.7, color: '#66BB6A' },
    tomato: { name: 'Tomato', emoji: '🍅', plantCost: 8, baseValue: 20, growTime: 1, riskFactor: 0.4, color: '#E53935' },
    sunflower: { name: 'Sunflower', emoji: '🌻', plantCost: 20, baseValue: 50, growTime: 1, riskFactor: 0.8, color: '#FDD835' }
};

// ---- Upgrade Definitions ----
HV.UPGRADES = {
    tractor: { name: 'Smart Tractor', emoji: '🚜', cost: 100, desc: 'Auto-harvest ready crops, saving time and labor', effect: 'autoHarvest' },
    drone: { name: 'Drone Monitor', emoji: '🛸', cost: 80, desc: 'Get early warnings about pest attacks', effect: 'pestWarning' },
    insurance: { name: 'Insurance Shield', emoji: '🛡️', cost: 50, desc: 'Reduce storm and theft losses by 50%', effect: 'lossReduction', recurring: true },
    blockchain: { name: 'Blockchain Pay', emoji: '⛓️', cost: 120, desc: 'Immune to 1 scam per season', effect: 'scamImmunity' },
    solar: { name: 'Solar Panels', emoji: '☀️', cost: 90, desc: 'Reduce planting costs by 20%', effect: 'costReduction' },
    irrigation: { name: 'Smart Irrigation', emoji: '💧', cost: 70, desc: 'Crops grow 30% faster', effect: 'fasterGrowth' }
};

// ---- State Manager ----
HV.State = {
    season: 1,
    maxSeasons: 10,
    phase: 'TITLE', // TITLE, TUTORIAL, PLANTING, GROWING, HARVESTING, SELLING, BANKING, EVENTS, SCAM_CHECK, SEASON_END, UPGRADES, RESULTS

    // Money
    wallet: 100,
    savings: 0,
    investment: 0,
    totalEarned: 0,
    totalSpent: 0,

    // Banking
    savingsLockedUntil: 0,
    interestRate: 0.05,
    investmentReturnRate: 0.10,
    hasInsurance: false,

    // Farm: 5 cols x 3 rows = 15 plots
    plots: [],
    selectedCrop: null,

    // Risk
    riskLevel: 15,

    // Upgrades
    ownedUpgrades: [],

    // Personality tracking
    decisions: {
        totalDeposits: 0,
        totalWithdrawals: 0,
        scamsDetected: 0,
        scamsFailed: 0,
        impulsePurchases: 0,
        needsPurchases: 0,
        insuranceBought: 0,
        seasonsWithHighCash: 0,
        investmentsMade: 0
    },

    // Season tracking
    seasonEarnings: 0,
    seasonExpenses: 0,
    priceHistory: {},

    // Scam immunity (from blockchain upgrade)
    scamImmunityUsed: false,

    // Tutorial
    tutorialStep: 0,
    tutorialDone: false,

    // Time
    dayTime: 0.3, // 0-1, 0=midnight, 0.25=sunrise, 0.5=noon, 0.75=sunset
    weather: 'clear', // clear, cloudy, rainy, stormy

    // Game flags
    gameStarted: false,
    gameEnded: false,
    growthProgress: 0,

    init() {
        this.plots = [];
        for (let i = 0; i < 15; i++) {
            this.plots.push({
                id: i,
                crop: null,
                growStage: 0, // 0=empty, 1=seed, 2=sprout, 3=growing, 4=ready
                health: 100
            });
        }
        // Init price history
        Object.keys(HV.CROPS).forEach(key => {
            this.priceHistory[key] = [HV.CROPS[key].baseValue];
        });
    },

    getTotalWealth() {
        return this.wallet + this.savings + this.investment;
    },

    addMoney(amount, source = 'wallet') {
        if (source === 'wallet') { this.wallet += amount; }
        else if (source === 'savings') { this.savings += amount; }
        else if (source === 'investment') { this.investment += amount; }
        if (amount > 0) this.totalEarned += amount;
        HV.EventBus.emit('moneyChanged', { wallet: this.wallet, savings: this.savings, investment: this.investment });
    },

    spendMoney(amount, context = 'wallet') {
        if (context === 'savings') {
            if (this.savings >= amount && this.season > this.savingsLockedUntil) { this.savings -= amount; return true; }
            return false;
        }

        // Auto-spend from wallet, with spillover to bank
        if (this.wallet >= amount) {
            this.wallet -= amount;
            this.totalSpent += amount;
            return true;
        }

        const totalBank = this.savings + this.investment;
        if (this.wallet + totalBank >= amount) {
            let needed = amount - this.wallet;
            const withdrawnMsg = needed;

            this.wallet += needed; // Temporarily fund wallet

            if (this.savings > 0) {
                const draw = Math.min(needed, this.savings);
                this.savings -= draw;
                needed -= draw;
            }
            if (needed > 0 && this.investment > 0) {
                const draw = Math.min(needed, this.investment);
                this.investment -= draw;
            }

            this.wallet -= amount; // Deduct the full amount
            this.totalSpent += amount;

            // Notify UI
            if (window.HV && window.HV.UI) {
                HV.UI.notify(`Bank Transfer: ${window.HV.Utils.formatMoney(withdrawnMsg)} used.`, 'info');
            }
            return true;
        }

        return false;
    },

    reset() {
        this.season = 1;
        this.phase = 'TITLE';
        this.wallet = 100;
        this.savings = 0;
        this.investment = 0;
        this.totalEarned = 0;
        this.totalSpent = 0;
        this.savingsLockedUntil = 0;
        this.hasInsurance = false;
        this.riskLevel = 15;
        this.ownedUpgrades = [];
        this.decisions = {
            totalDeposits: 0, totalWithdrawals: 0, scamsDetected: 0, scamsFailed: 0,
            impulsePurchases: 0, needsPurchases: 0, insuranceBought: 0,
            seasonsWithHighCash: 0, investmentsMade: 0
        };
        this.seasonEarnings = 0;
        this.seasonExpenses = 0;
        this.priceHistory = {};
        this.scamImmunityUsed = false;
        this.tutorialStep = 0;
        this.gameStarted = false;
        this.gameEnded = false;
        this.growthProgress = 0;
        this.dayTime = 0.3;
        this.weather = 'clear';
        this.init();
    }
};

// Initialize state
HV.State.init();

console.log('🌾 Harvest Vault Core loaded');
