class Ship {
  constructor(startX, startY) {
    this.positionX = startX;
    this.positionY = startY;
    this.velocityX = 0;
    this.velocityY = 0;
    this.collisionRadiusPixels = 9;
    this.angleToMouseRadians = 0;

    this.baseMaxHp = 100;
    this.hp = this.baseMaxHp;

    // Лечение между волнами: база и итог забега
    this.waveHealAmount = 10;

    this.accelerationPixelsPerSecondSquared = 900;
    this.dragPerSecond = 3;

    // Доля скорости, сохраняемая при отскоке от границы арены
    this.wallBounceFactor = 0.5;

    this.fireCooldownSeconds = 0.2;
    this.timeUntilNextShotSeconds = 0;

    this.charge = 0;
    this.baseMaxCharge = 2; // Два заряда особого выстрела базово

    // Дэш: рывок с фиксированной скоростью и неуязвимостью на его время
    this.dash = {
      speed: 1100,
      duration: 0.2, // сколько длится рывок
      cooldown: 2, // перезарядка одного заряда
      exitSpeedFactor: 0.3, // доля скорости, остающаяся после выхода из рывка
      secondsLeft: 0, // сколько осталось от текущего рывка
      rechargeSeconds: 0, // таймер перезарядки
      charges: 1, // доступные заряды
      maxCharges: 1, // максимум зарядов
      directionRadians: 0, // направление рывка
      hitEnemies: new Set(),
    };
   
    // Итоговые значения (начинаются с базы и потом применяются в текущем забеге)
    this.totalMaxHp = this.baseMaxHp;
    this.totalMaxCharge = this.baseMaxCharge;

    this.totalAccelerationPixelsPerSecondSquared = this.accelerationPixelsPerSecondSquared;
    this.totalFireCooldownSeconds = this.fireCooldownSeconds;
    this.totalWaveHealAmount = this.waveHealAmount;

    this.totalRegularDamage = bulletBase.regular.damage;
    this.totalRegularSpeed = bulletBase.regular.speed;
    this.totalRegularLifetimeSeconds = bulletBase.regular.lifetimeSeconds;
    this.totalSpecialDamage = bulletBase.special.damage;
    this.totalSpecialSpeed = bulletBase.special.speed;
    this.totalSpecialLifetime = bulletBase.special.lifetimeSeconds;
    this.totalShardLifetimeSeconds = shardBase.lifetimeSeconds;
    this.totalShardChargeValue = shardBase.chargeValue;
    this.totalShardAttractionRadiusPixels = shardBase.attractionRadiusPixels;

    this.totalDashSpeed = this.dash.speed;
    this.totalDashDuration = this.dash.duration;
    this.totalDashCooldown = this.dash.cooldown;

    // Флаги и числа уникальных улучшений
    this.upgrades = {};
    this.ricochetBounces = 0;
    this.ricochetRangePixels = 0; // дальность поиска цели
    this.scavengerHealAmount = 0;
    this.boomDamage = 0;
    this.boomRadiusPixels = 0;
    this.boomEffectSeconds = 0; // сколько живёт кольцо взрыва
    this.ramDamage = 0;
    this.ramKnockbackPixels = 0; // на сколько пикселей таран отбрасывает врага
    this.ramKnockbackSeconds = 0; // сколько длится отброс
    this.healingShardsHealAmount = 0;

    

  }

  // Добавление заряда
  addCharge(amount) {
    this.charge = Math.min(this.totalMaxCharge, this.charge + amount);
  }

  // Нанесение урона
  takeDamage(amount) {
    if (this.isDashing()) return false;
    this.hp = Math.max(0, this.hp - amount);
    return true;
  }

  // Лечение с потолком максимума
  heal(amount) {
    this.hp = Math.min(this.totalMaxHp, this.hp + amount);
  }

  // Идёт ли сейчас рывок: движение дэшем и неуязвимость к урону
  isDashing() {
    return this.dash.secondsLeft > 0;
  }

