/* ============================================
   HARVEST VAULT - Farm Renderer
   Canvas rendering: sky, farm, crops, effects
   ============================================ */

// ---- Particle System ----
HV.ParticleSystem = {
    particles: [],

    add(type, x, y, options = {}) {
        const count = options.count || 1;
        for (let i = 0; i < count; i++) {
            this.particles.push({
                type,
                x: x + HV.Utils.random(-10, 10),
                y: y + HV.Utils.random(-10, 10),
                vx: options.vx || HV.Utils.random(-2, 2),
                vy: options.vy || HV.Utils.random(-4, -1),
                life: options.life || 60,
                maxLife: options.life || 60,
                size: options.size || HV.Utils.random(3, 8),
                color: options.color || '#FFD700',
                gravity: options.gravity || 0.05,
                text: options.text || null,
                rotation: HV.Utils.random(0, Math.PI * 2),
                rotSpeed: HV.Utils.random(-0.1, 0.1)
            });
        }
    },

    update() {
        this.particles = this.particles.filter(p => {
            p.life--;
            p.x += p.vx;
            p.y += p.vy;
            p.vy += p.gravity;
            p.rotation += p.rotSpeed;
            return p.life > 0;
        });
    },

    render(ctx) {
        this.particles.forEach(p => {
            const alpha = p.life / p.maxLife;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);

            if (p.text) {
                ctx.font = `${p.size * 2}px Arial`;
                ctx.fillText(p.text, 0, 0);
            } else if (p.type === 'rain') {
                ctx.strokeStyle = 'rgba(150, 200, 255, 0.5)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(p.vx * 2, p.vy * 2);
                ctx.stroke();
            } else if (p.type === 'confetti') {
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
            } else {
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(0, 0, p.size, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        });
    },

    spawnRain(w, h) {
        for (let i = 0; i < 3; i++) {
            this.add('rain', HV.Utils.random(0, w), HV.Utils.random(-50, 0), {
                vx: HV.Utils.random(-1, -0.5),
                vy: HV.Utils.random(8, 14),
                life: 40,
                gravity: 0.1,
                size: 1
            });
        }
    },

    spawnCoins(x, y) {
        this.add('coin', x, y, {
            count: 8,
            vx: HV.Utils.random(-3, 3),
            vy: HV.Utils.random(-6, -3),
            life: 50,
            color: '#FFD700',
            size: HV.Utils.random(4, 7),
            gravity: 0.12
        });
        // Floating $ text
        this.add('text', x, y - 10, {
            count: 1,
            vx: 0,
            vy: -1.5,
            life: 40,
            gravity: 0,
            text: '$',
            size: 10,
            color: '#FFD700'
        });
    },

    spawnConfetti(w, h) {
        const colors = ['#FF4444', '#FFD700', '#00E676', '#00BFFF', '#FF9800', '#BB86FC'];
        for (let i = 0; i < 5; i++) {
            this.add('confetti', HV.Utils.random(0, w), HV.Utils.random(-20, h * 0.3), {
                vx: HV.Utils.random(-2, 2),
                vy: HV.Utils.random(1, 4),
                life: 120,
                gravity: 0.03,
                size: HV.Utils.random(4, 10),
                color: HV.Utils.randomChoice(colors)
            });
        }
    },

    clear() { this.particles = []; }
};

// ---- Farm Renderer ----
HV.FarmRenderer = {
    canvas: null,
    ctx: null,
    width: 0,
    height: 0,
    frameCount: 0,
    clouds: [],
    plotRects: [],
    hoveredPlot: -1,
    lightningTimer: 0,

    init(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.resize();
        this.initClouds();
        window.addEventListener('resize', () => this.resize());
    },

    resize() {
        const dpr = window.devicePixelRatio || 1;
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width * dpr;
        this.canvas.height = this.height * dpr;
        this.canvas.style.width = this.width + 'px';
        this.canvas.style.height = this.height + 'px';
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.calculatePlotPositions();
    },

    initClouds() {
        this.clouds = [];
        for (let i = 0; i < 6; i++) {
            this.clouds.push({
                x: HV.Utils.random(0, this.width || 800),
                y: HV.Utils.random(40, 180),
                w: HV.Utils.random(80, 200),
                speed: HV.Utils.random(0.2, 0.8),
                opacity: HV.Utils.random(0.3, 0.7)
            });
        }
    },

    calculatePlotPositions() {
        const cols = 5, rows = 3;
        const farmTop = this.height * 0.48;
        const farmH = this.height * 0.38;
        const farmLeft = this.width * 0.08;
        const farmW = this.width * 0.6;
        const gap = 6;
        const plotW = (farmW - gap * (cols - 1)) / cols;
        const plotH = (farmH - gap * (rows - 1)) / rows;

        this.plotRects = [];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                this.plotRects.push({
                    x: farmLeft + c * (plotW + gap),
                    y: farmTop + r * (plotH + gap),
                    w: plotW,
                    h: plotH,
                    idx: r * cols + c
                });
            }
        }
    },

    getPlotAtPoint(px, py) {
        for (const rect of this.plotRects) {
            if (px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h) {
                return rect.idx;
            }
        }
        return -1;
    },

    render() {
        const ctx = this.ctx;
        const w = this.width, h = this.height;
        const state = HV.State;
        this.frameCount++;

        // Clear
        ctx.clearRect(0, 0, w, h);

        // ---- Sky ----
        this.renderSky(ctx, w, h);

        // ---- Clouds ----
        this.renderClouds(ctx, w);

        // ---- Sun / Moon ----
        this.renderCelestial(ctx, w, h);

        // ---- Hills ----
        this.renderHills(ctx, w, h);

        // ---- Buildings ----
        this.renderBuildings(ctx, w, h);

        // ---- Farm Ground ----
        this.renderFarmGround(ctx, w, h);

        // ---- Plots & Crops ----
        this.renderPlots(ctx, state);

        // ---- Farmer Character ----
        this.renderFarmer(ctx, w, h);

        // ---- Weather Effects ----
        if (state.weather === 'rainy' || state.weather === 'stormy') {
            HV.ParticleSystem.spawnRain(w, h);
        }
        if (state.weather === 'stormy') {
            this.renderLightning(ctx, w, h);
        }

        // ---- Particles ----
        HV.ParticleSystem.update();
        HV.ParticleSystem.render(ctx);
    },

    renderSky(ctx, w, h) {
        const t = HV.State.dayTime;
        let c1, c2, c3;
        if (t < 0.25) { // Night to sunrise
            const p = t / 0.25;
            c1 = HV.Utils.colorInterp('#0a0e2e', '#1a1040', p);
            c2 = HV.Utils.colorInterp('#0d1117', '#4a2060', p);
            c3 = HV.Utils.colorInterp('#0d1117', '#ff6b3d', p);
        } else if (t < 0.4) { // Sunrise
            const p = (t - 0.25) / 0.15;
            c1 = HV.Utils.colorInterp('#1a1040', '#4a90d0', p);
            c2 = HV.Utils.colorInterp('#4a2060', '#87CEEB', p);
            c3 = HV.Utils.colorInterp('#ff6b3d', '#ffd700', p);
        } else if (t < 0.7) { // Day
            c1 = '#4a90d0';
            c2 = '#87CEEB';
            c3 = '#B0E0FF';
        } else if (t < 0.85) { // Sunset
            const p = (t - 0.7) / 0.15;
            c1 = HV.Utils.colorInterp('#4a90d0', '#2d1b4e', p);
            c2 = HV.Utils.colorInterp('#87CEEB', '#8b3a62', p);
            c3 = HV.Utils.colorInterp('#B0E0FF', '#ff6b3d', p);
        } else { // Night
            const p = (t - 0.85) / 0.15;
            c1 = HV.Utils.colorInterp('#2d1b4e', '#0a0e2e', p);
            c2 = HV.Utils.colorInterp('#8b3a62', '#0d1117', p);
            c3 = HV.Utils.colorInterp('#ff6b3d', '#0d1117', p);
        }

        // Stormy sky
        if (HV.State.weather === 'stormy') {
            c1 = '#1a1a2a';
            c2 = '#2a2a3a';
            c3 = '#3a3a4a';
        } else if (HV.State.weather === 'cloudy' || HV.State.weather === 'rainy') {
            c1 = HV.Utils.colorInterp(c1, '#4a4a5a', 0.4);
            c2 = HV.Utils.colorInterp(c2, '#5a5a6a', 0.3);
        }

        const grad = ctx.createLinearGradient(0, 0, 0, h * 0.6);
        grad.addColorStop(0, c1);
        grad.addColorStop(0.5, c2);
        grad.addColorStop(1, c3);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
    },

    renderClouds(ctx, w) {
        this.clouds.forEach(c => {
            c.x += c.speed;
            if (c.x > w + c.w) c.x = -c.w;

            const opacity = HV.State.weather === 'stormy' ? c.opacity * 1.5 :
                HV.State.weather === 'rainy' ? c.opacity * 1.2 : c.opacity;

            ctx.fillStyle = HV.State.weather === 'stormy'
                ? `rgba(40, 40, 50, ${Math.min(opacity, 0.9)})`
                : `rgba(255, 255, 255, ${Math.min(opacity, 0.8)})`;

            // Draw cloud shape
            const cx = c.x, cy = c.y, cw = c.w;
            ctx.beginPath();
            ctx.arc(cx, cy, cw * 0.15, 0, Math.PI * 2);
            ctx.arc(cx + cw * 0.2, cy - cw * 0.08, cw * 0.2, 0, Math.PI * 2);
            ctx.arc(cx + cw * 0.45, cy - cw * 0.05, cw * 0.18, 0, Math.PI * 2);
            ctx.arc(cx + cw * 0.35, cy + cw * 0.02, cw * 0.15, 0, Math.PI * 2);
            ctx.arc(cx + cw * 0.6, cy, cw * 0.13, 0, Math.PI * 2);
            ctx.fill();
        });
    },

    renderCelestial(ctx, w, h) {
        const t = HV.State.dayTime;
        if (HV.State.weather === 'stormy') return;

        if (t > 0.2 && t < 0.8) {
            // Sun
            const sunProgress = (t - 0.2) / 0.6;
            const sunX = w * 0.15 + (w * 0.7) * sunProgress;
            const sunY = h * 0.35 - Math.sin(sunProgress * Math.PI) * h * 0.25;

            // Glow
            const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 60);
            glow.addColorStop(0, 'rgba(255, 230, 100, 0.6)');
            glow.addColorStop(0.5, 'rgba(255, 200, 50, 0.15)');
            glow.addColorStop(1, 'rgba(255, 200, 50, 0)');
            ctx.fillStyle = glow;
            ctx.fillRect(sunX - 60, sunY - 60, 120, 120);

            // Sun body
            ctx.fillStyle = '#FFE066';
            ctx.beginPath();
            ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
            ctx.fill();

            // Rays
            ctx.strokeStyle = 'rgba(255, 230, 100, 0.3)';
            ctx.lineWidth = 2;
            for (let i = 0; i < 8; i++) {
                const angle = (i / 8) * Math.PI * 2 + this.frameCount * 0.005;
                ctx.beginPath();
                ctx.moveTo(sunX + Math.cos(angle) * 28, sunY + Math.sin(angle) * 28);
                ctx.lineTo(sunX + Math.cos(angle) * 40, sunY + Math.sin(angle) * 40);
                ctx.stroke();
            }
        }
    },

    renderHills(ctx, w, h) {
        const groundY = h * 0.45;

        // Far hills
        ctx.fillStyle = '#2d5a27';
        ctx.beginPath();
        ctx.moveTo(0, groundY + 20);
        for (let x = 0; x <= w; x += 40) {
            ctx.lineTo(x, groundY + 20 + Math.sin(x * 0.008 + 1) * 25 - Math.sin(x * 0.003) * 15);
        }
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.fill();

        // Near hills
        ctx.fillStyle = '#3a7a32';
        ctx.beginPath();
        ctx.moveTo(0, groundY + 40);
        for (let x = 0; x <= w; x += 30) {
            ctx.lineTo(x, groundY + 40 + Math.sin(x * 0.01 + 2) * 15);
        }
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.fill();
    },

    renderBuildings(ctx, w, h) {
        // Agri-Bank building (right side)
        const bx = w * 0.75, by = h * 0.32, bw = w * 0.18, bh = h * 0.2;

        // Building body
        ctx.fillStyle = '#d4c4a0';
        ctx.fillRect(bx, by, bw, bh);

        // Roof (triangle)
        ctx.fillStyle = '#8B4513';
        ctx.beginPath();
        ctx.moveTo(bx - 10, by);
        ctx.lineTo(bx + bw / 2, by - bh * 0.35);
        ctx.lineTo(bx + bw + 10, by);
        ctx.fill();

        // Columns
        const colW = bw * 0.06;
        for (let i = 0; i < 4; i++) {
            const cx = bx + bw * 0.15 + i * (bw * 0.22);
            ctx.fillStyle = '#c0b090';
            ctx.fillRect(cx, by + bh * 0.1, colW, bh * 0.7);
            // Column cap
            ctx.fillStyle = '#b0a080';
            ctx.fillRect(cx - 3, by + bh * 0.1, colW + 6, 6);
            ctx.fillRect(cx - 3, by + bh * 0.78, colW + 6, 6);
        }

        // Door
        ctx.fillStyle = '#5a3a1a';
        const doorW = bw * 0.2, doorH = bh * 0.4;
        ctx.fillRect(bx + bw / 2 - doorW / 2, by + bh - doorH, doorW, doorH);
        // Door knob
        ctx.fillStyle = '#FFD700';
        ctx.beginPath();
        ctx.arc(bx + bw / 2 + doorW * 0.2, by + bh - doorH / 2, 3, 0, Math.PI * 2);
        ctx.fill();

        // Sign
        ctx.fillStyle = '#FFD700';
        ctx.font = `bold ${Math.max(12, bw * 0.1)}px 'Outfit', sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('AGRI-BANK', bx + bw / 2, by + bh * 0.25);
        ctx.textAlign = 'left';

        // Market building (far right)
        const mx = w * 0.74, my = h * 0.54, mw = w * 0.12, mh = h * 0.1;
        ctx.fillStyle = '#e8d4b0';
        ctx.fillRect(mx, my, mw, mh);

        // Market awning
        ctx.fillStyle = '#D32F2F';
        ctx.beginPath();
        ctx.moveTo(mx - 8, my);
        ctx.lineTo(mx + mw + 8, my);
        ctx.lineTo(mx + mw + 5, my + mh * 0.3);
        ctx.lineTo(mx - 5, my + mh * 0.3);
        ctx.fill();

        // Striped awning
        ctx.fillStyle = '#FFCDD2';
        for (let i = 0; i < 5; i++) {
            if (i % 2 === 0) continue;
            const sx = mx - 5 + i * ((mw + 13) / 5);
            ctx.fillRect(sx, my, (mw + 13) / 5, mh * 0.3);
        }

        ctx.fillStyle = '#5a3a1a';
        ctx.font = `bold ${Math.max(9, mw * 0.1)}px 'Outfit', sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('MARKET', mx + mw / 2, my + mh * 0.65);
        ctx.textAlign = 'left';
    },

    renderFarmGround(ctx, w, h) {
        const groundY = h * 0.45;
        // Main farm ground
        const grad = ctx.createLinearGradient(0, groundY, 0, h);
        grad.addColorStop(0, '#5a8a44');
        grad.addColorStop(0.3, '#4a7a38');
        grad.addColorStop(1, '#3a6a2c');
        ctx.fillStyle = grad;
        ctx.fillRect(0, groundY, w, h - groundY);

        // Farm path
        ctx.fillStyle = '#8B7355';
        ctx.beginPath();
        ctx.moveTo(w * 0.68, groundY);
        ctx.quadraticCurveTo(w * 0.7, h * 0.6, w * 0.72, h);
        ctx.lineTo(w * 0.78, h);
        ctx.quadraticCurveTo(w * 0.76, h * 0.6, w * 0.74, groundY);
        ctx.fill();
    },

    renderPlots(ctx, state) {
        this.plotRects.forEach((rect, idx) => {
            const plot = state.plots[idx];
            const { x, y, w: pw, h: ph } = rect;
            const isHovered = idx === this.hoveredPlot;

            // Soil
            ctx.fillStyle = plot.crop ? '#7a5a34' : '#6a4a28';
            const cornerR = 6;
            this.roundRect(ctx, x, y, pw, ph, cornerR);
            ctx.fill();

            // Soil lines
            ctx.strokeStyle = 'rgba(0,0,0,0.15)';
            ctx.lineWidth = 1;
            for (let i = 1; i < 4; i++) {
                ctx.beginPath();
                ctx.moveTo(x + 4, y + (ph / 4) * i);
                ctx.lineTo(x + pw - 4, y + (ph / 4) * i);
                ctx.stroke();
            }

            // Hover effect
            if (isHovered && state.phase === 'PLANTING' && !plot.crop) {
                ctx.fillStyle = 'rgba(255, 215, 0, 0.15)';
                this.roundRect(ctx, x, y, pw, ph, cornerR);
                ctx.fill();
                ctx.strokeStyle = 'rgba(255, 215, 0, 0.6)';
                ctx.lineWidth = 2;
                this.roundRect(ctx, x, y, pw, ph, cornerR);
                ctx.stroke();
            }

            // Harvest hover
            if (isHovered && state.phase === 'HARVESTING' && plot.growStage >= 4) {
                ctx.fillStyle = 'rgba(0, 230, 118, 0.15)';
                this.roundRect(ctx, x, y, pw, ph, cornerR);
                ctx.fill();
                ctx.strokeStyle = 'rgba(0, 230, 118, 0.6)';
                ctx.lineWidth = 2;
                this.roundRect(ctx, x, y, pw, ph, cornerR);
                ctx.stroke();
            }

            // Draw crop
            if (plot.crop) {
                this.renderCrop(ctx, x + pw / 2, y + ph * 0.25, pw * 0.6, ph * 0.65, plot);
            }

            // Empty plot indicator
            if (!plot.crop && state.phase === 'PLANTING') {
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
                ctx.lineWidth = 2;
                ctx.setLineDash([4, 4]);
                this.roundRect(ctx, x + 3, y + 3, pw - 6, ph - 6, cornerR - 2);
                ctx.stroke();
                ctx.setLineDash([]);

                // Plus icon
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(x + pw / 2 - 8, y + ph / 2);
                ctx.lineTo(x + pw / 2 + 8, y + ph / 2);
                ctx.moveTo(x + pw / 2, y + ph / 2 - 8);
                ctx.lineTo(x + pw / 2, y + ph / 2 + 8);
                ctx.stroke();
            }
        });
    },

    renderCrop(ctx, cx, cy, maxW, maxH, plot) {
        const cropDef = HV.CROPS[plot.crop];
        if (!cropDef) return;

        const stage = plot.growStage;
        const health = plot.health / 100;
        const bounce = Math.sin(this.frameCount * 0.05 + cx) * 2;

        // Base stem
        const stemH = maxH * (stage / 5) * 0.7;
        ctx.strokeStyle = `rgba(76, 175, 80, ${health})`;
        ctx.lineWidth = Math.max(2, maxW * 0.04);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy + maxH * 0.5);
        ctx.quadraticCurveTo(cx + bounce * 0.5, cy + maxH * 0.5 - stemH * 0.5, cx + bounce, cy + maxH * 0.5 - stemH);
        ctx.stroke();

        if (stage >= 2) {
            // Leaves
            const leafY = cy + maxH * 0.5 - stemH * 0.4;
            ctx.fillStyle = `rgba(100, 200, 100, ${health * 0.8})`;
            ctx.beginPath();
            ctx.ellipse(cx - maxW * 0.12 + bounce * 0.3, leafY, maxW * 0.15, 4, -0.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(cx + maxW * 0.12 + bounce * 0.3, leafY + 5, maxW * 0.13, 3.5, 0.3, 0, Math.PI * 2);
            ctx.fill();
        }

        if (stage >= 3) {
            // More leaves
            const ly2 = cy + maxH * 0.5 - stemH * 0.65;
            ctx.fillStyle = `rgba(80, 180, 80, ${health * 0.7})`;
            ctx.beginPath();
            ctx.ellipse(cx - maxW * 0.1 + bounce * 0.4, ly2, maxW * 0.12, 3, -0.3, 0, Math.PI * 2);
            ctx.fill();
        }

        if (stage >= 4) {
            // Fruit/flower at top
            const topY = cy + maxH * 0.5 - stemH + bounce;
            ctx.fillStyle = cropDef.color;
            ctx.beginPath();
            ctx.arc(cx + bounce, topY, maxW * 0.15, 0, Math.PI * 2);
            ctx.fill();

            // Ready glow
            if (HV.State.phase === 'HARVESTING') {
                ctx.strokeStyle = 'rgba(255, 215, 0, ' + (0.3 + Math.sin(this.frameCount * 0.1) * 0.2) + ')';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(cx + bounce, topY, maxW * 0.2, 0, Math.PI * 2);
                ctx.stroke();
            }
        }

        if (stage === 1) {
            // Seed mound
            ctx.fillStyle = '#8B6914';
            ctx.beginPath();
            ctx.ellipse(cx, cy + maxH * 0.45, maxW * 0.12, 4, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    },

    renderFarmer(ctx, w, h) {
        const fx = w * 0.04, fy = h * 0.55;
        const scale = Math.min(w, h) * 0.0015;

        ctx.save();
        ctx.translate(fx, fy);

        // Body
        ctx.fillStyle = '#4169E1';
        ctx.fillRect(-12 * scale, -5 * scale, 24 * scale, 30 * scale);

        // Head
        ctx.fillStyle = '#FDBCB4';
        ctx.beginPath();
        ctx.arc(0, -18 * scale, 14 * scale, 0, Math.PI * 2);
        ctx.fill();

        // Hat
        ctx.fillStyle = '#D2691E';
        ctx.fillRect(-18 * scale, -30 * scale, 36 * scale, 6 * scale);
        ctx.fillRect(-10 * scale, -38 * scale, 20 * scale, 10 * scale);

        // Eyes
        ctx.fillStyle = '#333';
        ctx.beginPath();
        ctx.arc(-5 * scale, -20 * scale, 2 * scale, 0, Math.PI * 2);
        ctx.arc(5 * scale, -20 * scale, 2 * scale, 0, Math.PI * 2);
        ctx.fill();

        // Smile
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -14 * scale, 5 * scale, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();

        // Legs
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(-10 * scale, 25 * scale, 8 * scale, 18 * scale);
        ctx.fillRect(2 * scale, 25 * scale, 8 * scale, 18 * scale);

        ctx.restore();
    },

    renderLightning(ctx, w, h) {
        if (HV.Utils.chance(2)) {
            this.lightningTimer = 8;
        }
        if (this.lightningTimer > 0) {
            ctx.fillStyle = `rgba(255, 255, 255, ${this.lightningTimer * 0.04})`;
            ctx.fillRect(0, 0, w, h);
            this.lightningTimer--;

            // Lightning bolt
            if (this.lightningTimer > 4) {
                const lx = HV.Utils.random(w * 0.2, w * 0.8);
                ctx.strokeStyle = 'rgba(255, 255, 200, 0.9)';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.moveTo(lx, 0);
                let ly = 0;
                while (ly < h * 0.5) {
                    ly += HV.Utils.random(20, 50);
                    ctx.lineTo(lx + HV.Utils.random(-30, 30), ly);
                }
                ctx.stroke();
            }
        }
    },

    roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }
};

console.log('🎨 Harvest Vault Renderer loaded');
