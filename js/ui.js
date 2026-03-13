/* ============================================
   HARVEST VAULT - UI Components
   HUD, Bank, Market, Scam, Upgrades, Events,
   Results, Tutorial, Notifications
   ============================================ */

HV.UI = {
    activePanel: null,
    notifications: [],
    notifTimer: null,

    // ---- Show / Hide Panels ----
    showPanel(id) {
        if (this.activePanel) this.hidePanel(this.activePanel);
        const el = document.getElementById(id);
        if (el) { el.classList.remove('hidden'); this.activePanel = id; }
    },
    hidePanel(id) {
        const el = document.getElementById(id || this.activePanel);
        if (el) el.classList.add('hidden');
        if (id === this.activePanel) this.activePanel = null;
    },
    hideAllPanels() {
        ['bank-dashboard', 'market-panel', 'upgrade-shop', 'scam-alert', 'event-overlay', 'season-summary', 'tutorial-overlay', 'results-screen'].forEach(id => {
            document.getElementById(id)?.classList.add('hidden');
        });
        this.activePanel = null;
    },

    // ---- Notification System ----
    notify(message, type = 'info', duration = 3000) {
        const container = document.getElementById('notification-container');
        if (!container) return;
        const notif = document.createElement('div');
        notif.className = `notification ${type}`;
        notif.textContent = message;
        container.appendChild(notif);
        setTimeout(() => { notif.style.opacity = '0'; setTimeout(() => notif.remove(), 300); }, duration);
    },

    // ---- HUD ----
    updateHUD() {
        const state = HV.State;
        const setHtml = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };

        setHtml('hud-season', `<span class="icon">📅</span><span class="value">Season ${state.season}/${state.maxSeasons}</span>`);
        setHtml('hud-cash', `<span class="icon">💰</span><span class="label">Wallet</span><span class="value">${HV.Utils.formatMoney(state.wallet)}</span>`);
        setHtml('hud-bank', `<span class="icon">🏦</span><span class="label">Bank</span><span class="value">${HV.Utils.formatMoney(state.savings + state.investment)}</span>`);
        setHtml('hud-wealth', `<span class="icon">💎</span><span class="label">Wealth</span><span class="value">${HV.Utils.formatMoney(state.getTotalWealth())}</span>`);

        const phaseNames = {
            PLANTING: '🌱 Planting', GROWING: '⏳ Growing', HARVESTING: '🌾 Harvest',
            SELLING: '🏪 Market', BANKING: '🏦 Banking', EVENTS: '⚡ Event',
            SCAM_CHECK: '🔒 Security', SEASON_END: '📊 Summary', UPGRADES: '🔧 Upgrades'
        };
        setHtml('hud-phase', phaseNames[state.phase] || state.phase);

        // Risk meter
        const riskFill = document.getElementById('risk-fill');
        if (riskFill) {
            riskFill.style.height = state.riskLevel + '%';
            const cat = HV.RiskEngine.getRiskCategory();
            riskFill.style.background = `linear-gradient(0deg, ${cat.color}88, ${cat.color})`;
        }
        const riskLabel = document.getElementById('risk-label');
        if (riskLabel) riskLabel.textContent = HV.RiskEngine.getRiskCategory().label;
    },

    // ---- Crop Selector ----
    showCropSelector() {
        const el = document.getElementById('crop-selector');
        if (!el) return;
        el.classList.remove('hidden');
        let html = '';
        Object.entries(HV.CROPS).forEach(([key, crop]) => {
            const cost = Math.round(crop.plantCost * HV.UpgradeSystem.getPlantCostMultiplier());
            const affordable = HV.State.wallet >= cost;
            html += `<button class="crop-btn ${HV.State.selectedCrop === key ? 'selected' : ''} ${!affordable ? 'disabled' : ''}" 
                            onclick="HV.Game.selectCrop('${key}')" ${!affordable ? 'disabled' : ''}>
                <span class="crop-emoji">${crop.emoji}</span>
                <span class="crop-label">${crop.name}</span>
                <span class="crop-cost">${HV.Utils.formatMoney(cost)}</span>
            </button>`;
        });
        html += `<button class="btn btn-primary btn-sm" onclick="HV.Game.finishPlanting()" style="align-self:center;margin-left:10px;">Done ✓</button>`;
        el.innerHTML = html;
    },
    hideCropSelector() {
        document.getElementById('crop-selector')?.classList.add('hidden');
    },

    // ---- Bank Dashboard ----
    showBankDashboard() {
        const state = HV.State;
        const el = document.getElementById('bank-dashboard');
        if (!el) return;

        const interest = HV.BankSystem.transactionHistory.filter(t => t.type === 'interest').reduce((s, t) => s + t.amount, 0);
        const locked = state.season <= state.savingsLockedUntil;

        el.innerHTML = `
            <button class="panel-close" onclick="HV.UI.hidePanel('bank-dashboard');HV.Game.finishBanking()">✕</button>
            <h2 class="panel-title">🏦 Agri-Bank Dashboard</h2>
            
            <div class="bank-accounts">
                <div class="account-card">
                    <div class="account-name">💰 Farm Wallet</div>
                    <div class="account-balance">${HV.Utils.formatMoney(state.wallet)}</div>
                    <div class="account-detail">Instant access • At risk</div>
                </div>
                <div class="account-card">
                    <div class="account-name">🏦 Savings</div>
                    <div class="account-balance">${HV.Utils.formatMoney(state.savings)}</div>
                    <div class="account-detail">${state.interestRate * 100}% interest/season ${locked ? '• 🔒 Locked' : '• Unlocked'}</div>
                </div>
                <div class="account-card">
                    <div class="account-name">📈 Investment</div>
                    <div class="account-balance">${HV.Utils.formatMoney(state.investment)}</div>
                    <div class="account-detail">Variable returns • Higher risk</div>
                </div>
            </div>
            
            <div style="margin-bottom:20px;">
                <h3 style="font-family:var(--font-heading);font-weight:700;font-size:1rem;margin-bottom:12px;color:var(--text-secondary);">Transfer Funds</h3>
                <div class="bank-actions">
                    <input type="number" id="bank-amount" class="bank-input" placeholder="Amount..." min="1" max="${state.wallet}" value="${Math.min(50, state.wallet)}">
                </div>
                <div class="bank-actions" style="flex-wrap:wrap;">
                    <button class="btn btn-success btn-sm" onclick="HV.Game.bankAction('deposit','savings')">Deposit to Savings</button>
                    <button class="btn btn-primary btn-sm" onclick="HV.Game.bankAction('deposit','investment')">Invest</button>
                    <button class="btn btn-outline btn-sm" onclick="HV.Game.bankAction('withdraw','savings')" ${locked ? 'disabled style="opacity:0.4"' : ''}>
                        Withdraw Savings ${locked ? '🔒' : ''}
                    </button>
                    <button class="btn btn-outline btn-sm" onclick="HV.Game.bankAction('withdraw','investment')">Withdraw Investment</button>
                </div>
            </div>
            
            <div style="margin-bottom:20px;">
                <h3 style="font-family:var(--font-heading);font-weight:700;font-size:1rem;margin-bottom:12px;color:var(--text-secondary);">Insurance</h3>
                <div class="bank-actions">
                    <button class="btn ${state.hasInsurance ? 'btn-outline' : 'btn-success'} btn-sm" 
                            onclick="HV.Game.buyInsurance()" ${state.hasInsurance ? 'disabled' : ''}>
                        ${state.hasInsurance ? '🛡️ Insured ✓' : '🛡️ Buy Insurance $20'}
                    </button>
                </div>
                <p style="font-size:0.75rem;color:var(--text-dim);margin-top:6px;">Reduces storm & theft losses by 50% this season</p>
            </div>
            
            <button class="btn btn-primary w-full" onclick="HV.UI.hidePanel('bank-dashboard');HV.Game.finishBanking()">Continue →</button>
        `;

        this.showPanel('bank-dashboard');
    },

    // ---- Market Panel ----
    showMarketPanel(harvestedCrops) {
        const el = document.getElementById('market-panel');
        if (!el) return;

        let cropListHtml = '';
        Object.entries(harvestedCrops || {}).forEach(([key, qty]) => {
            if (qty <= 0) return;
            const crop = HV.CROPS[key];
            const price = HV.MarketSystem.getPrice(key);
            const trend = HV.MarketSystem.getTrend(key);
            const trendIcon = trend > 0 ? '▲' : trend < 0 ? '▼' : '─';
            const trendClass = trend > 0 ? 'price-up' : trend < 0 ? 'price-down' : '';

            cropListHtml += `
                <div class="market-item">
                    <div class="crop-info">
                        <span class="crop-icon">${crop.emoji}</span>
                        <div>
                            <div class="crop-name">${crop.name}</div>
                            <div style="font-size:0.75rem;color:var(--text-dim)">Qty: ${qty}</div>
                        </div>
                    </div>
                    <div style="text-align:right;">
                        <div class="crop-price ${trendClass}">${HV.Utils.formatMoney(price)} <span class="price-trend">${trendIcon}</span></div>
                        <div style="font-size:0.75rem;color:var(--gold)">Total: ${HV.Utils.formatMoney(price * qty)}</div>
                    </div>
                </div>`;
        });

        // Price history chart
        let chartCanvasHtml = '<div class="market-chart-container"><canvas id="market-chart"></canvas></div>';

        // Need vs Want items
        const wantItems = [
            { name: 'Fancy Seeds', emoji: '✨', cost: 30, type: 'want' },
            { name: 'Gold Shovel', emoji: '⛏️', cost: 25, type: 'want' },
            { name: 'Farm Decoration', emoji: '🎨', cost: 15, type: 'want' }
        ];
        const needItems = [
            { name: 'Basic Seeds', emoji: '🌱', cost: 10, type: 'need' },
            { name: 'Fertilizer', emoji: '💊', cost: 12, type: 'need' }
        ];

        let shopHtml = '<h3 style="font-family:var(--font-heading);font-weight:700;font-size:1rem;margin:16px 0 10px;color:var(--text-secondary);">Shop: Needs vs Wants</h3>';
        shopHtml += '<div class="market-grid">';
        [...needItems, ...wantItems].forEach(item => {
            const color = item.type === 'need' ? 'var(--green)' : 'var(--orange)';
            shopHtml += `
                <div class="market-item" onclick="HV.Game.buyItem('${item.type}', ${item.cost}, '${item.name}')">
                    <div class="crop-info">
                        <span class="crop-icon">${item.emoji}</span>
                        <div>
                            <div class="crop-name">${item.name}</div>
                            <div style="font-size:0.7rem;color:${color};text-transform:uppercase;font-weight:600">${item.type}</div>
                        </div>
                    </div>
                    <div class="crop-price">${HV.Utils.formatMoney(item.cost)}</div>
                </div>`;
        });
        shopHtml += '</div>';

        const totalValue = Object.entries(harvestedCrops || {}).reduce((sum, [k, q]) => sum + HV.MarketSystem.getPrice(k) * q, 0);

        el.innerHTML = `
            <button class="panel-close" onclick="HV.UI.hidePanel('market-panel');HV.Game.finishSelling()">✕</button>
            <h2 class="panel-title">🏪 Farm Market</h2>
            
            ${chartCanvasHtml}
            
            <h3 style="font-family:var(--font-heading);font-weight:700;font-size:1rem;margin-bottom:10px;color:var(--text-secondary);">Your Harvest</h3>
            <div class="market-grid">${cropListHtml || '<p style="color:var(--text-dim);">No crops to sell this season.</p>'}</div>
            
            ${totalValue > 0 ? `<button class="btn btn-success w-full mt-2" onclick="HV.Game.sellAllCrops()">Sell All Crops — ${HV.Utils.formatMoney(totalValue)}</button>` : ''}
            
            ${shopHtml}
            
            <button class="btn btn-primary w-full mt-2" onclick="HV.UI.hidePanel('market-panel');HV.Game.finishSelling()">Continue →</button>
        `;

        this.showPanel('market-panel');

        // Draw price chart after DOM update
        setTimeout(() => this.drawPriceChart(), 50);
    },

    drawPriceChart() {
        const canvas = document.getElementById('market-chart');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.parentElement.clientWidth - 32;
        const h = canvas.parentElement.clientHeight - 32;
        canvas.width = w;
        canvas.height = h;

        const history = HV.State.priceHistory;
        const keys = Object.keys(history);
        if (keys.length === 0) return;

        // Find min/max across all crops
        let allPrices = [];
        keys.forEach(k => allPrices.push(...history[k]));
        const minP = Math.min(...allPrices) * 0.8;
        const maxP = Math.max(...allPrices) * 1.1;
        const maxLen = Math.max(...keys.map(k => history[k].length));

        // Grid lines
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 5; i++) {
            const gy = (h / 5) * i;
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(w, gy);
            ctx.stroke();
        }

        const colors = { corn: '#F9A825', wheat: '#D4A24C', rice: '#66BB6A', tomato: '#E53935', sunflower: '#FDD835' };

        keys.forEach(key => {
            const prices = history[key];
            if (prices.length < 2) return;

            ctx.strokeStyle = colors[key] || '#fff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            prices.forEach((p, i) => {
                const x = (i / (maxLen - 1 || 1)) * w;
                const y = h - ((p - minP) / (maxP - minP || 1)) * h;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();

            // Label last point
            const lastP = prices[prices.length - 1];
            const lx = ((prices.length - 1) / (maxLen - 1 || 1)) * w;
            const ly = h - ((lastP - minP) / (maxP - minP || 1)) * h;
            ctx.fillStyle = colors[key] || '#fff';
            ctx.font = '10px Inter, sans-serif';
            ctx.fillText(HV.CROPS[key]?.emoji + ' $' + lastP, Math.min(lx + 4, w - 50), ly - 4);
        });
    },

    // ---- Scam Alert ----
    showScamAlert(scam) {
        const el = document.getElementById('scam-alert');
        if (!el) return;

        let bodyHtml = `<p>${scam.body}</p>`;
        if (scam.url) bodyHtml += `<span class="scam-url">${scam.url}</span>`;
        if (scam.showPinFields) {
            bodyHtml += `<div class="scam-pin-fields">
                <input class="pin-box" maxlength="1" disabled value="?">
                <input class="pin-box" maxlength="1" disabled value="?">
                <input class="pin-box" maxlength="1" disabled value="?">
                <input class="pin-box" maxlength="1" disabled value="?">
            </div>`;
        }

        // Red flags (shown after decision)
        let redFlagsHtml = `<div id="scam-red-flags" class="hidden" style="margin-top:16px;padding:14px;background:rgba(255,68,68,0.08);border-radius:var(--radius-md);border:1px solid var(--red-dim);">
            <h4 style="color:var(--red);font-family:var(--font-heading);font-size:0.85rem;margin-bottom:8px;">🚩 Red Flags to Watch For:</h4>
            <ul style="color:var(--text-secondary);font-size:0.8rem;line-height:1.8;padding-left:16px;">
                ${scam.redFlags.map(f => `<li>${f}</li>`).join('')}
            </ul>
        </div>`;

        el.innerHTML = `
            <div class="scam-card">
                <div class="scam-header">
                    <span class="alert-icon">${scam.emoji}</span>
                    <span class="scam-type">${scam.type}</span>
                </div>
                <h3 style="font-family:var(--font-heading);font-weight:700;font-size:1.1rem;margin-bottom:12px;">${scam.title}</h3>
                <div class="scam-body">${bodyHtml}</div>
                <div class="scam-actions" id="scam-actions">
                    <button class="btn btn-danger w-full" onclick="HV.Game.handleScam('accept')">
                        ${scam.showPinFields ? '🔑 Give PIN' : '✓ Accept Offer'}
                    </button>
                    <button class="btn btn-success w-full" onclick="HV.Game.handleScam('report')">
                        🛡️ Report Scam
                    </button>
                </div>
                ${redFlagsHtml}
            </div>
        `;
        el.classList.remove('hidden');
    },

    showScamResult(correct, message) {
        const actionsEl = document.getElementById('scam-actions');
        const flagsEl = document.getElementById('scam-red-flags');

        if (actionsEl) {
            actionsEl.innerHTML = `
                <div style="text-align:center;width:100%;">
                    <div style="font-size:2.5rem;margin-bottom:10px;">${correct ? '✅' : '❌'}</div>
                    <div style="font-family:var(--font-heading);font-weight:800;font-size:1.1rem;color:${correct ? 'var(--green)' : 'var(--red)'};">
                        ${correct ? 'SCAM CORRECTLY REPORTED!' : 'YOU FELL FOR THE SCAM!'}
                    </div>
                    <p style="color:var(--text-secondary);font-size:0.9rem;margin-top:8px;">${message}</p>
                    <button class="btn btn-primary mt-2" onclick="HV.UI.hidePanel('scam-alert');HV.Game.finishScamCheck()">Continue →</button>
                </div>
            `;
        }
        if (flagsEl) flagsEl.classList.remove('hidden');
    },

    // ---- Event Overlay ----
    showEvent(event, result) {
        const el = document.getElementById('event-overlay');
        if (!el) return;

        const isGood = event.type === 'good';
        const titleClass = isGood ? 'good' : (event.id === 'market_crash' ? 'warning' : 'storm');
        const impactClass = (result.loss > 0) ? 'loss' : 'gain';
        const impactText = result.loss > 0 ? `-${HV.Utils.formatMoney(result.loss)}` :
            result.gain > 0 ? `+${HV.Utils.formatMoney(result.gain)}` : '';

        el.innerHTML = `
            <div class="event-card">
                <div class="event-icon">${event.emoji}</div>
                <h2 class="event-title ${titleClass}">${event.name}</h2>
                <p class="event-desc">${event.desc}</p>
                <p class="event-impact ${impactClass}">${impactText ? impactText : ''}</p>
                <p style="color:var(--text-secondary);font-size:0.9rem;margin-bottom:20px;">${result.message}</p>
                <button class="btn ${isGood ? 'btn-success' : 'btn-primary'}" onclick="HV.UI.hidePanel('event-overlay');HV.Game.finishEvent()">Continue →</button>
            </div>
        `;
        el.classList.remove('hidden');

        // Trigger particles
        if (!isGood) {
            // Red danger particles
            HV.ParticleSystem.add('glow', window.innerWidth / 2, window.innerHeight / 2, {
                count: 20, color: '#FF4444', size: HV.Utils.random(3, 8), life: 60,
                vx: HV.Utils.random(-4, 4), vy: HV.Utils.random(-4, 4), gravity: 0
            });
        } else {
            HV.ParticleSystem.spawnConfetti(window.innerWidth, window.innerHeight);
        }
    },

    // ---- Season Summary ----
    showSeasonSummary(data) {
        const el = document.getElementById('season-summary');
        if (!el) return;

        el.innerHTML = `
            <button class="panel-close" onclick="HV.UI.hidePanel('season-summary');HV.Game.finishSeason()">✕</button>
            <h2 class="panel-title">📊 Season ${data.season} Summary</h2>
            
            <div class="summary-stats">
                <div class="summary-stat">
                    <div class="stat-value text-gold">${HV.Utils.formatMoney(data.earnings)}</div>
                    <div class="stat-label">Earnings</div>
                </div>
                <div class="summary-stat">
                    <div class="stat-value text-red">${HV.Utils.formatMoney(data.expenses)}</div>
                    <div class="stat-label">Expenses</div>
                </div>
                <div class="summary-stat">
                    <div class="stat-value text-green">${HV.Utils.formatMoney(data.interest.savings)}</div>
                    <div class="stat-label">Savings Interest</div>
                </div>
                <div class="summary-stat">
                    <div class="stat-value ${data.interest.investment >= 0 ? 'text-cyan' : 'text-red'}">${HV.Utils.formatMoney(data.interest.investment)}</div>
                    <div class="stat-label">Investment Return</div>
                </div>
            </div>
            
            <div class="summary-stats">
                <div class="summary-stat">
                    <div class="stat-value text-gold">${HV.Utils.formatMoney(HV.State.getTotalWealth())}</div>
                    <div class="stat-label">Total Wealth</div>
                </div>
                <div class="summary-stat">
                    <div class="stat-value" style="color:${HV.RiskEngine.getRiskCategory().color}">${HV.RiskEngine.getRiskCategory().label}</div>
                    <div class="stat-label">Risk Level</div>
                </div>
            </div>
            
            <button class="btn btn-primary w-full mt-2" onclick="HV.UI.hidePanel('season-summary');HV.Game.finishSeason()">
                ${HV.State.season < HV.State.maxSeasons ? 'Next Season →' : 'View Results 🏆'}
            </button>
        `;
        this.showPanel('season-summary');
    },

    // ---- Upgrade Shop ----
    showUpgradeShop() {
        const el = document.getElementById('upgrade-shop');
        if (!el) return;

        let cardsHtml = '';
        Object.entries(HV.UPGRADES).forEach(([key, up]) => {
            const owned = HV.State.ownedUpgrades.includes(key);
            const affordable = HV.State.wallet >= up.cost;
            cardsHtml += `
                <div class="upgrade-card ${owned ? 'owned' : ''}" onclick="${!owned && affordable ? `HV.Game.buyUpgrade('${key}')` : ''}">
                    <div class="upgrade-icon">${up.emoji}</div>
                    <div class="upgrade-name">${up.name}</div>
                    <div class="upgrade-desc">${up.desc}</div>
                    <div class="upgrade-cost">${owned ? '✓ Owned' : HV.Utils.formatMoney(up.cost)}</div>
                </div>`;
        });

        el.innerHTML = `
            <button class="panel-close" onclick="HV.UI.hidePanel('upgrade-shop');HV.Game.finishUpgrades()">✕</button>
            <h2 class="panel-title">🔧 Farm Upgrades</h2>
            <p style="color:var(--text-secondary);font-size:0.85rem;margin-bottom:16px;">Wallet: <span class="text-gold">${HV.Utils.formatMoney(HV.State.wallet)}</span></p>
            <div class="upgrades-grid">${cardsHtml}</div>
            <button class="btn btn-primary w-full mt-2" onclick="HV.UI.hidePanel('upgrade-shop');HV.Game.finishUpgrades()">Continue →</button>
        `;
        this.showPanel('upgrade-shop');
    },

    // ---- Results Screen ----
    showResults() {
        const el = document.getElementById('results-screen');
        if (!el) return;

        const personality = HV.PersonalityEngine.calculate();
        const m = personality.metrics;

        const metricColors = {
            scamAwareness: '#00E676',
            savingRate: '#FFD700',
            riskTolerance: '#FF9800',
            spendingDiscipline: '#00BFFF',
            insuranceScore: '#BB86FC'
        };
        const metricLabels = {
            scamAwareness: 'Scam Awareness',
            savingRate: 'Saving Rate',
            riskTolerance: 'Risk Tolerance',
            spendingDiscipline: 'Spending Discipline',
            insuranceScore: 'Insurance Score'
        };

        let metricsHtml = '';
        Object.entries(m).forEach(([key, val]) => {
            metricsHtml += `
                <div class="metric-card">
                    <div style="font-family:var(--font-heading);font-weight:800;font-size:1.4rem;color:${metricColors[key]}">${val}%</div>
                    <div style="font-size:0.7rem;color:var(--text-secondary);text-transform:uppercase;letter-spacing:1px;margin-top:4px;">${metricLabels[key]}</div>
                    <div class="metric-bar"><div class="metric-bar-fill" style="width:${val}%;background:${metricColors[key]}"></div></div>
                </div>`;
        });

        el.innerHTML = `
            <div class="results-personality">
                <div class="personality-icon">${personality.icon}</div>
                <h1 class="personality-type">${personality.type}</h1>
                <p class="personality-desc">${personality.desc}</p>
            </div>
            
            <div class="results-metrics">${metricsHtml}</div>
            
            <div style="text-align:center;margin-bottom:20px;">
                <div style="font-family:var(--font-heading);font-weight:700;font-size:0.85rem;color:var(--text-secondary);margin-bottom:8px;">FINAL NET WORTH</div>
                <div style="font-family:var(--font-heading);font-weight:900;font-size:2.5rem;color:var(--gold);">${HV.Utils.formatMoney(HV.State.getTotalWealth())}</div>
            </div>
            
            <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
                <button class="btn btn-primary btn-lg" onclick="HV.Game.restart()">Play Again 🔄</button>
            </div>
            
            <p class="title-tagline" style="margin-top:2rem;text-align:center;">LEARN. SAVE. GROW.</p>
        `;
        el.classList.remove('hidden');

        // Confetti!
        const confettiInterval = setInterval(() => {
            HV.ParticleSystem.spawnConfetti(window.innerWidth, window.innerHeight);
        }, 200);
        setTimeout(() => clearInterval(confettiInterval), 5000);
    },

    // ---- Advisor Popup ----
    showAdvisor(advice) {
        const el = document.getElementById('advisor-popup');
        if (!el) return;

        el.innerHTML = `
            <div class="advisor-header">
                <span class="advisor-avatar">${advice.avatar}</span>
                <span class="advisor-name">${advice.name}</span>
                ${!advice.reliable ? '<span style="font-size:0.6rem;color:var(--orange);margin-left:auto;">⚠️</span>' : ''}
            </div>
            <p class="advisor-message">${advice.text}</p>
            <button class="advisor-dismiss" onclick="document.getElementById('advisor-popup').classList.add('hidden')">Got it</button>
        `;
        el.classList.remove('hidden');
        setTimeout(() => el.classList.add('hidden'), 8000);
    },

    // ---- Tutorial ----
    tutorialSteps: [
        { icon: '🌾', title: 'Welcome to Harvest Vault!', text: 'You\'re a smart farmer managing a futuristic farm economy. Your success depends on smart financial decisions!' },
        { icon: '🌱', title: 'Plant Crops', text: 'Click an empty plot to plant crops. Different crops have different costs and values. Diversify for safety!' },
        { icon: '💰', title: 'Earn & Decide', text: 'After harvesting, sell crops at the market. Then decide: keep cash in your wallet or save it in the bank.' },
        { icon: '🏦', title: 'Banking Matters', text: 'Money in the bank earns interest each season. But it\'s locked for one season. Money in your wallet can be lost!' },
        { icon: '⛈️', title: 'Beware of Risks!', text: 'Storms, pests, and thieves can destroy your wallet cash. Only banked money is safe. Watch your Risk Meter!' },
        { icon: '🛡️', title: 'Detect Scams', text: 'Scammers will try to trick you! Look for red flags: misspelled URLs, PIN requests, too-good-to-be-true offers.' },
        { icon: '🏆', title: 'Survive 10 Seasons', text: 'Manage money wisely through 10 seasons. At the end, you\'ll get a Financial Personality Score. Good luck!' }
    ],

    showTutorial(step = 0) {
        const el = document.getElementById('tutorial-overlay');
        if (!el) return;

        const s = this.tutorialSteps[step];
        const total = this.tutorialSteps.length;

        let dots = '';
        for (let i = 0; i < total; i++) {
            dots += `<div class="step-dot ${i < step ? 'done' : ''} ${i === step ? 'active' : ''}"></div>`;
        }

        el.innerHTML = `
            <div class="tutorial-card">
                <div class="tutorial-step-indicator">${dots}</div>
                <div class="tutorial-icon">${s.icon}</div>
                <h3 class="tutorial-title">${s.title}</h3>
                <p class="tutorial-text">${s.text}</p>
                <div style="display:flex;gap:10px;justify-content:center;">
                    ${step > 0 ? `<button class="btn btn-outline btn-sm" onclick="HV.UI.showTutorial(${step - 1})">← Back</button>` : ''}
                    <button class="btn btn-primary" onclick="${step < total - 1 ? `HV.UI.showTutorial(${step + 1})` : 'HV.Game.startGame()'}">
                        ${step < total - 1 ? 'Next →' : 'Start Farming! 🚜'}
                    </button>
                </div>
            </div>
        `;
        el.classList.remove('hidden');
    },

    hideTutorial() {
        document.getElementById('tutorial-overlay')?.classList.add('hidden');
    }
};

console.log('🖼️ Harvest Vault UI loaded');
