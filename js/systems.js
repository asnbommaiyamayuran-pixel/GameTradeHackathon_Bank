/* ============================================
   HARVEST VAULT - Game Systems
   Market, Bank, Risk, Events, Scams,
   Upgrades, Personality, Advisor
   ============================================ */

// ---- Market System ----
HV.MarketSystem = {
    currentPrices: {},
    demandFactors: {},
    supplyFactors: {},
    weatherFactor: 1.0,
    trendDirection: {},

    init() {
        Object.keys(HV.CROPS).forEach(key => {
            this.currentPrices[key] = HV.CROPS[key].baseValue;
            this.demandFactors[key] = 1.0;
            this.supplyFactors[key] = 1.0;
            this.trendDirection[key] = 0;
        });
    },

    calculateNewPrices() {
        const U = HV.Utils;
        const state = HV.State;

        // Count what player planted
        const plantedCounts = {};
        Object.keys(HV.CROPS).forEach(k => plantedCounts[k] = 0);
        state.plots.forEach(p => { if (p.crop) plantedCounts[p.crop]++; });
        const totalPlanted = state.plots.filter(p => p.crop).length || 1;

        // Weather impact
        if (state.weather === 'stormy') this.weatherFactor = U.random(0.5, 0.8);
        else if (state.weather === 'rainy') this.weatherFactor = U.random(0.85, 1.1);
        else if (state.weather === 'clear') this.weatherFactor = U.random(0.95, 1.3);
        else this.weatherFactor = U.random(0.9, 1.1);

        Object.keys(HV.CROPS).forEach(key => {
            const crop = HV.CROPS[key];

            // Demand: random fluctuation each season
            this.demandFactors[key] = U.clamp(this.demandFactors[key] + U.random(-0.25, 0.25), 0.6, 1.5);

            // Supply: inverse of what player planted (oversupply = price drop)
            const plantRatio = plantedCounts[key] / totalPlanted;
            this.supplyFactors[key] = U.clamp(1.3 - plantRatio * 1.2, 0.5, 1.4);

            // Calculate new price
            let newPrice = crop.baseValue * this.demandFactors[key] * this.supplyFactors[key] * this.weatherFactor;

            // Season scaling - prices generally increase over time
            newPrice *= (1 + state.season * 0.03);

            // Random variance
            newPrice *= U.random(0.9, 1.1);

            // Track trend
            const oldPrice = this.currentPrices[key];
            this.trendDirection[key] = newPrice > oldPrice ? 1 : newPrice < oldPrice ? -1 : 0;

            this.currentPrices[key] = Math.max(5, Math.round(newPrice));

            // Add to history
            if (!state.priceHistory[key]) state.priceHistory[key] = [];
            state.priceHistory[key].push(this.currentPrices[key]);
        });

        HV.EventBus.emit('pricesUpdated', this.currentPrices);
    },

    getPrice(cropKey) {
        return this.currentPrices[cropKey] || 0;
    },

    getTrend(cropKey) {
        return this.trendDirection[cropKey] || 0;
    },

    sellCrop(cropKey, quantity) {
        const price = this.getPrice(cropKey);
        const total = price * quantity;
        HV.State.wallet += total;
        HV.State.seasonEarnings += total;
        HV.State.totalEarned += total;
        HV.EventBus.emit('cropSold', { crop: cropKey, quantity, total, price });
        HV.EventBus.emit('moneyChanged');
        return total;
    }
};

