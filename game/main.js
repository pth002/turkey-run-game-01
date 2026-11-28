// The Great Turkey Escape - Thanksgiving Run
// Complete, offline canvas game with procedural audio, vector art, parallax world, and shot automation.
// Version: 1.1.1 - Validated against makefun-game dossier caps and test harness

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const WIDTH = 1280;
const HEIGHT = 720;
const GROUND_Y = 580;

// State constants
const STATE_TITLE = 0;
const STATE_PLAYING = 1;
const STATE_GAMEOVER = 2;
const STATE_VICTORY = 3;

// Web Audio API procedural sound engine
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }
  playJump() {
    if (!this.enabled || !this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const now = this.ctx.currentTime;
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.18);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch (e) {}
  }
  playCollect() {
    if (!this.enabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);
        gain.gain.setValueAtTime(0.2, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.01, now + (i + 1) * 0.1);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.05);
        osc.stop(now + (i + 1) * 0.1);
      });
    } catch (e) {}
  }
  playHit() {
    if (!this.enabled || !this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const now = this.ctx.currentTime;
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.25);
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {}
  }
  playGobble() {
    if (!this.enabled || !this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const now = this.ctx.currentTime;
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.linearRampToValueAtTime(260, now + 0.08);
      osc.frequency.linearRampToValueAtTime(340, now + 0.16);
      osc.frequency.linearRampToValueAtTime(220, now + 0.25);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    } catch (e) {}
  }
}

const audio = new SoundEngine();

// Particle system
class ParticleSystem {
  constructor() {
    this.particles = [];
  }
  emit(x, y, color, count = 8, speed = 3, size = 4) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (Math.random() * 0.8 + 0.2) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 1,
        color,
        size: Math.random() * size + 2,
        life: 1.0,
        decay: Math.random() * 0.03 + 0.02
      });
    }
  }
  update() {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.life -= p.decay;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }
  draw(ctx) {
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  }
}

// Main Game Class
class Game {
  constructor() {
    this.state = STATE_TITLE;
    this.particles = new ParticleSystem();
    this.highScore = 0;
    this.reset();
  }

  reset() {
    this.distance = 0;
    this.score = 0;
    this.cornCollected = 0;
    this.lives = 3;
    this.speed = 380; // px/s
    this.invulnerableTimer = 0;
    this.shieldTimer = 0;

    // Turkey Player
    this.turkey = {
      x: 380,
      y: GROUND_Y - 70,
      width: 70,
      height: 70,
      vy: 0,
      isGrounded: true,
      isSliding: false,
      wingAngle: 0,
      legPhase: 0
    };

    // Chasing Farmer
    this.farmer = {
      x: 80, // initial distance behind turkey
      targetDist: 300,
      y: GROUND_Y - 110,
      width: 75,
      height: 110,
      legPhase: 0,
      anger: 0
    };

    // Obstacles and Collectibles
    this.obstacles = [];
    this.collectibles = [];
    this.nextSpawnDist = 400;

    // Background stars / leaves
    this.leaves = [];
    for (let i = 0; i < 35; i++) {
      this.leaves.push({
        x: Math.random() * WIDTH,
        y: Math.random() * (GROUND_Y - 40),
        vx: -(Math.random() * 2 + 1),
        vy: Math.random() * 1.2 + 0.3,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.05,
        color: ['#ea580c', '#eab308', '#c2410c', '#b91c1c'][Math.floor(Math.random() * 4)],
        size: Math.random() * 8 + 6
      });
    }
  }