  // Обновление состояния корабля
  update(
    elapsedSeconds,
    input,
    bullets,
    cameraOffsetX = 0,
    cameraOffsetY = 0,
    cameraTilt = 0,
  ) {
    this.updateAim(input, cameraOffsetX, cameraOffsetY, cameraTilt);
    this.updateDash(elapsedSeconds, input);

    if (this.isDashing()) {
      this.moveByDash(elapsedSeconds);
    } else {
      this.moveByInput(elapsedSeconds, input);
    }

    this.keepInsideArena();
    this.updateShooting(elapsedSeconds, input, bullets);
  }

  // Прицел: мировые координаты мыши с поправкой на камеру, затем угол на неё
  updateAim(input, cameraOffsetX, cameraOffsetY, cameraTilt) {
    const screenOffsetX = input.mouse.x - worldWidth / 2;
    const screenOffsetY = input.mouse.y - worldHeight / 2;
    const inverseCos = Math.cos(-cameraTilt);
    const inverseSin = Math.sin(-cameraTilt);
    const worldMouseX = screenOffsetX * inverseCos - screenOffsetY * inverseSin
      + worldWidth / 2 + cameraOffsetX;
    const worldMouseY = screenOffsetX * inverseSin + screenOffsetY * inverseCos
      + worldHeight / 2 + cameraOffsetY;
    this.angleToMouseRadians = Math.atan2(
      worldMouseY - this.positionY,
      worldMouseX - this.positionX,
    );
  }

  // Рывок: позиция меняется напрямую, без инерции
  moveByDash(elapsedSeconds) {
    const dash = this.dash;
    this.positionX += Math.cos(dash.directionRadians)
      * this.totalDashSpeed * elapsedSeconds;
    this.positionY += Math.sin(dash.directionRadians)
      * this.totalDashSpeed * elapsedSeconds;

    // На выходе из рывка остаётся доля его скорости
    const exitSpeed = this.totalDashSpeed * dash.exitSpeedFactor;
    this.velocityX = Math.cos(dash.directionRadians) * exitSpeed;
    this.velocityY = Math.sin(dash.directionRadians) * exitSpeed;
  }

  // Обычное движение: ускорение по WASD и трение
  moveByInput(elapsedSeconds, input) {
    const direction = input.movementDirection();
    const length = Math.hypot(direction.x, direction.y);
    if (length > 0) {
      this.velocityX += direction.x / length
        * this.totalAccelerationPixelsPerSecondSquared * elapsedSeconds;
      this.velocityY += direction.y / length
        * this.totalAccelerationPixelsPerSecondSquared * elapsedSeconds;
    }

    // Трение
    const dragMultiplier = Math.exp(-this.dragPerSecond * elapsedSeconds);
    this.velocityX *= dragMultiplier;
    this.velocityY *= dragMultiplier;

    this.positionX += this.velocityX * elapsedSeconds;
    this.positionY += this.velocityY * elapsedSeconds;
  }

  // Глухие границы: упор в край с мягким отталкиванием назад
  keepInsideArena() {
    const minX = this.collisionRadiusPixels;
    const maxX = worldWidth - minX;
    const minY = this.collisionRadiusPixels;
    const maxY = worldHeight - minY;
    if (this.positionX <= minX && this.velocityX < 0) {
      this.velocityX = -this.velocityX * this.wallBounceFactor;
    } else if (this.positionX >= maxX && this.velocityX > 0) {
      this.velocityX = -this.velocityX * this.wallBounceFactor;
    }
    if (this.positionY <= minY && this.velocityY < 0) {
      this.velocityY = -this.velocityY * this.wallBounceFactor;
    } else if (this.positionY >= maxY && this.velocityY > 0) {
      this.velocityY = -this.velocityY * this.wallBounceFactor;
    }
    this.positionX = Math.max(minX, Math.min(maxX, this.positionX));
    this.positionY = Math.max(minY, Math.min(maxY, this.positionY));
  }