// ---- Bank System ----
HV.BankSystem = {
    transactionHistory: [],

    deposit(amount, account = 'savings') {
        const state = HV.State;
        if (amount <= 0 || amount > state.wallet) return false;

        state.wallet -= amount;
        if (account === 'savings') {
            state.savings += amount;
            state.savingsLockedUntil = state.season + 1;
        } else if (account === 'investment') {
            state.investment += amount;
            state.decisions.investmentsMade++;
        }

        state.decisions.totalDeposits++;

        // Risk reduction for banking
        HV.RiskEngine.adjustRisk(-5);

        this.transactionHistory.push({
            season: state.season,
            type: 'deposit',
            amount,
            account,
            timestamp: Date.now()
        });

        HV.EventBus.emit('bankTransaction', { type: 'deposit', amount, account });
        HV.EventBus.emit('moneyChanged');
        return true;
    },

    withdraw(amount, account = 'savings') {
        const state = HV.State;

        if (account === 'savings') {
            if (state.season <= state.savingsLockedUntil) return false;
            if (amount > state.savings) return false;
            state.savings -= amount;
        } else if (account === 'investment') {
            if (amount > state.investment) return false;
            state.investment -= amount;
        }

        state.wallet += amount;
        state.decisions.totalWithdrawals++;

        HV.RiskEngine.adjustRisk(3);

        this.transactionHistory.push({
            season: state.season,
            type: 'withdraw',
            amount,
            account,
            timestamp: Date.now()
        });

        HV.EventBus.emit('bankTransaction', { type: 'withdraw', amount, account });
        HV.EventBus.emit('moneyChanged');
        return true;
    },

    calculateInterest() {
        const state = HV.State;
        const savingsInterest = Math.round(state.savings * state.interestRate);

        // Investment returns - variable
        const investReturn = Math.round(state.investment * HV.Utils.random(-0.05, state.investmentReturnRate + 0.05));

        state.savings += savingsInterest;
        state.investment += investReturn;

        HV.EventBus.emit('interestPaid', { savings: savingsInterest, investment: investReturn });
        HV.EventBus.emit('moneyChanged');

        return { savings: savingsInterest, investment: investReturn };
    },

    buyInsurance() {
        const cost = 20;
        if (HV.State.spendMoney(cost, 'insurance')) {
            HV.State.hasInsurance = true;
            HV.State.decisions.insuranceBought++;
            HV.RiskEngine.adjustRisk(-10);
            HV.EventBus.emit('moneyChanged');
            HV.EventBus.emit('insuranceBought');
            return true;
        }
        return false;
    }
};

// ---- Risk Engine ----
HV.RiskEngine = {
    adjustRisk(amount) {
        HV.State.riskLevel = HV.Utils.clamp(HV.State.riskLevel + amount, 0, 100);
        HV.EventBus.emit('riskChanged', HV.State.riskLevel);
    },

    calculateSeasonRisk() {
        const state = HV.State;

        // High wallet cash = high risk
        if (state.wallet > state.getTotalWealth() * 0.6) {
            this.adjustRisk(10);
            state.decisions.seasonsWithHighCash++;
        }

        // No insurance = risk
        if (!state.hasInsurance) this.adjustRisk(5);

        // High investments = moderate risk
        if (state.investment > state.savings) this.adjustRisk(3);

        return state.riskLevel;
    },

    getRiskCategory() {
        const level = HV.State.riskLevel;
        if (level < 25) return { label: 'LOW', color: '#00E676' };
        if (level < 50) return { label: 'MEDIUM', color: '#FFD700' };
        if (level < 75) return { label: 'HIGH', color: '#FF9800' };
        return { label: 'CRITICAL', color: '#FF4444' };
    }
};

