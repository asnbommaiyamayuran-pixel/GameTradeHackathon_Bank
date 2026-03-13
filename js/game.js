/* ============================================
   HARVEST VAULT - Game Engine & Main Entry
   Game loop, phase management, input handling
   ============================================ */

HV.Game = {
    running: false,
    harvestedCrops: {},
    currentScam: null,
    currentEvent: null,
    growTimer: 0,
    growDuration: 180, // frames for growth animation

    // ---- Initialization ----
    init() {
        HV.FarmRenderer.init('game-canvas');
        this.setupInputHandlers();
        this.showTitleScreen();
        this.loop();
    },

    loop() {
        if (HV.State.gameStarted && !HV.State.gameEnded) {
            // Day-night cycle during growth phase
            if (HV.State.phase === 'GROWING') {
                HV.State.dayTime = (HV.State.dayTime + 0.002) % 1.0;
                this.growTimer++;

                // Update crop growth
                if (this.growTimer % 45 === 0) {
                    let anyGrowing = false;
                    HV.State.plots.forEach(p => {
                        if (p.crop && p.growStage < 4) {
                            p.growStage++;
                            anyGrowing = true;
                        }
                    });
                }

                // Finish growing
                if (this.growTimer >= this.growDuration) {
                    // All crops ready
                    HV.State.plots.forEach(p => {
                        if (p.crop) p.growStage = 4;
                    });
                    this.transitionPhase('HARVESTING');
                }
            }

            HV.FarmRenderer.render();
            HV.UI.updateHUD();
        } else if (!HV.State.gameStarted) {
            // Title/tutorial screen - still render farm bg
            HV.State.dayTime = 0.45; // Nice daytime
            HV.FarmRenderer.render();
        }

        requestAnimationFrame(() => this.loop());
    },

    // ---- Title Screen ----
    showTitleScreen() {
        document.getElementById('title-screen').classList.remove('hidden');
        document.getElementById('hud').classList.add('hidden');
        document.getElementById('risk-meter-container').classList.add('hidden');
        document.getElementById('info-bar').classList.add('hidden');
    },

    play() {
        document.getElementById('title-screen').classList.add('hidden');
        HV.UI.showTutorial(0);
    },

    startGame() {
        HV.UI.hideTutorial();
        HV.State.gameStarted = true;
        HV.State.tutorialDone = true;
        document.getElementById('hud').classList.remove('hidden');
        document.getElementById('risk-meter-container').classList.remove('hidden');
        document.getElementById('info-bar').classList.remove('hidden');
        this.startSeason();
    },

    // ---- Season Flow ----
    startSeason() {
        const state = HV.State;
        state.seasonEarnings = 0;
        state.seasonExpenses = 0;
        state.hasInsurance = state.ownedUpgrades.includes('insurance');
        state.scamImmunityUsed = false;
        state.weather = HV.Utils.randomChoice(['clear', 'clear', 'clear', 'cloudy', 'rainy', 'stormy']);
        state.dayTime = 0.3;

        // Reset plots for new season
        state.plots.forEach(p => { p.crop = null; p.growStage = 0; p.health = 100; });
        this.harvestedCrops = {};

        // Calculate new market prices
        HV.MarketSystem.calculateNewPrices();

        // Risk calculation
        HV.RiskEngine.calculateSeasonRisk();

        HV.UI.updateHUD();
        HV.UI.notify(`Season ${state.season} begins!`, 'gold');

        // Show advisor tip
        setTimeout(() => {
            const advice = HV.AdvisorSystem.getAdvice(state.season <= 2 ? 'planting' : 'general');
            HV.UI.showAdvisor(advice);
        }, 1500);

        this.transitionPhase('PLANTING');
    },

    transitionPhase(phase) {
        HV.State.phase = phase;
        HV.UI.updateHUD();

        const infoBar = document.getElementById('info-bar');

        switch (phase) {
            case 'PLANTING':
                HV.State.selectedCrop = 'corn';
                HV.UI.showCropSelector();
                if (infoBar) infoBar.textContent = '🌱 Click empty plots to plant crops, then click "Done" to continue';
                break;
            case 'GROWING':
                HV.UI.hideCropSelector();
                this.growTimer = 0;
                // Set dynamic growth speed based on upgrades
                this.growDuration = HV.UpgradeSystem.hasUpgrade('irrigation') ? 120 : 180;
                if (infoBar) infoBar.textContent = '⏳ Crops are growing... Watch the day-night cycle!';
                break;
            case 'HARVESTING':
                if (infoBar) infoBar.textContent = '🌾 Click mature crops to harvest them!';
                // Auto-harvest if tractor upgrade
                if (HV.UpgradeSystem.hasUpgrade('tractor')) {
                    setTimeout(() => this.autoHarvest(), 500);
                }
                break;
            case 'SELLING':
                if (infoBar) infoBar.textContent = '🏪 Sell your crops and shop at the market';
                HV.UI.showMarketPanel(this.harvestedCrops);
                break;
            case 'BANKING':
                if (infoBar) infoBar.textContent = '🏦 Manage your money - deposit, save, or invest!';
                HV.UI.showBankDashboard();
                break;
            case 'EVENTS':
                if (infoBar) infoBar.textContent = '⚡ A random event is occurring...';
                this.triggerEvent();
                break;
            case 'SCAM_CHECK':
                if (infoBar) infoBar.textContent = '🔒 Watch out for scams!';
                if (HV.Utils.chance(70 + HV.State.season * 3)) {
                    this.triggerScam();
                } else {
                    HV.UI.notify('No suspicious activity this season!', 'success');
                    setTimeout(() => this.transitionPhase('SEASON_END'), 1500);
                }
                break;
            case 'SEASON_END':
                this.endSeason();
                break;
            case 'UPGRADES':
                HV.UI.showUpgradeShop();
                break;
        }
    },

    // ---- Planting ----
    selectCrop(key) {
        HV.State.selectedCrop = key;
        HV.UI.showCropSelector();
    },

    plantAtPlot(plotIdx) {
        const state = HV.State;
        if (state.phase !== 'PLANTING') return;

        const plot = state.plots[plotIdx];
        if (plot.crop) return; // Already planted

        const cropKey = state.selectedCrop;
        if (!cropKey) return;

        const cost = Math.round(HV.CROPS[cropKey].plantCost * HV.UpgradeSystem.getPlantCostMultiplier());
        if (!state.spendMoney(cost, 'planting')) {
            // Check for bankruptcy emergency relief
            if (state.wallet + state.savings + state.investment < 5) {
                HV.UI.notify('Bankrupt! Received $20 Emergency Relief.', 'gold');
                state.wallet += 20;
                HV.EventBus.emit('moneyChanged');
                HV.UI.updateHUD();
                HV.UI.showCropSelector();
                return;
            }
            HV.UI.notify('Not enough money!', 'danger');
            return;
        }

        state.seasonExpenses += cost;
        plot.crop = cropKey;
        plot.growStage = 1;
        plot.health = 100;

        HV.EventBus.emit('moneyChanged');
        HV.UI.updateHUD();
        HV.UI.showCropSelector(); // Refresh
        HV.UI.notify(`Planted ${HV.CROPS[cropKey].name}! -${HV.Utils.formatMoney(cost)}`, 'info');
    },

    finishPlanting() {
        const planted = HV.State.plots.filter(p => p.crop).length;
        if (planted === 0) {
            HV.UI.notify('Plant at least one crop!', 'danger');
            return;
        }
        this.transitionPhase('GROWING');
    },

    // ---- Harvesting ----
    harvestPlot(plotIdx) {
        const state = HV.State;
        if (state.phase !== 'HARVESTING') return;

        const plot = state.plots[plotIdx];
        if (!plot.crop || plot.growStage < 4) return;

        const cropKey = plot.crop;
        const healthMult = plot.health / 100;
        const qty = Math.max(1, Math.round(healthMult * HV.Utils.random(1, 2)));

        if (!this.harvestedCrops[cropKey]) this.harvestedCrops[cropKey] = 0;
        this.harvestedCrops[cropKey] += qty;

        // Coin particles at plot rect
        const rect = HV.FarmRenderer.plotRects[plotIdx];
        if (rect) HV.ParticleSystem.spawnCoins(rect.x + rect.w / 2, rect.y + rect.h / 2);

        plot.crop = null;
        plot.growStage = 0;
        plot.health = 100;

        HV.UI.notify(`Harvested ${HV.CROPS[cropKey].emoji} ${HV.CROPS[cropKey].name}!`, 'success');

        // Check if all harvested
        const remaining = state.plots.filter(p => p.crop && p.growStage >= 4).length;
        if (remaining === 0) {
            setTimeout(() => this.transitionPhase('SELLING'), 800);
        }
    },

    autoHarvest() {
        const state = HV.State;
        state.plots.forEach((plot, idx) => {
            if (plot.crop && plot.growStage >= 4) {
                setTimeout(() => this.harvestPlot(idx), idx * 200);
            }
        });
    },

    // ---- Market / Selling ----
    sellAllCrops() {
        let totalSold = 0;
        Object.entries(this.harvestedCrops).forEach(([key, qty]) => {
            if (qty > 0) {
                totalSold += HV.MarketSystem.sellCrop(key, qty);
            }
        });
        this.harvestedCrops = {};
        HV.UI.notify(`Sold all crops for ${HV.Utils.formatMoney(totalSold)}!`, 'gold');
        HV.UI.showMarketPanel(this.harvestedCrops);
    },

    buyItem(type, cost, name) {
        if (HV.State.spendMoney(cost, 'market')) {
            HV.State.seasonExpenses += cost;
            if (type === 'want') HV.State.decisions.impulsePurchases++;
            else HV.State.decisions.needsPurchases++;
            HV.UI.notify(`Bought ${name}! -${HV.Utils.formatMoney(cost)}`, type === 'need' ? 'success' : 'info');
            HV.EventBus.emit('moneyChanged');
            HV.UI.updateHUD();
        } else {
            HV.UI.notify('Not enough money!', 'danger');
        }
    },

    finishSelling() {
        this.transitionPhase('BANKING');
    },

    // ---- Banking ----
    bankAction(type, account) {
        const amountEl = document.getElementById('bank-amount');
        const amount = parseInt(amountEl?.value) || 0;
        if (amount <= 0) { HV.UI.notify('Enter a valid amount!', 'danger'); return; }

        let success;
        if (type === 'deposit') {
            success = HV.BankSystem.deposit(amount, account);
            if (success) HV.UI.notify(`Deposited ${HV.Utils.formatMoney(amount)} to ${account}!`, 'success');
        } else {
            success = HV.BankSystem.withdraw(amount, account);
            if (success) HV.UI.notify(`Withdrew ${HV.Utils.formatMoney(amount)} from ${account}!`, 'info');
        }

        if (!success) {
            HV.UI.notify(type === 'withdraw' && HV.State.season <= HV.State.savingsLockedUntil
                ? 'Savings locked until next season!' : 'Insufficient funds!', 'danger');
        }

        // Refresh dashboard
        HV.UI.showBankDashboard();
    },

    buyInsurance() {
        if (HV.BankSystem.buyInsurance()) {
            HV.UI.notify('Insurance purchased! 🛡️', 'success');
            HV.UI.showBankDashboard();
        } else {
            HV.UI.notify('Not enough money for insurance!', 'danger');
        }
    },

    finishBanking() {
        this.transitionPhase('EVENTS');
    },

    // ---- Events ----
    triggerEvent() {
        const event = HV.EventGenerator.generateEvent();
        this.currentEvent = event;
        const result = HV.EventGenerator.applyEvent(event);

        // Weather effect for storm events
        if (event.id === 'storm') {
            HV.State.weather = 'stormy';
        }

        HV.UI.showEvent(event, result);
    },

    finishEvent() {
        HV.State.weather = 'clear';
        this.transitionPhase('SCAM_CHECK');
    },

    // ---- Scam Check ----
    triggerScam() {
        this.currentScam = HV.ScamSystem.generateScam();
        HV.UI.showScamAlert(this.currentScam);
    },

    handleScam(action) {
        const result = HV.ScamSystem.handleResponse(this.currentScam, action);
        HV.UI.showScamResult(result.correct || result.blocked,
            result.correct ? `Cyber-Safety Bonus: +${HV.Utils.formatMoney(result.reward)}` :
                result.blocked ? 'Your Blockchain Payment System saved you!' :
                    `Financial loss: -${HV.Utils.formatMoney(result.loss)}`
        );
    },

    finishScamCheck() {
        this.transitionPhase('SEASON_END');
    },

    // ---- Season End ----
    endSeason() {
        const state = HV.State;

        // Calculate interest
        const interest = HV.BankSystem.calculateInterest();

        // Show summary
        HV.UI.showSeasonSummary({
            season: state.season,
            earnings: state.seasonEarnings,
            expenses: state.seasonExpenses,
            interest: interest
        });
    },

    finishSeason() {
        const state = HV.State;

        if (state.season >= state.maxSeasons) {
            // Game over!
            state.gameEnded = true;
            HV.UI.hideAllPanels();
            HV.UI.showResults();
            return;
        }

        state.season++;

        // Show upgrade shop between seasons
        this.transitionPhase('UPGRADES');
    },

    // ---- Upgrades ----
    buyUpgrade(key) {
        if (HV.UpgradeSystem.purchase(key)) {
            HV.UI.notify(`Purchased ${HV.UPGRADES[key].name}! ${HV.UPGRADES[key].emoji}`, 'success');
            HV.UI.showUpgradeShop();
        } else {
            HV.UI.notify('Not enough money!', 'danger');
        }
    },

    finishUpgrades() {
        this.startSeason();
    },

    // ---- Input Handling ----
    setupInputHandlers() {
        const canvas = HV.FarmRenderer.canvas;

        // Mouse move - hover detection
        canvas.addEventListener('mousemove', (e) => {
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            HV.FarmRenderer.hoveredPlot = HV.FarmRenderer.getPlotAtPoint(x, y);

            // Cursor style
            const state = HV.State;
            if (HV.FarmRenderer.hoveredPlot >= 0) {
                const plot = state.plots[HV.FarmRenderer.hoveredPlot];
                if (state.phase === 'PLANTING' && !plot.crop) {
                    canvas.style.cursor = 'pointer';
                } else if (state.phase === 'HARVESTING' && plot.growStage >= 4) {
                    canvas.style.cursor = 'pointer';
                } else {
                    canvas.style.cursor = 'default';
                }
            } else {
                canvas.style.cursor = 'default';
            }
        });

        // Click - plant or harvest
        canvas.addEventListener('click', (e) => {
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const plotIdx = HV.FarmRenderer.getPlotAtPoint(x, y);

            if (plotIdx >= 0) {
                if (HV.State.phase === 'PLANTING') {
                    this.plantAtPlot(plotIdx);
                } else if (HV.State.phase === 'HARVESTING') {
                    this.harvestPlot(plotIdx);
                }
            }
        });

        // Touch support
        canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const rect = canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;
            const plotIdx = HV.FarmRenderer.getPlotAtPoint(x, y);

            if (plotIdx >= 0) {
                if (HV.State.phase === 'PLANTING') {
                    this.plantAtPlot(plotIdx);
                } else if (HV.State.phase === 'HARVESTING') {
                    this.harvestPlot(plotIdx);
                }
            }
        }, { passive: false });

        // Mouse leave canvas
        canvas.addEventListener('mouseleave', () => {
            HV.FarmRenderer.hoveredPlot = -1;
            canvas.style.cursor = 'default';
        });
    },

    // ---- Restart ----
    restart() {
        HV.State.reset();
        HV.MarketSystem.init();
        HV.BankSystem.transactionHistory = [];
        HV.ParticleSystem.clear();
        HV.UI.hideAllPanels();
        document.getElementById('results-screen')?.classList.add('hidden');
        this.showTitleScreen();
    }
};

// ---- Start Game When DOM Ready ----
document.addEventListener('DOMContentLoaded', () => {
    HV.Game.init();
    console.log('🎮 Harvest Vault: The Smart Farmer 2.0 is ready!');
});