  // Таймеры дэша и запуск нового рывка
  updateDash(elapsedSeconds, input) {
    this.updateDashTimers(elapsedSeconds);
    this.startDash(input);
  }

  // Остаток текущего рывка и перезарядка зарядов
  updateDashTimers(elapsedSeconds) {
    const dash = this.dash;
    dash.secondsLeft = Math.max(0, dash.secondsLeft - elapsedSeconds);

    // Все заряды заряжены, значит выходим
    if (dash.charges >= dash.maxCharges) return;

    dash.rechargeSeconds = Math.max(0, dash.rechargeSeconds - elapsedSeconds);
    if (dash.rechargeSeconds > 0) return;
    dash.charges += 1;

    // Остались заряды, значит включаем следующий таймер
    if (dash.charges < dash.maxCharges) dash.rechargeSeconds = this.totalDashCooldown;
  }

  // Запуск рывка: заряд есть — стартуем
  startDash(input) {
    const dash = this.dash;
    if (input.dashPressed && dash.charges > 0) {
      dash.directionRadians = this.dashDirection(input);
      dash.charges -= 1;
      // Таймер перезарядки запускается, только если не тикает уже
      if (dash.rechargeSeconds <= 0) dash.rechargeSeconds = this.totalDashCooldown;
      dash.secondsLeft = this.totalDashDuration;
      // Каждый враг может получить таран один раз за рывок
      dash.hitEnemies.clear();
    }
  }

  // Направление рывка: вектор WASD, а если он нулевой к мыши
  dashDirection(input) {
    const direction = input.movementDirection();
    if (direction.x !== 0 || direction.y !== 0) {
      return Math.atan2(direction.y, direction.x);
    }
    return this.angleToMouseRadians;
  }

  // Обновление стрельбы
  updateShooting(elapsedSeconds, input, bullets) {
    this.timeUntilNextShotSeconds -= elapsedSeconds;

    if (input.shootHeld && this.timeUntilNextShotSeconds <= 0) {
      this.timeUntilNextShotSeconds = this.totalFireCooldownSeconds;
      const muzzleOffsetPixels = 14; // Дальность спавна снаряда перед кораблём
      bullets.push(new Bullet(
        this.positionX
          + Math.cos(this.angleToMouseRadians) * muzzleOffsetPixels,
        this.positionY
          + Math.sin(this.angleToMouseRadians) * muzzleOffsetPixels,
        this.angleToMouseRadians,
        { damage: this.totalRegularDamage,
          speed: this.totalRegularSpeed,
          lifetimeSeconds: this.totalRegularLifetimeSeconds,
          bouncesRemaining: this.ricochetBounces },
      ));
    }

    if (input.specialPressed && this.charge >= 1) {
      this.charge -= 1;
      bullets.push(new Bullet(
        this.positionX,
        this.positionY,
        this.angleToMouseRadians,
        {
          type: 'special',
          speed: this.totalSpecialSpeed,
          damage: this.totalSpecialDamage,
          lifetimeSeconds: this.totalSpecialLifetime,
        },
      ));
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.positionX, this.positionY);
    ctx.rotate(this.angleToMouseRadians);
    const specialReady = this.charge >= 1;
    const dashReady = this.dash.charges >= 1;
    const pulse = specialReady
      ? 3 + Math.sin(performance.now() / 160) * 3
      : 0;
    ctx.shadowColor = colors.foreground;
    ctx.shadowBlur = 6
      + (dashReady ? 2 : 0)
      + (this.charge / this.totalMaxCharge) * 5
      + pulse;

    if (assets.ship.complete && assets.ship.naturalWidth > 0) {
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(assets.ship, -11.5, -14, 23, 28);
    } else {
      ctx.fillStyle = colors.foreground;
      ctx.beginPath();
      ctx.moveTo(13, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