// ---- Event Generator ----
HV.EventGenerator = {
    events: [
        {
            id: 'storm',
            name: 'STORM!',
            emoji: '⛈️',
            type: 'disaster',
            desc: 'A terrible storm has hit your farm! Cash kept in your pocket is at risk!',
            effect(state) {
                const loss = Math.round(state.wallet * HV.Utils.random(0.3, 0.5));
                const reduced = state.hasInsurance || state.ownedUpgrades.includes('insurance')
                    ? Math.round(loss * 0.5) : loss;
                state.wallet -= reduced;
                if (state.wallet < 0) state.wallet = 0;
                return { loss: reduced, message: `You lost ${HV.Utils.formatMoney(reduced)} from your pocket!` };
            },
            weight: 3
        },
        {
            id: 'pest',
            name: 'PEST ATTACK!',
            emoji: '🐛',
            type: 'disaster',
            desc: 'Pests have invaded your farm! Some crops have been damaged.',
            effect(state) {
                let damaged = 0;
                const numAffected = HV.Utils.randomInt(1, 3);
                const plots = HV.Utils.shuffleArray(state.plots.filter(p => p.crop));
                plots.slice(0, numAffected).forEach(p => {
                    p.health -= HV.Utils.randomInt(30, 60);
                    if (p.health <= 0) { p.crop = null; p.growStage = 0; p.health = 100; }
                    damaged++;
                });
                return { loss: damaged, message: `${damaged} crop plot(s) were damaged by pests!` };
            },
            weight: 2
        },
        {
            id: 'theft',
            name: 'THEFT ATTEMPT!',
            emoji: '🦹',
            type: 'disaster',
            desc: 'A thief tried to steal cash from your farm!',
            effect(state) {
                const loss = Math.round(state.wallet * HV.Utils.random(0.2, 0.4));
                const reduced = state.hasInsurance ? Math.round(loss * 0.5) : loss;
                state.wallet -= reduced;
                if (state.wallet < 0) state.wallet = 0;
                return { loss: reduced, message: `The thief stole ${HV.Utils.formatMoney(reduced)} from your wallet!` };
            },
            weight: 2
        },
        {
            id: 'market_crash',
            name: 'MARKET CRASH!',
            emoji: '📉',
            type: 'disaster',
            desc: 'The agricultural market has crashed! Crop prices will drop next season.',
            effect(state) {
                Object.keys(HV.MarketSystem.demandFactors).forEach(k => {
                    HV.MarketSystem.demandFactors[k] *= 0.7;
                });
                return { loss: 0, message: 'All crop prices will be lower next season!' };
            },
            weight: 1
        },
        {
            id: 'bumper',
            name: 'BUMPER SEASON!',
            emoji: '🌈',
            type: 'good',
            desc: 'Perfect weather conditions! All crop prices are boosted!',
            effect(state) {
                Object.keys(HV.MarketSystem.demandFactors).forEach(k => {
                    HV.MarketSystem.demandFactors[k] *= 1.25;
                });
                return { gain: 0, message: 'Crop prices will be higher this season!' };
            },
            weight: 2
        },
        {
            id: 'subsidy',
            name: 'GOVERNMENT SUBSIDY!',
            emoji: '🏛️',
            type: 'good',
            desc: 'The government is supporting farmers with a cash subsidy!',
            effect(state) {
                const bonus = 50 + state.season * 5;
                state.wallet += bonus;
                return { gain: bonus, message: `You received a ${HV.Utils.formatMoney(bonus)} subsidy!` };
            },
            weight: 2
        },
        {
            id: 'bonus_harvest',
            name: 'MIRACLE GROWTH!',
            emoji: '✨',
            type: 'good',
            desc: 'Some of your crops have grown exceptionally well!',
            effect(state) {
                let bonus = 0;
                state.plots.filter(p => p.crop && p.growStage >= 3).forEach(p => {
                    p.health = Math.min(150, p.health + 50);
                    bonus++;
                });
                return { gain: bonus, message: `${bonus} crop(s) are now super healthy!` };
            },
            weight: 1
        }
    ],

    generateEvent() {
        const state = HV.State;

        // Higher risk = more chance of bad events
        const riskBias = state.riskLevel / 100;

        // Weight selection
        let pool = [];
        this.events.forEach(e => {
            let w = e.weight;
            if (e.type === 'disaster') w += Math.round(riskBias * 3);
            else w += Math.round((1 - riskBias) * 2);
            for (let i = 0; i < w; i++) pool.push(e);
        });

        // Drone upgrade gives warning for pest events
        if (state.ownedUpgrades.includes('drone')) {
            pool = pool.filter(e => e.id !== 'pest' || !HV.Utils.chance(60));
        }

        return HV.Utils.randomChoice(pool);
    },

    applyEvent(event) {
        const result = event.effect(HV.State);
        HV.EventBus.emit('eventOccurred', { event, result });
        HV.EventBus.emit('moneyChanged');
        return result;
    }
};