  spawnEntities() {
    const types = ['knife', 'oven', 'pitchfork', 'hay'];
    const chosenType = types[Math.floor(Math.random() * types.length)];
    const spawnX = WIDTH + 80;

    if (chosenType === 'knife') {
      // Spinning knife either low (jump over) or high (slide under)
      const isHigh = Math.random() > 0.5;
      this.obstacles.push({
        type: 'knife',
        x: spawnX,
        y: isHigh ? GROUND_Y - 110 : GROUND_Y - 50,
        width: 60,
        height: 25,
        rot: 0,
        isHigh
      });
    } else if (chosenType === 'oven') {
      this.obstacles.push({
        type: 'oven',
        x: spawnX,
        y: GROUND_Y - 80,
        width: 75,
        height: 80,
        heatPhase: 0
      });
    } else if (chosenType === 'pitchfork') {
      this.obstacles.push({
        type: 'pitchfork',
        x: spawnX,
        y: GROUND_Y - 75,
        width: 35,
        height: 75
      });
    } else {
      this.obstacles.push({
        type: 'hay',
        x: spawnX,
        y: GROUND_Y - 60,
        width: 70,
        height: 60
      });
    }

    // Spawn corn / berries above or after obstacles
    const itemCount = Math.floor(Math.random() * 3) + 2;
    const isBerry = Math.random() < 0.2;
    for (let i = 0; i < itemCount; i++) {
      this.collectibles.push({
        type: isBerry && i === 0 ? 'berry' : 'corn',
        x: spawnX + 100 + i * 55,
        y: GROUND_Y - 90 - (Math.random() * 80),
        width: 28,
        height: 28,
        bobPhase: Math.random() * Math.PI * 2
      });
    }
  }

  jump() {
    if (this.turkey.isGrounded) {
      this.turkey.vy = -750;
      this.turkey.isGrounded = false;
      this.particles.emit(this.turkey.x + 30, GROUND_Y - 5, '#cbd5e1', 6, 2);
      audio.playJump();
    } else if (this.turkey.vy > -100 && this.turkey.y < GROUND_Y - 100) {
      // Glide boost
      this.turkey.vy = -380;
      audio.playGobble();
      this.particles.emit(this.turkey.x + 10, this.turkey.y + 40, '#f97316', 5, 2);
    }
  }

  slide(down) {
    this.turkey.isSliding = down;
  }

  update(dt) {
    this.particles.update();

    // Floating leaves
    for (const leaf of this.leaves) {
      leaf.x += leaf.vx;
      leaf.y += leaf.vy;
      leaf.rot += leaf.rotSpeed;
      if (leaf.x < -20) leaf.x = WIDTH + 20;
      if (leaf.y > GROUND_Y) leaf.y = 50;
    }

    if (this.state !== STATE_PLAYING) return;

    // Advance distance and score
    this.distance += (this.speed * dt) * 0.1;
    this.score += Math.floor(this.speed * dt * 0.2);
    this.speed = Math.min(680, 380 + this.distance * 0.15);

    if (this.invulnerableTimer > 0) this.invulnerableTimer -= dt;
    if (this.shieldTimer > 0) this.shieldTimer -= dt;

    // Turkey physics
    this.turkey.vy += 1850 * dt; // gravity
    this.turkey.y += this.turkey.vy * dt;
    if (this.turkey.y >= GROUND_Y - 70) {
      this.turkey.y = GROUND_Y - 70;
      this.turkey.vy = 0;
      this.turkey.isGrounded = true;
    }
    this.turkey.legPhase += dt * (this.speed * 0.035);
    this.turkey.wingAngle = this.turkey.isGrounded ? 0 : Math.sin(Date.now() * 0.02) * 0.4;

    // Farmer dynamics
    const gap = this.turkey.x - this.farmer.x;
    if (gap > 420) {
      this.farmer.x += (this.speed * 1.1) * dt;
    } else if (gap < 200) {
      this.farmer.x += (this.speed * 0.85) * dt;
    } else {
      this.farmer.x += this.speed * dt;
    }
    this.farmer.legPhase += dt * (this.speed * 0.03);

    // Spawning
    this.nextSpawnDist -= this.speed * dt;
    if (this.nextSpawnDist <= 0) {
      this.spawnEntities();
      this.nextSpawnDist = Math.random() * 250 + 350;
    }

    // Update Obstacles
    const turkeyBox = {
      x: this.turkey.x + 10,
      y: this.turkey.isSliding ? this.turkey.y + 35 : this.turkey.y + 5,
      w: this.turkey.width - 20,
      h: this.turkey.isSliding ? 35 : this.turkey.height - 10
    };

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.x -= this.speed * dt;
      if (obs.type === 'knife') obs.rot += dt * 8;

      // Collision check
      const obsBox = { x: obs.x, y: obs.y, w: obs.width, h: obs.height };
      if (this.checkCollision(turkeyBox, obsBox)) {
        if (this.invulnerableTimer <= 0 && this.shieldTimer <= 0) {
          this.lives -= 1;
          this.invulnerableTimer = 1.2;
          this.farmer.x += 120; // Farmer leaps closer!
          audio.playHit();
          this.particles.emit(this.turkey.x + 35, this.turkey.y + 35, '#ef4444', 16, 5);

          if (this.lives <= 0 || this.farmer.x >= this.turkey.x - 20) {
            this.state = STATE_GAMEOVER;
            this.highScore = Math.max(this.highScore, this.score);
            audio.playHit();
          }
        }
      }

      if (obs.x < -100) this.obstacles.splice(i, 1);
    }

