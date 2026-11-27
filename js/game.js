const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const states = { Menu: 0, Play: 1, Paused: 2, GameOver: 3, Victory: 4, Selection: 5 };

let worldWidth = 0;
let worldHeight = 0;
let stars = [];

function makeStars() {
  stars = Array.from({ length: Math.round(worldWidth * worldHeight / 8000) }, () => ({
    x: Math.random() * worldWidth,
    y: Math.random() * worldHeight,
    radius: 0.6 + Math.random() * 1.8,
    phase: Math.random() * Math.PI * 2,
    brightness: 0.5 + Math.random() * 0.5,
  }));
}

function resize() {
  const pixelRatio = window.devicePixelRatio || 1;
  worldWidth = window.innerWidth;
  worldHeight = window.innerHeight;
  canvas.width = Math.round(worldWidth * pixelRatio);
  canvas.height = Math.round(worldHeight * pixelRatio);
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  makeStars();
}

function gameColor(name) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

const assets = {
  ship: new Image(),
  bullet: new Image(),
  bigBullet: new Image(),
};

assets.ship.src = 'assets/textures/projectiles/Ship.svg';
assets.bullet.src = 'assets/textures/projectiles/Bullet.svg';
assets.bigBullet.src = 'assets/textures/projectiles/BigBullet.svg';

const colors = {
  background: gameColor('--bg'),
  foreground: gameColor('--fg'),
  muted: gameColor('--muted'),
  accent: gameColor('--accent'),
  accentBright: gameColor('--accent-bright'),
};

// Камера: сдвиг мира за кораблём и наклон во время дэша
const cameraTuning = {
  followFactor: 0.08, 
  followLerp: 8, 
  tiltRadians: 0.03,
  tiltLerp: 6,
};

// Края экрана: подсветка у границы и красная рамка при низком HP
const screenEdgeTuning = {
  glowRangePixels: 60, 
  damageBorderPixels: 90, 
  lowHpThreshold: 0.5, 
};

window.addEventListener('resize', resize);

// Проверка колизии предметов
function circlesOverlap(a, b) {
  const dx = b.positionX - a.positionX;
  const dy = b.positionY - a.positionY;
  return Math.hypot(dx, dy) < a.collisionRadiusPixels + b.collisionRadiusPixels;
}