// ---- Scam System ----
HV.ScamSystem = {
    scamTemplates: [
        {
            type: 'FAKE SMS',
            emoji: '📱',
            buildMessage(season) {
                const amounts = [500, 1000, 2500, 5000];
                const amount = amounts[Math.min(season - 1, amounts.length - 1)];
                return {
                    title: 'New Message Received!',
                    body: `🎉 Congratulations! You've won ${HV.Utils.formatMoney(amount)} in the Farmer's Lucky Draw! To claim your prize, enter your bank PIN below.`,
                    url: `http://farm-prizze-${HV.Utils.randomInt(100, 999)}.fakessite.com/claim`,
                    redFlags: ['Unsolicited prize notification', 'Asks for PIN', 'Misspelled URL', 'Too good to be true'],
                    lossAmount: Math.round(amount * 0.3)
                };
            }
        },
        {
            type: 'PHISHING EMAIL',
            emoji: '📧',
            buildMessage(season) {
                return {
                    title: 'Bank Security Alert!',
                    body: `⚠️ Dear Farmer, your Agri-Bank account has been compromised! Click the link below to verify your identity and reset your password immediately, or your account will be frozen.`,
                    url: `http://agri-bannk-secure.${HV.Utils.randomChoice(['xyz', 'tk', 'buzz'])}/verify-account`,
                    redFlags: ['Creates urgency/fear', 'Misspelled bank name in URL', 'Suspicious domain extension', 'Requests login credentials'],
                    lossAmount: 40 + season * 10
                };
            }
        },
        {
            type: 'FAKE DEAL',
            emoji: '🏷️',
            buildMessage(season) {
                return {
                    title: 'Special Fertilizer Offer!',
                    body: `🔥 FLASH SALE! Premium organic fertilizer at 90% OFF! Only ${HV.Utils.formatMoney(10)} for a year's supply! Pay now via direct transfer. Offer expires in 10 minutes!`,
                    url: `http://super-deals-farm${HV.Utils.randomInt(10, 99)}.com/pay-now`,
                    redFlags: ['Extreme discount (90% off)', 'Time pressure ("10 minutes")', 'Requests direct transfer', 'Unknown seller'],
                    lossAmount: 30 + season * 8
                };
            }
        },
        {
            type: 'FAKE INVESTMENT',
            emoji: '💰',
            buildMessage(season) {
                return {
                    title: 'Investment Opportunity!',
                    body: `📈 Guaranteed 500% returns on crop futures! Top farmers are already making millions. Deposit just ${HV.Utils.formatMoney(50)} to get started. WhatsApp: +91-${HV.Utils.randomInt(70000, 99999)}-${HV.Utils.randomInt(10000, 99999)}`,
                    url: null,
                    redFlags: ['Guaranteed high returns', '"Top farmers" social proof', 'WhatsApp for investment', 'No registered broker'],
                    lossAmount: 50 + season * 10
                };
            }
        },
        {
            type: 'PIN REQUEST',
            emoji: '🔐',
            buildMessage(season) {
                return {
                    title: 'Account Verification Required',
                    body: `Your Agri-Bank account requires verification. A bank executive will call you shortly. Please have your 4-digit PIN ready to share with our representative.`,
                    url: null,
                    showPinFields: true,
                    redFlags: ['Banks never ask for PIN', 'Unsolicited contact', 'No reference number', 'Pressure to share credentials'],
                    lossAmount: 60 + season * 12
                };
            }
        },
        {
            type: 'FAKE APP',
            emoji: '📲',
            buildMessage(season) {
                return {
                    title: 'Free Farm Management App!',
                    body: `🚀 Download FarmPro Elite - the #1 farming app! Get real-time crop prices, weather alerts, and instant loans! Just grant access to your contacts, messages, and bank apps.`,
                    url: `http://farmpr0-elite.download.${HV.Utils.randomChoice(['ru', 'cn', 'buzz'])}/install`,
                    redFlags: ['Requests excessive permissions', 'Suspicious download link', 'Country-code domain', '"0" instead of "o" in URL'],
                    lossAmount: 45 + season * 8
                };
            }
        }
    ],

    generateScam() {
        const state = HV.State;
        const template = HV.Utils.randomChoice(this.scamTemplates);
        const scam = template.buildMessage(state.season);
        scam.type = template.type;
        scam.emoji = template.emoji;
        return scam;
    },

    handleResponse(scam, action) {
        const state = HV.State;

        if (action === 'report') {
            // Correctly identified scam
            state.decisions.scamsDetected++;
            const reward = 15 + state.season * 3;
            state.wallet += reward;
            HV.RiskEngine.adjustRisk(-8);
            HV.EventBus.emit('scamResult', { correct: true, reward, message: 'Scam reported! You earned a Cyber-Safety Bonus!' });
            HV.EventBus.emit('moneyChanged');
            return { correct: true, reward };
        } else {
            // Check for blockchain immunity
            if (state.ownedUpgrades.includes('blockchain') && !state.scamImmunityUsed) {
                state.scamImmunityUsed = true;
                HV.EventBus.emit('scamResult', { correct: false, blocked: true, message: 'Blockchain Payment System blocked the scam!' });
                return { correct: false, blocked: true, loss: 0 };
            }

            // Fell for scam
            state.decisions.scamsFailed++;
            const loss = Math.min(scam.lossAmount, state.wallet);
            state.wallet -= loss;
            if (state.wallet < 0) state.wallet = 0;
            HV.RiskEngine.adjustRisk(15);
            HV.EventBus.emit('scamResult', { correct: false, loss, message: `Scam successful! You lost ${HV.Utils.formatMoney(loss)}!` });
            HV.EventBus.emit('moneyChanged');
            return { correct: false, loss };
        }
    }
};