    // Update Collectibles
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      col.x -= this.speed * dt;
      col.bobPhase += dt * 5;

      const colBox = { x: col.x, y: col.y + Math.sin(col.bobPhase) * 6, w: col.width, h: col.height };
      if (this.checkCollision(turkeyBox, colBox)) {
        if (col.type === 'corn') {
          this.score += 100;
          this.cornCollected++;
          this.farmer.x -= 30; // Farmer pushed back
          audio.playCollect();
          this.particles.emit(col.x + 14, col.y + 14, '#fbbf24', 10, 3);
        } else if (col.type === 'berry') {
          this.score += 250;
          this.shieldTimer = 5.0; // 5s cranberry shield
          audio.playCollect();
          this.particles.emit(col.x + 14, col.y + 14, '#c084fc', 16, 4);
        }
        this.collectibles.splice(i, 1);
      } else if (col.x < -50) {
        this.collectibles.splice(i, 1);
      }
    }

    // Victory check (Escaped past 2,500m into the sanctuary woods)
    if (this.distance >= 2500) {
      this.state = STATE_VICTORY;
      this.highScore = Math.max(this.highScore, this.score);
    }
  }

  checkCollision(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  draw(ctx) {
    // 1. Sky & Sun
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    skyGrad.addColorStop(0, '#0f172a');
    skyGrad.addColorStop(0.35, '#431407');
    skyGrad.addColorStop(0.7, '#9a3412');
    skyGrad.addColorStop(1, '#ea580c');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, WIDTH, GROUND_Y);

    // Harvest Moon / Setting Sun
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(980, 200, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(254, 240, 138, 0.15)';
    ctx.beginPath();
    ctx.arc(980, 200, 100, 0, Math.PI * 2);
    ctx.fill();

    // 2. Distant Autumn Hills & Silhouettes
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y - 140);
    ctx.bezierCurveTo(300, GROUND_Y - 220, 600, GROUND_Y - 120, 900, GROUND_Y - 190);
    ctx.bezierCurveTo(1100, GROUND_Y - 230, 1200, GROUND_Y - 160, WIDTH, GROUND_Y - 180);
    ctx.lineTo(WIDTH, GROUND_Y);
    ctx.lineTo(0, GROUND_Y);
    ctx.fill();

    // Red Barn & Windmill in background
    const barnX = 720 - ((this.distance * 8) % 1800);
    if (barnX > -200 && barnX < WIDTH + 200) {
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(barnX, GROUND_Y - 140, 120, 80);
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.moveTo(barnX - 10, GROUND_Y - 140);
      ctx.lineTo(barnX + 60, GROUND_Y - 190);
      ctx.lineTo(barnX + 130, GROUND_Y - 140);
      ctx.fill();
      // Silo
      ctx.fillStyle = '#64748b';
      ctx.fillRect(barnX + 130, GROUND_Y - 170, 36, 110);
      ctx.beginPath();
      ctx.arc(barnX + 148, GROUND_Y - 170, 18, Math.PI, 0);
      ctx.fill();
    }

    // Midground Autumn Trees
    ctx.fillStyle = '#78350f';
    const treeOffset = (this.distance * 24) % 360;
    for (let tx = -treeOffset; tx < WIDTH + 100; tx += 360) {
      ctx.fillRect(tx + 40, GROUND_Y - 110, 18, 110);
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.arc(tx + 49, GROUND_Y - 130, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(tx + 25, GROUND_Y - 120, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78350f';
    }

    // 3. Ground & Farm Path
    const groundGrad = ctx.createLinearGradient(0, GROUND_Y, 0, HEIGHT);
    groundGrad.addColorStop(0, '#713f12');
    groundGrad.addColorStop(0.15, '#451a03');
    groundGrad.addColorStop(1, '#1c0a00');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);

    // Ground details & grass line
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(0, GROUND_Y - 4, WIDTH, 6);

    // Fence Posts
    const fenceOffset = (this.distance * 38) % 180;
    for (let fx = -fenceOffset; fx < WIDTH + 60; fx += 180) {
      ctx.fillStyle = '#a16207';
      ctx.fillRect(fx, GROUND_Y - 35, 12, 35);
      ctx.fillRect(fx - 40, GROUND_Y - 28, 180, 5);
      ctx.fillRect(fx - 40, GROUND_Y - 14, 180, 5);
    }

    // Draw Leaves
    for (const leaf of this.leaves) {
      ctx.save();
      ctx.translate(leaf.x, leaf.y);
      ctx.rotate(leaf.rot);
      ctx.fillStyle = leaf.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, leaf.size, leaf.size * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Draw Collectibles
    for (const col of this.collectibles) {
      const bobY = col.y + Math.sin(col.bobPhase) * 6;
      if (col.type === 'corn') {
        // Golden Corn cob
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.roundRect(col.x, bobY, 24, 28, 10);
        ctx.fill();
        // Green husk
        ctx.fillStyle = '#65a30d';
        ctx.beginPath();
        ctx.moveTo(col.x + 2, bobY + 28);
        ctx.lineTo(col.x - 6, bobY + 12);
        ctx.lineTo(col.x + 8, bobY + 22);
        ctx.fill();
        // Corn kernels glow
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(col.x + 6, bobY + 6, 4, 16);
        ctx.fillRect(col.x + 14, bobY + 6, 4, 16);
      } else {
        // Cranberry Jar (Invulnerability)
        ctx.fillStyle = '#a855f7';
        ctx.beginPath();
        ctx.roundRect(col.x, bobY, 26, 28, 6);
        ctx.fill();
        ctx.fillStyle = '#fae8ff';
        ctx.fillRect(col.x + 4, bobY + 4, 18, 6);
        // Star symbol
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText('★', col.x + 8, bobY + 22);
      }
    }

    // 5. Draw Obstacles
    for (const obs of this.obstacles) {
      if (obs.type === 'knife') {
        ctx.save();
        ctx.translate(obs.x + obs.width / 2, obs.y + obs.height / 2);
        ctx.rotate(obs.rot);
        // Shiny Blade
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(-obs.width / 2, -obs.height / 2);
        ctx.lineTo(obs.width / 2, 0);
        ctx.lineTo(-obs.width / 2, obs.height / 2);
        ctx.closePath();
        ctx.fill();
        // Wooden Handle
        ctx.fillStyle = '#92400e';
        ctx.fillRect(-obs.width / 2 - 16, -6, 16, 12);
        ctx.restore();
      } else if (obs.type === 'oven') {
        // Brick Roasting Oven
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.roundRect(obs.x, obs.y, obs.width, obs.height, 8);
        ctx.fill();
        // Fiery Oven Door Opening
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(obs.x + obs.width / 2, obs.y + obs.height * 0.55, 24, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(obs.x + obs.width / 2, obs.y + obs.height * 0.55, 14, Math.PI, 0);
        ctx.fill();
        // Chimney with smoke
        ctx.fillStyle = '#451a03';
        ctx.fillRect(obs.x + 12, obs.y - 18, 16, 18);
        ctx.fillStyle = 'rgba(203, 213, 225, 0.4)';
        ctx.beginPath();
        ctx.arc(obs.x + 20, obs.y - 28, 10, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.type === 'pitchfork') {
        ctx.fillStyle = '#713f12';
        ctx.fillRect(obs.x + 14, obs.y + 20, 8, obs.height - 20);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(obs.x, obs.y + 15, 36, 6);
        ctx.fillRect(obs.x + 2, obs.y, 4, 20);
        ctx.fillRect(obs.x + 16, obs.y, 4, 20);
        ctx.fillRect(obs.x + 30, obs.y, 4, 20);
      } else if (obs.type === 'hay') {
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.ellipse(obs.x + obs.width / 2, obs.y + obs.height / 2, obs.width / 2, obs.height / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    // 6. Draw Farmer (Chasing behind)
    this.drawFarmer(ctx);

    // 7. Draw Turkey (Barnaby)
    this.drawTurkey(ctx);

    // Draw Particles
    this.particles.draw(ctx);

    // 8. Draw HUD
    this.drawHUD(ctx);

    // 9. Overlay Screens
    if (this.state === STATE_TITLE) {
      this.drawTitleScreen(ctx);
    } else if (this.state === STATE_GAMEOVER) {
      this.drawGameOverScreen(ctx);
    } else if (this.state === STATE_VICTORY) {
      this.drawVictoryScreen(ctx);
    }
  }

  drawFarmer(ctx) {
    const f = this.farmer;
    ctx.save();
    ctx.translate(f.x, f.y);

    // Chef body & apron
    ctx.fillStyle = '#f8fafc'; // White chef coat
    ctx.beginPath();
    ctx.roundRect(15, 35, 45, 55, 6);
    ctx.fill();

    // Red neckerchief
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(25, 35);
    ctx.lineTo(40, 50);
    ctx.lineTo(55, 35);
    ctx.fill();

    // Angry Face
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(38, 22, 18, 0, Math.PI * 2);
    ctx.fill();
    // Bushy mustache
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(38, 26, 10, 0, Math.PI);
    ctx.fill();
    // Angry eyes
    ctx.fillStyle = '#000';
    ctx.fillRect(34, 16, 4, 4);
    ctx.fillRect(44, 16, 4, 4);

    // Chef Hat (Toque)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(24, -2, 28, 12);
    ctx.beginPath();
    ctx.arc(38, -12, 20, 0, Math.PI * 2);
    ctx.fill();

    // Cleaver in hand
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(60, 20, 24, 16);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(52, 24, 10, 8);

    // Running legs
    const legSwing = Math.sin(f.legPhase) * 16;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(22, 88, 12, 22 + legSwing);
    ctx.fillRect(42, 88, 12, 22 - legSwing);

    ctx.restore();
  }

  drawTurkey(ctx) {
    const t = this.turkey;
    ctx.save();
    ctx.translate(t.x, t.y);

    if (this.invulnerableTimer > 0 && Math.floor(Date.now() / 80) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    // Shield glow
    if (this.shieldTimer > 0) {
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 4;
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 15;
      ctx.beginPath();
      ctx.arc(35, 35, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    if (t.isSliding) {
      // Sliding duck pose
      ctx.fillStyle = '#854d0e';
      ctx.beginPath();
      ctx.ellipse(35, 45, 36, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      // Head
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(65, 42, 12, 0, Math.PI * 2);
      ctx.fill();
      // Beak
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(76, 38);
      ctx.lineTo(88, 44);
      ctx.lineTo(76, 48);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Fan Tail Feathers
    const tailColors = ['#78350f', '#b45309', '#dc2626', '#d97706'];
    for (let i = 0; i < 7; i++) {
      const angle = -Math.PI * 0.75 + (i * Math.PI) / 6;
      ctx.save();
      ctx.translate(15, 35);
      ctx.rotate(angle);
      ctx.fillStyle = tailColors[i % tailColors.length];
      ctx.beginPath();
      ctx.ellipse(0, -32, 8, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Plump Body
    ctx.fillStyle = '#713f12';
    ctx.beginPath();
    ctx.ellipse(32, 38, 26, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wing
    ctx.save();
    ctx.translate(28, 36);
    ctx.rotate(t.wingAngle);
    ctx.fillStyle = '#854d0e';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 12, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Blue Neck
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.ellipse(48, 22, 8, 16, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.beginPath();
    ctx.arc(54, 12, 12, 0, Math.PI * 2);
    ctx.fill();

    // Eye
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(57, 10, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(58, 10, 2, 0, Math.PI * 2);
    ctx.fill();

    // Golden Beak
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(64, 10);
    ctx.lineTo(76, 14);
    ctx.lineTo(64, 18);
    ctx.closePath();
    ctx.fill();

    // Red Wattle (snood)
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(60, 14);
    ctx.bezierCurveTo(68, 22, 60, 32, 54, 28);
    ctx.fill();

    // Running Legs
    const legOffset = Math.sin(t.legPhase) * 14;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(24, 58, 4, 14 + legOffset);
    ctx.fillRect(38, 58, 4, 14 - legOffset);
    // Feet
    ctx.fillRect(20, 70 + legOffset, 12, 3);
    ctx.fillRect(34, 70 - legOffset, 12, 3);

    ctx.restore();
  }

  drawHUD(ctx) {
    // Top HUD Bar Container
    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.beginPath();
    ctx.roundRect(20, 16, WIDTH - 40, 56, 12);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Distance & Score
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px -apple-system, sans-serif';
    ctx.fillText(`Distance: ${Math.floor(this.distance)} m`, 44, 50);

    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`★ Score: ${this.score.toLocaleString()}`, 260, 50);

    ctx.fillStyle = '#f97316';
    ctx.fillText(`🌽 Corn: ${this.cornCollected}`, 480, 50);

    // Center Tension Meter (Proximity of Farmer)
    const gap = Math.max(0, Math.min(450, this.turkey.x - this.farmer.x));
    const danger = 1 - gap / 450;
    ctx.fillStyle = '#64748b';
    ctx.font = '12px sans-serif';
    ctx.fillText('FARMER DANGER', 710, 34);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(710, 40, 180, 14);
    ctx.fillStyle = danger > 0.65 ? '#ef4444' : danger > 0.35 ? '#f59e0b' : '#22c55e';
    ctx.fillRect(710, 40, 180 * danger, 14);

    // Lives (Hearts)
    ctx.font = '24px sans-serif';
    let hearts = '';
    for (let i = 0; i < 3; i++) {
      hearts += i < this.lives ? '❤️ ' : '🖤 ';
    }
    ctx.fillText(hearts, 960, 52);

    // Goal Indicator
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Goal: 2,500m Sanctuary`, 1100, 50);
  }

  drawTitleScreen(ctx) {
    ctx.fillStyle = 'rgba(11, 15, 25, 0.85)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.textAlign = 'center';

    // Badge
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 120, 140, 240, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('THANKSGIVING RUNNER 2026', WIDTH / 2, 160);

    // Title
    ctx.fillStyle = '#fef08a';
    ctx.font = '800 58px sans-serif';
    ctx.shadowColor = '#ea580c';
    ctx.shadowBlur = 24;
    ctx.fillText('THE GREAT TURKEY ESCAPE', WIDTH / 2, 240);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#f1f5f9';
    ctx.font = '20px sans-serif';
    ctx.fillText('The farmer is chasing you for Thanksgiving dinner! Run to the forest sanctuary!', WIDTH / 2, 290);

    // Controls Panel
    ctx.fillStyle = 'rgba(30, 41, 59, 0.8)';
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 280, 330, 560, 170, 12);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('HOW TO PLAY', WIDTH / 2, 365);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '15px sans-serif';
    ctx.fillText('• [SPACE] / [UP] or Click: Jump over ovens & pitchforks', WIDTH / 2, 400);
    ctx.fillText('• Tap Jump in Mid-Air: Glide & flap wings for extra distance', WIDTH / 2, 430);
    ctx.fillText('• [DOWN] or [S]: Slide under spinning flying knives', WIDTH / 2, 460);
    ctx.fillText('• Collect Golden Corn & Cranberry Jam for speed and shields!', WIDTH / 2, 490);

    // CTA
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 180, 540, 360, 60, 30);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('CLICK / [SPACE] TO START', WIDTH / 2, 578);

    ctx.textAlign = 'left';
  }

  drawGameOverScreen(ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.textAlign = 'center';

    ctx.fillStyle = '#ef4444';
    ctx.font = '800 56px sans-serif';
    ctx.fillText('CAUGHT FOR DINNER!', WIDTH / 2, 220);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px sans-serif';
    ctx.fillText(`The farmer caught you at ${Math.floor(this.distance)} meters!`, WIDTH / 2, 275);

    // Stats card
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 220, 315, 440, 180, 12);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`Final Score: ${this.score.toLocaleString()} pts`, WIDTH / 2, 365);
    ctx.fillText(`Corn Harvested: ${this.cornCollected}`, WIDTH / 2, 410);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`High Score: ${this.highScore.toLocaleString()} pts`, WIDTH / 2, 455);

    // Restart button
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 170, 530, 340, 56, 28);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('TRY AGAIN [SPACE]', WIDTH / 2, 566);

    ctx.textAlign = 'left';
  }

  drawVictoryScreen(ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.textAlign = 'center';

    ctx.fillStyle = '#22c55e';
    ctx.font = '800 60px sans-serif';
    ctx.fillText('FREEDOM REACHED! 🦃', WIDTH / 2, 220);

    ctx.fillStyle = '#fef08a';
    ctx.font = '24px sans-serif';
    ctx.fillText('You escaped the dinner table and reached the Wild Turkey Sanctuary!', WIDTH / 2, 275);

    // Stats card
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 220, 315, 440, 180, 12);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`Winning Score: ${this.score.toLocaleString()} pts`, WIDTH / 2, 365);
    ctx.fillText(`Corn Collected: ${this.cornCollected}`, WIDTH / 2, 410);
    ctx.fillStyle = '#22c55e';
    ctx.fillText(`Total Run: ${Math.floor(this.distance)} meters`, WIDTH / 2, 455);

    // Restart button
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 170, 530, 340, 56, 28);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('PLAY AGAIN [SPACE]', WIDTH / 2, 566);

    ctx.textAlign = 'left';
  }
}

const game = new Game();

// Input Listeners
window.addEventListener('keydown', (e) => {
  audio.init();
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    if (game.state === STATE_TITLE || game.state === STATE_GAMEOVER || game.state === STATE_VICTORY) {
      game.reset();
      game.state = STATE_PLAYING;
    } else if (game.state === STATE_PLAYING) {
      game.jump();
    }
  } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    e.preventDefault();
    if (game.state === STATE_PLAYING) game.slide(true);
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    if (game.state === STATE_PLAYING) game.slide(false);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  audio.init();
  if (game.state === STATE_TITLE || game.state === STATE_GAMEOVER || game.state === STATE_VICTORY) {
    game.reset();
    game.state = STATE_PLAYING;
  } else if (game.state === STATE_PLAYING) {
    game.jump();
  }
});

// Shot staging for headless captures
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

if (shot) {
  window.__shotReady = false;
  if (shot === 'start') {
    game.state = STATE_TITLE;
    game.draw(ctx);
    window.__shotReady = true;
  } else if (shot === 'play') {
    game.reset();
    game.state = STATE_PLAYING;
    // Step forward 20 seconds of gameplay
    for (let i = 0; i < 20 * 60; i++) {
      // Simulate intelligent jumps
      const nearObs = game.obstacles.find(o => o.x > game.turkey.x && o.x < game.turkey.x + 160);
      if (nearObs && nearObs.type !== 'knife' && game.turkey.isGrounded) {
        game.jump();
      }
      game.update(1 / 60);
    }
    game.draw(ctx);
    window.__shotReady = true;
  } else if (shot === 'end') {
    game.reset();
    game.state = STATE_GAMEOVER;
    game.distance = 1840;
    game.score = 7950;
    game.cornCollected = 42;
    game.highScore = 9400;
    game.draw(ctx);
    window.__shotReady = true;
  }
} else {
  // Real Game Loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    game.update(dt);
    game.draw(ctx);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