function withAlpha(hexColor, alpha) {
  const value = parseInt(hexColor.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function formatRunTime(seconds) {
  const total = Math.floor(Math.max(0, seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// Основной класс игры. Содержит состояние, все массивы объектов (пули, враги, осколки)
class Game {
  constructor() {
    this.state = states.Menu;
    this.animationTimeSeconds = 0;
    this.cameraOffsetX = 0;
    this.cameraOffsetY = 0;
    this.cameraTilt = 0;
    this.waveManager = new WaveManager();
    this.hud = new Hud();
    this.upgrades = new UpgradeSystem(this);
    this.acquiredUpgrades = new Set();
    this.lastUpgradeWave = 0;
    this.effects = []; // Визуальные эффекты, например взрыв Бабаха
    this.playerBullets = [];
    this.enemyBullets = [];
    this.enemies = [];
    this.shards = [];
    this.reset();
  }

  reset() {
    this.ship = new Ship(worldWidth / 2, worldHeight / 2);
    this.elapsedRunSeconds = 0;
    this.playerBullets = [];
    this.enemyBullets = [];
    this.enemies = [];
    this.shards = [];
    this.cameraOffsetX = 0;
    this.cameraOffsetY = 0;
    this.cameraTilt = 0;
    this.acquiredUpgrades.clear();
    this.lastUpgradeWave = 0;
    this.upgrades.reset();
    this.effects = [];
    this.waveManager.startRun();
  }

  startRun() {
    hideAllScreens();
    this.state = states.Play;
    this.reset();
    music.startGame();
  }

  toMenu() {
    this.state = states.Menu;
    this.reset();
    hideAllScreens();
    menuEl.classList.remove('hidden');
    this.hud.hide();
    music.startMenu();
  }

  pause() {
    this.state = states.Paused;
    pauseDimmer.classList.remove('hidden');
    pauseEl.classList.remove('hidden');
  }

  resume() {
    this.state = states.Play;
    pauseDimmer.classList.add('hidden');
    pauseEl.classList.add('hidden');
    settingsEl.classList.add('hidden');
  }

  endRun(victory) {
    this.state = victory ? states.Victory : states.GameOver;
    this.hud.hide();
    pauseDimmer.classList.remove('hidden');
    const time = formatRunTime(this.elapsedRunSeconds);

    if (victory) {
      document.getElementById('victory-time').textContent = time;
      victoryEl.classList.remove('hidden');
    } else {
      document.getElementById('defeat-time').textContent = time;
      gameoverEl.classList.remove('hidden');
    }
  }

  // КАДР ИГРЫ
  // Главный кадр игры. Вызывается каждый тик (~60 раз в секунду).
  update(elapsedSeconds) {
    this.animationTimeSeconds += elapsedSeconds;

    if (this.state === states.Menu) {
      return;
    }

    if (this.state === states.Paused) {
      if (input.pausePressed) this.resume();
      return;
    }

    if (this.state !== states.Play) {
      return;
    }

    this.elapsedRunSeconds += elapsedSeconds;

    if (input.pausePressed) {
      this.pause();
      return;
    }

    this.ship.update(
      elapsedSeconds,
      input,
      this.playerBullets,
      this.cameraOffsetX,
      this.cameraOffsetY,
      this.cameraTilt,
    );
    this.spawnWaveEnemies(elapsedSeconds);
    this.updateEntities(elapsedSeconds);
    this.handleCollisions();
    this.updateCamera(elapsedSeconds);

    if (this.ship.hp <= 0) {
      this.endRun(false);
      return;
    }

    // Волна зачищена: убрать летящие пули и показать выбор улучшений.
    if (this.waveManager.waveCleared
      && this.lastUpgradeWave !== this.waveManager.wave) {
      this.lastUpgradeWave = this.waveManager.wave;
      this.enemyBullets = [];
      this.playerBullets = [];
      this.ship.heal(this.ship.totalWaveHealAmount); // отхилл между волнами
      if (this.upgrades.showChoices(this.waveManager.wave)) return;
    }

    if (this.waveManager.isRunComplete()) {
      this.endRun(true);
      return;
    }
  }

  // СПАВН ВРАГОВ
  // Спавн врагов текущей волны: менеджер возвращает пачку типов за кадр,
  spawnWaveEnemies(elapsedSeconds) {
    const enemyTypes = this.waveManager.update(elapsedSeconds, this.enemies);
    for (const enemyType of enemyTypes) {
      this.enemies.push(this.createEdgeEnemy(enemyType));
    }
  }

  // Создаёт нового врага на случайном краю арены (сверху, снизу, слева или справа).
  createEdgeEnemy(type) {
    const margin = 100;
    const side = Math.floor(Math.random() * 4);
    let x;
    let y;

    if (side === 0) {
      x = margin + Math.random() * (worldWidth - margin * 2);
      y = margin;
    } else if (side === 1) {
      x = worldWidth - margin;
      y = margin + Math.random() * (worldHeight - margin * 2);
    } else if (side === 2) {
      x = margin + Math.random() * (worldWidth - margin * 2);
      y = worldHeight - margin;
    } else {
      x = margin;
      y = margin + Math.random() * (worldHeight - margin * 2);
    }

    return new Enemy(x, y, enemyConfigs[type]);
  }

  // Движение и жизнь всех объектов на сцене: пули игрока, пули врагов, враги, осколки.
  updateEntities(elapsedSeconds) {
    this.playerBullets = this.playerBullets.filter((bullet) => {
      const alive = bullet.update(elapsedSeconds);
      const died = !alive;
      // Бабах: особая пуля взрывается в конце полёта
      if (this.ship.upgrades.boom && bullet.type === 'special' && died) {
        this.explodeBullet(bullet);
      }
      return alive;
    });
    this.enemyBullets = this.enemyBullets.filter(
      (bullet) => bullet.update(elapsedSeconds),
    );

    for (const enemy of this.enemies) {
      enemy.update(elapsedSeconds, this.ship, this.enemyBullets, this.playerBullets, this.enemies);
    }

    this.shards = this.shards.filter((shard) => {
      const result = shard.update(elapsedSeconds, this.ship);
      if (result === 'collected') {
        this.ship.addCharge(shard.chargeValue);
        // Лечебные осколки: заряд начисляется как раньше, плюс лечение
        if (this.ship.upgrades.healing_shards) {
          this.ship.heal(this.ship.healingShardsHealAmount);
        }
        return false;
      }
      return result;
    });

    this.effects = this.effects.filter((effect) => {
      effect.remainingSeconds -= elapsedSeconds;
      return effect.remainingSeconds > 0;
    });
  }

  // СТОЛКНОВЕНИЯ
  // Столкновения: пули игрока, пули врагов, контакт корабля с врагами
  handleCollisions() {
    this.playerBulletDamage();
    this.enemyBulletDamage();
    this.contactDamage();
    this.removeDeadEnemies();
  }

  // Пули игрока
  playerBulletDamage() {
    for (const bullet of this.playerBullets) {
      if (bullet.type === 'regular') {
        this.regularBulletDamage(bullet);
      } else {
        this.specialBulletDamage(bullet);
      }
    }

    this.playerBullets = this.playerBullets.filter(
      (bullet) => bullet.lifetimeSeconds > 0,
    );
  }

  // Проверка на спавн врага и столкновения с пулей
  canBulletHit(bullet, enemy) {
    if (enemy.isSpawning || bullet.hitEnemies.has(enemy)) return false;
    return circlesOverlap(bullet, enemy);
  }

  // Обычная пуля
  regularBulletDamage(bullet) {
    for (const enemy of this.enemies) {
      if (!this.canBulletHit(bullet, enemy)) continue;

      bullet.hitEnemies.add(enemy);
      this.damageEnemy(enemy, bullet.damage);

      // Рикошет есть и у пули остались отскоки 
      if (this.ship.upgrades.ricochet && bullet.bouncesRemaining > 0) {
        this.ricochetBullet(bullet);
        return;
      }

      // Пуля гаснет и больше никого не задевает
      bullet.lifetimeSeconds = 0;
      return;
    }
  }

  // Особая пуля
  specialBulletDamage(bullet) {
    for (const enemy of this.enemies) {
      if (!this.canBulletHit(bullet, enemy)) continue;

      bullet.hitEnemies.add(enemy);
      // Бабах: вместо прямого урона взрыв по площади
      if (this.ship.upgrades.boom) {
        this.explodeBullet(bullet);
        continue;
      }
      const killed = this.damageEnemy(enemy, bullet.damage);
      // Падальщик: лечение за убийство особым выстрелом
      if (killed && this.ship.upgrades.scavenger) {
        this.ship.heal(this.ship.scavengerHealAmount);
      }
    }

    // Особая пуля гасит вражеские пули, которые встречает на пути
    this.enemyBullets = this.enemyBullets.filter(
      (enemyBullet) => !circlesOverlap(bullet, enemyBullet),
    );
  }

  // Пули врагов по кораблю
  enemyBulletDamage() {
    for (const enemyBullet of this.enemyBullets) {
      if (!circlesOverlap(enemyBullet, this.ship)) continue;
      // Пуля гаснет о корабль в любом случае
      enemyBullet.lifetimeSeconds = 0;
      // Во время дэша takeDamage вернёт false, и урон не пройдёт
      this.ship.takeDamage(enemyBullet.damage);
      break;
    }

    this.enemyBullets = this.enemyBullets.filter(
      (bullet) => bullet.lifetimeSeconds > 0,
    );
  }

  // Контактный урон
  contactDamage() {
    for (const enemy of this.enemies) {
      if (enemy.isSpawning || enemy.hp <= 0) continue;
      if (!circlesOverlap(enemy, this.ship)) continue;

      // В дэше враг получает таран, без дэша — сам бьёт корабль
      if (this.ship.isDashing()) {
        this.dashDamage(enemy);
      } else {
        this.enemyContactDamage(enemy);
      }
    }
  }

  // Обычный контакт: враг бьёт корабль, у каждого врага свой кулдаун
  enemyContactDamage(enemy) {
    if (enemy.contactCooldownSeconds > 0) return;

    // Враг наносит не больше своего текущего HP
    const dealtDamage = Math.min(enemy.contactDamage, enemy.hp);
    // Урон прошёл — запускаем кулдаун врага и бьём его в ответ
    if (this.ship.takeDamage(dealtDamage)) {
      enemy.contactCooldownSeconds = enemy.contactDamageCooldownSeconds;
      this.damageEnemy(enemy, dealtDamage);
    }
  }

  // Дэш: урона по игроку нет. Таран добавляет урон врагу
  dashDamage(enemy) {
    const ship = this.ship;
    // Таран есть — бьём врага
    if (ship.upgrades.ram) {
      // Второй раз за рывок этого врага не бьём
      if (ship.dash.hitEnemies.has(enemy)) return;

      ship.dash.hitEnemies.add(enemy);
      this.damageEnemy(enemy, ship.ramDamage);
      enemy.pushFrom(
        ship.positionX,
        ship.positionY,
        ship.ramKnockbackPixels,
        ship.ramKnockbackSeconds,
      );
    }
  }

  // Убирает врагов с нулевым HP после всех столкновений
  removeDeadEnemies() {
    this.enemies = this.enemies.filter((enemy) => enemy.hp > 0);
  }

  // УРОН И ОРУЖИЕ
  // Рикошет: разворачивает пулю в ближайшего врага в радиусе
  ricochetBullet(bullet) {
    let target = null;
    let targetDistance = this.ship.ricochetRangePixels;
    for (const enemy of this.enemies) {
      if (enemy.isSpawning || bullet.hitEnemies.has(enemy)) continue;
      const distance = Math.hypot(
        enemy.positionX - bullet.positionX,
        enemy.positionY - bullet.positionY,
      );
      if (distance < targetDistance) {
        target = enemy;
        targetDistance = distance;
      }
    }

    bullet.bouncesRemaining -= 1;
    const angleRadians = target
      ? Math.atan2(
        target.positionY - bullet.positionY,
        target.positionX - bullet.positionX,
      )
      : Math.random() * Math.PI * 2;
    bullet.velocityX = Math.cos(angleRadians) * this.ship.totalRegularSpeed;
    bullet.velocityY = Math.sin(angleRadians) * this.ship.totalRegularSpeed;
    // Отскок даёт пуле полное время жизни, чтобы она долетела до цели
    bullet.lifetimeSeconds = this.ship.totalRegularLifetimeSeconds;
  }

  // Бабах: взрыв особой пули в конце полёта
  explodeBullet(bullet) {
    const radius = this.ship.boomRadiusPixels;

    for (const enemy of this.enemies) {
      if (enemy.isSpawning) continue;

      const distance = Math.hypot(
        enemy.positionX - bullet.positionX,
        enemy.positionY - bullet.positionY,
      );
      const inRadius = distance < radius + enemy.collisionRadiusPixels;
      // Враг в радиусе взрыва — получает урон
      if (inRadius) {
        const killed = this.damageEnemy(enemy, this.ship.boomDamage);
        // Падальщик: лечение за убийство особым выстрелом
        if (killed && this.ship.upgrades.scavenger) {
          this.ship.heal(this.ship.scavengerHealAmount);
        }
      }
    }
    this.removeDeadEnemies();

    const effectSeconds = this.ship.boomEffectSeconds;
    this.effects.push({
      x: bullet.positionX,
      y: bullet.positionY,
      radiusPixels: radius,
      durationSeconds: effectSeconds,
      remainingSeconds: effectSeconds,
    });
  }


  // Наносит урон врагу. Возвращает true, если враг убит
  damageEnemy(enemy, damage) {
    const killed = enemy.takeDamage(damage);
    if (killed) {
      this.waveManager.registerKill();
      music.playSfx('explosionLow');
      const ship = this.ship;
      const scatterPixels = shardBase.scatterPixels;
      for (let index = 0; index < enemy.shardCount; index += 1) {
        this.shards.push(new Shard(
          enemy.positionX + (Math.random() - 0.5) * scatterPixels,
          enemy.positionY + (Math.random() - 0.5) * scatterPixels,
          {
            lifetimeSeconds: ship.totalShardLifetimeSeconds,
            chargeValue: ship.totalShardChargeValue,
            attractionRadiusPixels: ship.totalShardAttractionRadiusPixels,
          },
        ));
      }
    }
    return killed;
  }

  // КАМЕРА
  // Плавное следование камеры за кораблем игрока и наклон во время дэша.
  updateCamera(elapsedSeconds) {
    const targetCameraX = (this.ship.positionX - worldWidth / 2) * cameraTuning.followFactor;
    const targetCameraY = (this.ship.positionY - worldHeight / 2) * cameraTuning.followFactor;
    this.cameraOffsetX += (targetCameraX - this.cameraOffsetX)
      * cameraTuning.followLerp * elapsedSeconds;
    this.cameraOffsetY += (targetCameraY - this.cameraOffsetY)
      * cameraTuning.followLerp * elapsedSeconds;

    const targetTilt = this.ship.isDashing()
      ? Math.sin(this.ship.dash.directionRadians) * cameraTuning.tiltRadians
      : 0;
    this.cameraTilt += (targetTilt - this.cameraTilt) * cameraTuning.tiltLerp * elapsedSeconds;
  }

  // ОТРИСОВКА
  // Отрисовка всего кадра: звёзды, враги, пули, осколки, корабль и HUD.
  draw() {
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, worldWidth, worldHeight);

    ctx.save();
    // Наклон камеры при дэше: поворот вокруг центра экрана
    ctx.translate(worldWidth / 2, worldHeight / 2);
    ctx.rotate(this.cameraTilt);
    ctx.translate(
      -worldWidth / 2 - this.cameraOffsetX,
      -worldHeight / 2 - this.cameraOffsetY,
    );

    const isPaused = this.state === states.Paused;
    const starOpacity = isPaused ? 0.4 : 1;
    const twinkleSpeed = isPaused ? 0.5 : 2;

    ctx.fillStyle = colors.muted;
    for (const star of stars) {
      ctx.globalAlpha = starOpacity * star.brightness * (
        0.35 + 0.65 * Math.sin(this.animationTimeSeconds * twinkleSpeed + star.phase)
      );
      ctx.fillRect(star.x, star.y, star.radius, star.radius);
    }
    ctx.globalAlpha = 1;

    if (this.state === states.Menu) {
      const spotlightX = input.mouse.x + this.cameraOffsetX;
      const spotlightY = input.mouse.y + this.cameraOffsetY;
      const gradient = ctx.createRadialGradient(
        spotlightX, spotlightY, 0,
        spotlightX, spotlightY, 260
      );
      gradient.addColorStop(0, colors.foreground);
      gradient.addColorStop(0.35, colors.foreground);
      gradient.addColorStop(1, 'transparent');
      ctx.fillStyle = gradient;
      ctx.globalAlpha = 0.08;
      ctx.fillRect(spotlightX - 260, spotlightY - 260, 520, 520);
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    }

    for (const shard of this.shards) {
      shard.draw(ctx);
    }

    for (const enemy of this.enemies) {
      enemy.draw(ctx);
    }

    // Затухающее кольцо взрыва Бабаха
    for (const effect of this.effects) {
      const progress = effect.remainingSeconds / effect.durationSeconds;
      ctx.globalAlpha = progress;
      ctx.strokeStyle = colors.foreground;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(
        effect.x,
        effect.y,
        effect.radiusPixels * (1.4 - progress * 0.4),
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const bullet of this.enemyBullets) {
      bullet.draw(ctx);
    }

    for (const bullet of this.playerBullets) {
      bullet.draw(ctx);
    }

    this.ship.draw(ctx);

    ctx.restore();

    // Подсветка краёв арены: корабль рядом с границей - край вспыхивает белым
    const edgeRange = screenEdgeTuning.glowRangePixels;
    const ship = this.ship;
    const nearLeft = 1 - Math.min(1, (ship.positionX - ship.collisionRadiusPixels) / edgeRange);
    const nearRight = 1 - Math.min(1, (worldWidth - ship.collisionRadiusPixels - ship.positionX) / edgeRange);
    const nearTop = 1 - Math.min(1, (ship.positionY - ship.collisionRadiusPixels) / edgeRange);
    const nearBottom = 1 - Math.min(1, (worldHeight - ship.collisionRadiusPixels - ship.positionY) / edgeRange);
    const drawEdgeGlow = (alpha, args, rect) => {
      if (alpha <= 0) return;
      const gradient = ctx.createLinearGradient(...args);
      gradient.addColorStop(0, withAlpha(colors.foreground, alpha * 0.5));
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(...rect);
    };
    drawEdgeGlow(nearLeft, [0, 0, edgeRange, 0], [0, 0, edgeRange, worldHeight]);
    drawEdgeGlow(nearRight, [worldWidth, 0, worldWidth - edgeRange, 0], [worldWidth - edgeRange, 0, edgeRange, worldHeight]);
    drawEdgeGlow(nearTop, [0, 0, 0, edgeRange], [0, 0, worldWidth, edgeRange]);
    drawEdgeGlow(nearBottom, [0, worldHeight, 0, worldHeight - edgeRange], [0, worldHeight - edgeRange, worldWidth, edgeRange]);

    // Низкий HP: красный свет по краям экрана вместо залива
    const hpFraction = this.ship.hp / this.ship.totalMaxHp;
    if (hpFraction < screenEdgeTuning.lowHpThreshold) {
      // Насколько HP ушло от порога к нулю
      const hpDeficit = (screenEdgeTuning.lowHpThreshold - hpFraction)
        / screenEdgeTuning.lowHpThreshold;
      const pulse = 0.75 + 0.25 * Math.sin(this.animationTimeSeconds * 5); // Пульс
      const alpha = 0.7 * (0.35 + 0.65 * hpDeficit) * pulse; // Чем меньше хп, тем ярче красный
      const borderDepth = screenEdgeTuning.damageBorderPixels; // Толщина рамки у каждой стороны экрана
      // Залив rect градиентом: от старта args с яркостью edgeAlpha к концу args в прозрачность
      const drawDamageEdge = (edgeAlpha, args, rect) => {
        if (edgeAlpha <= 0) return;
        const gradient = ctx.createLinearGradient(...args);
        gradient.addColorStop(0, withAlpha(colors.accent, edgeAlpha));
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(...rect);
      };
      drawDamageEdge(alpha, [0, 0, borderDepth, 0], [0, 0, borderDepth, worldHeight]);
      drawDamageEdge(alpha, [worldWidth, 0, worldWidth - borderDepth, 0], [worldWidth - borderDepth, 0, borderDepth, worldHeight]);
      drawDamageEdge(alpha, [0, 0, 0, borderDepth], [0, 0, worldWidth, borderDepth]);
      drawDamageEdge(alpha, [0, worldHeight, 0, worldHeight - borderDepth], [0, worldHeight - borderDepth, worldWidth, borderDepth]);
    }

    if (this.state === states.Play || this.state === states.Paused) {
      this.hud.draw(this.ship, this);
    }
  }
}

const menuEl = document.getElementById('menu');
const settingsEl = document.getElementById('settings');
const pauseEl = document.getElementById('pause');
const pauseDimmer = document.getElementById('pause-dimmer');
const victoryEl = document.getElementById('victory');
const gameoverEl = document.getElementById('gameover');
const upgradeScreenEl = document.getElementById('upgrade-screen');
const instructionsEl = document.getElementById('instructions');

function hideAllScreens() {
  for (const element of [
    menuEl, settingsEl, pauseEl, victoryEl, gameoverEl, upgradeScreenEl,
    instructionsEl,
  ]) {
    element.classList.add('hidden');
  }
  pauseDimmer.classList.add('hidden');
}

document.getElementById('btn-play').onclick = () => game.startRun();
document.getElementById('btn-again').onclick = () => game.startRun();
document.getElementById('btn-restart').onclick = () => game.startRun();
document.getElementById('btn-victory-menu').onclick = () => game.toMenu();
document.getElementById('btn-gameover-menu').onclick = () => game.toMenu();

document.getElementById('btn-settings').onclick = () => {
  menuEl.classList.add('hidden');
  settingsEl.classList.remove('hidden');
};

document.getElementById('btn-instructions').onclick = () => {
  settingsEl.classList.add('hidden');
  instructionsEl.classList.remove('hidden');
};

document.getElementById('btn-instructions-back').onclick = () => {
  instructionsEl.classList.add('hidden');
  settingsEl.classList.remove('hidden');
};

document.getElementById('btn-back').onclick = () => {
  settingsEl.classList.add('hidden');

  if (game.state === states.Paused) {
    pauseEl.classList.remove('hidden');
    return;
  }

  menuEl.classList.remove('hidden');
};

document.getElementById('btn-exit').onclick = () => window.close();
document.getElementById('btn-resume').onclick = () => game.resume();

document.getElementById('btn-pause-settings').onclick = () => {
  pauseEl.classList.add('hidden');
  settingsEl.classList.remove('hidden');
};

document.getElementById('btn-pause-menu').onclick = () => game.toMenu();

// Автоплей запрещён до первого жеста: музыка меню стартует при первом
// нажатии мыши или клавише, а не только по клику
const startMenuMusicOnce = () => {
  if (game.state === states.Menu && music.menu.paused) music.startMenu();
};
document.addEventListener('pointerdown', startMenuMusicOnce);
document.addEventListener('keydown', startMenuMusicOnce);

music.bindButtons(document.querySelectorAll('button'));

resize();
const game = new Game();
let lastFrameTimeMilliseconds = performance.now();

// Главный игровой цикл (requestAnimationFrame). Считает время между кадрами.
function loop(frameTimeMilliseconds) {
  const elapsedSeconds = Math.min(
    (frameTimeMilliseconds - lastFrameTimeMilliseconds) / 1000,
    0.05,
  );
  lastFrameTimeMilliseconds = frameTimeMilliseconds;

  game.update(elapsedSeconds);
  game.draw();

  input.shootPressed = false;
  input.specialPressed = false;
  input.pausePressed = false;
  input.dashPressed = false;

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);