// ---- Upgrade System ----
HV.UpgradeSystem = {
    purchase(upgradeKey) {
        const state = HV.State;
        const upgrade = HV.UPGRADES[upgradeKey];
        if (!upgrade) return false;
        if (state.ownedUpgrades.includes(upgradeKey) && !upgrade.recurring) return false;

        let cost = upgrade.cost;
        // Solar panels reduce planting costs - but upgrade cost is fixed

        if (state.spendMoney(cost, 'upgrade')) {
            if (!state.ownedUpgrades.includes(upgradeKey)) {
                state.ownedUpgrades.push(upgradeKey);
            }

            // Apply immediate effects
            if (upgrade.effect === 'lossReduction') {
                state.hasInsurance = true;
            }

            HV.EventBus.emit('upgradePurchased', { key: upgradeKey, upgrade });
            HV.EventBus.emit('moneyChanged');
            return true;
        }
        return false;
    },

    hasUpgrade(key) {
        return HV.State.ownedUpgrades.includes(key);
    },

    getPlantCostMultiplier() {
        return this.hasUpgrade('solar') ? 0.8 : 1.0;
    },

    getGrowthMultiplier() {
        return this.hasUpgrade('irrigation') ? 1.3 : 1.0;
    }
};

// ---- Personality Engine ----
HV.PersonalityEngine = {
    calculate() {
        const d = HV.State.decisions;
        const state = HV.State;

        const totalScams = d.scamsDetected + d.scamsFailed;
        const scamAwareness = totalScams > 0 ? d.scamsDetected / totalScams : 0.5;

        const savingRate = state.totalEarned > 0
            ? (d.totalDeposits / Math.max(d.totalDeposits + d.totalWithdrawals, 1))
            : 0.5;

        const riskTolerance = d.investmentsMade / Math.max(state.season, 1);

        const spendingDiscipline = (d.needsPurchases + 1) / (d.needsPurchases + d.impulsePurchases + 1);

        const insuranceScore = d.insuranceBought / Math.max(state.season, 1);

        const metrics = {
            scamAwareness: Math.round(scamAwareness * 100),
            savingRate: Math.round(savingRate * 100),
            riskTolerance: Math.round(HV.Utils.clamp(riskTolerance * 100, 0, 100)),
            spendingDiscipline: Math.round(spendingDiscipline * 100),
            insuranceScore: Math.round(HV.Utils.clamp(insuranceScore * 100, 0, 100))
        };

        // Determine personality type
        let type, icon, desc;

        if (scamAwareness >= 0.8 && insuranceScore >= 0.5) {
            type = 'Security Expert';
            icon = '🛡️';
            desc = 'You prioritize safety above all else. Your farm is a fortress against threats, and scammers don\'t stand a chance!';
        } else if (savingRate >= 0.7 && spendingDiscipline >= 0.7) {
            type = 'Smart Investor';
            icon = '🧠';
            desc = 'You\'re a strategic thinker who saves wisely and spends carefully. Your financial future is bright!';
        } else if (riskTolerance >= 0.5 && d.investmentsMade >= 3) {
            type = 'Risk Taker';
            icon = '🎲';
            desc = 'You\'re not afraid to take big chances for big rewards. High risk, high reward is your motto!';
        } else if (scamAwareness < 0.4 && d.scamsFailed >= 3) {
            type = 'Scam Vulnerable';
            icon = '⚠️';
            desc = 'You need to be more careful with online threats. Remember: if something seems too good to be true, it probably is!';
        } else if (savingRate >= 0.5 && scamAwareness >= 0.5) {
            type = 'Balanced Banker';
            icon = '⚖️';
            desc = 'You maintain a healthy balance between saving, spending, and security. A well-rounded financial approach!';
        } else {
            type = 'Emerging Farmer';
            icon = '🌱';
            desc = 'You\'re still learning the ropes of financial management. Keep practicing and you\'ll become a financial pro!';
        }

        return { type, icon, desc, metrics };
    }
};

// ---- Advisor System ----
HV.AdvisorSystem = {
    tips: {
        planting: [
            { text: 'Diversify your crops! Don\'t put all your seeds in one basket.', reliable: true },
            { text: 'Plant only the most expensive crop for maximum profit!', reliable: false },
            { text: 'Check market prices before planting to match demand.', reliable: true }
        ],
        banking: [
            { text: 'Depositing money earns 5% interest every season. Save now, earn later!', reliable: true },
            { text: 'Keep all your cash in your wallet for maximum flexibility!', reliable: false },
            { text: 'A balanced approach: keep some cash, save some, invest some.', reliable: true },
            { text: 'Investment accounts can earn higher returns but carry more risk.', reliable: true }
        ],
        risk: [
            { text: 'Your risk is high! Consider depositing more cash in the bank.', reliable: true },
            { text: 'Don\'t worry about risk, storms rarely happen!', reliable: false },
            { text: 'Buy insurance to protect against unexpected losses.', reliable: true }
        ],
        general: [
            { text: 'Never share your PIN with anyone, even bank employees!', reliable: true },
            { text: 'Upgrade your farm to unlock new abilities and protections.', reliable: true },
            { text: 'Watch out for URLs with misspellings - they\'re usually scams.', reliable: true },
            { text: 'I heard you can get free money by clicking special links...', reliable: false }
        ]
    },

    getAdvice(context = 'general') {
        const tips = this.tips[context] || this.tips.general;
        const tip = HV.Utils.randomChoice(tips);
        return {
            text: tip.text,
            reliable: tip.reliable,
            avatar: '🤖',
            name: 'AgriBot Banker'
        };
    }
};

// Initialize systems
HV.MarketSystem.init();

console.log('🏦 Harvest Vault Systems loaded');
