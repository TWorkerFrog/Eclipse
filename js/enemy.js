class Enemy {
  constructor(x, y, config) {
    this.type = config.type;
    this.positionX = x;
    this.positionY = y;
    this.velocityX = 0;
    this.velocityY = 0;
    this.acceleration = config.acceleration;
    this.maxSpeed = config.maxSpeed;
    this.collisionRadiusPixels = config.radius;
    this.hp = config.hp;
    this.maxHp = config.hp;
    this.contactDamage = config.contactDamage;
    this.contactCooldownSeconds = 0;
    this.contactDamageCooldownSeconds = config.contactDamageCooldownSeconds ?? 1;
    this.shardCount = config.shardCount;
    this.shapeSides = config.shapeSides; // фигура врага

    this.introSeconds = 2.5; // Время на появление
    this.preferredDistance = config.preferredDistance ?? 0; // расстояние от игрока

    this.attackCooldownSeconds = config.attackCooldownSeconds ?? 0; // пауза между атаками
    this.timeUntilShotSeconds = config.firstShotDelaySeconds ?? 0; // таймер до следующей атаки
    this.bulletSpeed = config.bulletSpeed ?? 0;
    this.damage = config.damage ?? 0; 

    // Характеристики для танка
    this.areaCastSeconds = config.areaCastSeconds ?? 0; // Длительность предупреждения о выстреле
    this.areaRadiusPixels = config.areaRadiusPixels ?? 0;
    this.areaCastStarted = false; // Фиксация места выстрела
    this.strikeFlashSeconds = 0;
    this.strikeFlashDurationSeconds = 0.3; // Время вспышки после выстрела
    this.areaTargetX = 0;
    this.areaTargetY = 0;
    this.areaAngleOffsetRadians = Math.random() * Math.PI * 2; // Разброс поиска свободной метки

    this.angleRadians = 0;
    this.strafeDirection = Math.random() < 0.5 ? 1 : -1; // Направление уклонения
    this.strafeTimerSeconds = 1 + Math.random();
    this.hitFlashSeconds = 0; // Подстветка, сигнализирующая о попадании

    // Зигзаг камикадзе: чередование уклона влево/вправо от курса
    this.zigzagPhaseSeconds = 0;
    this.zigzagDirection = Math.random() < 0.5 ? 1 : -1;
    // Атака камикадзе: approach - зигзаг на подходе, commit - прямой рывок
    this.kamiState = 'approach';
    this.commitDistancePixels = config.commitDistancePixels ?? 200;
    this.kamiCommitDirectionRadians = 0;
    this.kamiCommitSeconds = 0;

    // Отброс: не ограничен maxSpeed и живёт по своему таймеру
    this.knockbackVelocityX = 0;
    this.knockbackVelocityY = 0;
    this.knockbackRemainingSeconds = 0;
  }

  // Время на спавн, чтобы не наносился урон
  get isSpawning() {
    return this.introSeconds > 0;
  }

  // Наносит урон врагу
  takeDamage(amount) {
    this.hp -= amount;
    this.hitFlashSeconds = 0.08;
    music.playSfx('hit');
    return this.hp <= 0;
  }

  // Откид при таране
  pushFrom(originX, originY, distancePixels, seconds) {
    const angleRadians = Math.atan2(
      this.positionY - originY,
      this.positionX - originX,
    );
    const speed = distancePixels / seconds;
    this.knockbackVelocityX = Math.cos(angleRadians) * speed;
    this.knockbackVelocityY = Math.sin(angleRadians) * speed;
    this.knockbackRemainingSeconds = seconds;
  }

  // Обновление одного врага за кадр
  update(elapsedSeconds, ship, enemyBullets, playerBullets, enemies) {
    this.introSeconds = Math.max(0, this.introSeconds - elapsedSeconds);
    this.hitFlashSeconds = Math.max(0, this.hitFlashSeconds - elapsedSeconds);
    this.contactCooldownSeconds = Math.max(
      0,
      this.contactCooldownSeconds - elapsedSeconds,
    );
    this.angleRadians = Math.atan2(
      ship.positionY - this.positionY,
      ship.positionX - this.positionX,
    );

    if (this.isSpawning) return;

    this.updateMovement(elapsedSeconds, ship, playerBullets);

    if (this.type === 'basic') {
      this.updateShooting(elapsedSeconds, enemyBullets);
    } else if (this.type === 'tank') {
      this.updateAreaAttack(elapsedSeconds, ship, enemies);
    }
  }

  // Движение врага
  updateMovement(elapsedSeconds, ship, playerBullets) {
    const dx = ship.positionX - this.positionX;
    const dy = ship.positionY - this.positionY;
    const distance = Math.hypot(dx, dy) || 1;

    let desiredDirectionX;
    let desiredDirectionY;

    // Атака камикадзе в два состояния. approach: зигзаг на подходе,
    // чем ближе цель, тем сильнее прицеливается. commit: сблизился -
    // фиксирует направление и бьёт прямым рывком наперёд, как торпеда.
    // Рывок прямой и короткий: его можно дэшнуть, но стоять нельзя
    let lunge = 1;
    if (this.type === 'kamikaze') {
      if (this.kamiState === 'commit') {
        lunge = 1.4;
        this.kamiCommitSeconds -= elapsedSeconds;
        desiredDirectionX = Math.cos(this.kamiCommitDirectionRadians);
        desiredDirectionY = Math.sin(this.kamiCommitDirectionRadians);
        if (this.kamiCommitSeconds <= 0) {
          this.kamiState = 'approach';
          this.zigzagPhaseSeconds = 0;
          this.zigzagDirection *= -1;
        }
      } else if (distance < this.commitDistancePixels) {
        this.kamiState = 'commit';
        lunge = 1.4;
        // Целится с опережением: в точку, куда корабль придёт,
        // пока камикадзе летит - иначе рывок всегда бил в прошлое место
        const commitSpeed = this.maxSpeed * lunge;
        const timeToReach = distance / commitSpeed;
        // Длительность рывка покрывает всю дистанцию коммита:
        // фиксированные 0.5 с не хватало с дальнего порога
        this.kamiCommitSeconds = Math.max(0.5, timeToReach * 1.15);
        const leadX = ship.positionX + ship.velocityX * timeToReach * 0.8;
        const leadY = ship.positionY + ship.velocityY * timeToReach * 0.8;
        this.kamiCommitDirectionRadians = Math.atan2(leadY - this.positionY, leadX - this.positionX);
        desiredDirectionX = Math.cos(this.kamiCommitDirectionRadians);
        desiredDirectionY = Math.sin(this.kamiCommitDirectionRadians);
        // Мгновенный разворот скорости в направление рывка: зигзаг оставлял
        // скорость под углом, и рывок улетал по касательной мимо цели
        const speedNow = Math.hypot(this.velocityX, this.velocityY) || this.maxSpeed;
        this.velocityX = Math.cos(this.kamiCommitDirectionRadians) * speedNow;
        this.velocityY = Math.sin(this.kamiCommitDirectionRadians) * speedNow;
      } else {
        // Зигзаг на подходе: пилит влево-вправо от курса,
        // чем ближе цель, тем сильнее прицеливается
        this.zigzagPhaseSeconds -= elapsedSeconds;
        if (this.zigzagPhaseSeconds <= 0) {
          this.zigzagPhaseSeconds = 0.35 + Math.random() * 0.3;
          this.zigzagDirection *= -1;
        }
        const weaveAmount = 0.7 * Math.min(1, distance / 220);
        const weaveAngle = Math.atan2(dy, dx) + this.zigzagDirection * weaveAmount;
        desiredDirectionX = Math.cos(weaveAngle);
        desiredDirectionY = Math.sin(weaveAngle);
        if (distance < 220) lunge = 1.15;

        // Уворот от пуль игрока: боком от траектории ближайшей угрозы
        let dodgeX = 0;
        let dodgeY = 0;
        for (const bullet of playerBullets) {
          const rx = this.positionX - bullet.positionX;
          const ry = this.positionY - bullet.positionY;
          const threatDistance = Math.hypot(rx, ry);
          if (threatDistance > 200 || threatDistance < 1) continue;
          const bulletSpeed = Math.hypot(bullet.velocityX, bullet.velocityY);
          if (bulletSpeed < 1) continue;
          const bulletDirX = bullet.velocityX / bulletSpeed;
          const bulletDirY = bullet.velocityY / bulletSpeed;
          // Пуля летит в другую сторону - не угроза
          if (bulletDirX * (rx / threatDistance)
            + bulletDirY * (ry / threatDistance) < 0.5) continue;
          // Сторона, с которой пройдёт пуля: уклон прочь от её линии
          const cross = bulletDirX * ry - bulletDirY * rx;
          const perpX = cross > 0 ? -bulletDirY : bulletDirY;
          const perpY = cross > 0 ? bulletDirX : -bulletDirX;
          const strength = 0.9 * (1 - threatDistance / 200);
          dodgeX += perpX * strength;
          dodgeY += perpY * strength;
        }
        const dodgeLength = Math.hypot(dodgeX, dodgeY);
        if (dodgeLength > 0) {
          desiredDirectionX = desiredDirectionX * 0.6
            + (dodgeX / dodgeLength) * 0.8;
          desiredDirectionY = desiredDirectionY * 0.6
            + (dodgeY / dodgeLength) * 0.8;
          const desiredLength = Math.hypot(desiredDirectionX, desiredDirectionY) || 1;
          desiredDirectionX /= desiredLength;
          desiredDirectionY /= desiredLength;
        }
      }
    } else {
      const radialFactor = Math.max(
        -1,
        Math.min(1, (distance - this.preferredDistance) / this.preferredDistance),
      );
      const strafeX = -dy / distance * this.strafeDirection;
      const strafeY = dx / distance * this.strafeDirection;

      this.strafeTimerSeconds -= elapsedSeconds;
      if (this.strafeTimerSeconds <= 0) {
        this.strafeTimerSeconds = 1.5 + Math.random() * 1.5;
        this.strafeDirection *= -1;
      }

      desiredDirectionX = dx / distance * radialFactor + strafeX * 0.6;
      desiredDirectionY = dy / distance * radialFactor + strafeY * 0.6;
      const desiredLength = Math.hypot(desiredDirectionX, desiredDirectionY) || 1;
      desiredDirectionX /= desiredLength;
      desiredDirectionY /= desiredLength;
    }

    this.velocityX += desiredDirectionX * this.acceleration * lunge * elapsedSeconds;
    this.velocityY += desiredDirectionY * this.acceleration * lunge * elapsedSeconds;

    const speed = Math.hypot(this.velocityX, this.velocityY);
    const speedLimit = this.maxSpeed * lunge;
    if (speed > speedLimit) {
      this.velocityX = this.velocityX / speed * speedLimit;
      this.velocityY = this.velocityY / speed * speedLimit;
    }

    this.positionX += this.velocityX * elapsedSeconds;
    this.positionY += this.velocityY * elapsedSeconds;

    if (this.knockbackRemainingSeconds > 0) {
      this.knockbackRemainingSeconds = Math.max(
        0,
        this.knockbackRemainingSeconds - elapsedSeconds,
      );
      this.positionX += this.knockbackVelocityX * elapsedSeconds;
      this.positionY += this.knockbackVelocityY * elapsedSeconds;
      if (this.knockbackRemainingSeconds <= 0) {
        this.knockbackVelocityX = 0;
        this.knockbackVelocityY = 0;
      }
    }

    this.positionX = Math.max(
      this.collisionRadiusPixels,
      Math.min(worldWidth - this.collisionRadiusPixels, this.positionX),
    );
    this.positionY = Math.max(
      this.collisionRadiusPixels,
      Math.min(worldHeight - this.collisionRadiusPixels, this.positionY),
    );
  }

  // Стрельба обычного врага
  updateShooting(elapsedSeconds, enemyBullets) {
    this.timeUntilShotSeconds -= elapsedSeconds;
    if (this.timeUntilShotSeconds > 0) return;

    this.timeUntilShotSeconds = this.attackCooldownSeconds
      * (0.85 + Math.random() * 0.3);

    enemyBullets.push(new EnemyBullet(
      this.positionX + Math.cos(this.angleRadians) * this.collisionRadiusPixels,
      this.positionY + Math.sin(this.angleRadians) * this.collisionRadiusPixels,
      this.angleRadians,
      { speed: this.bulletSpeed, damage: this.damage },
    ));
  }

  // Место удара: метки других танков занимают пространство. Круги могут
  // пересекаться, центры - нет: меньше свободных карманов для игрока
  pickAreaTarget(ship, enemies) {
    const minCenterDistance = this.areaRadiusPixels;
    const isOccupied = (x, y) => {
      for (const enemy of enemies) {
        if (enemy === this || enemy.type !== 'tank') continue;
        const labelPending = enemy.areaCastStarted || enemy.strikeFlashSeconds > 0;
        if (!labelPending) continue;
        const distance = Math.hypot(enemy.areaTargetX - x, enemy.areaTargetY - y);
        if (distance < minCenterDistance) return true;
      }
      return false;
    };

    // Позиция корабля свободна - бьём прямо в неё
    if (!isOccupied(ship.positionX, ship.positionY)) {
      return { x: ship.positionX, y: ship.positionY };
    }

    // Поиск свободной точки кольцами вокруг корабля
    for (let ring = 1; ring <= 3; ring += 1) {
      const ringRadius = this.areaRadiusPixels * ring;
      for (let step = 0; step < 12; step += 1) {
        const angle = this.areaAngleOffsetRadians + ring
          + (step / 12) * Math.PI * 2;
        const x = Math.max(
          this.collisionRadiusPixels,
          Math.min(worldWidth - this.collisionRadiusPixels,
            ship.positionX + Math.cos(angle) * ringRadius),
        );
        const y = Math.max(
          this.collisionRadiusPixels,
          Math.min(worldHeight - this.collisionRadiusPixels,
            ship.positionY + Math.sin(angle) * ringRadius),
        );
        if (isOccupied(x, y)) continue;
        return { x, y };
      }
    }

    // Все места заняты - бьём в корабль: перекрытие лучше бесконечного ожидания
    return { x: ship.positionX, y: ship.positionY };
  }

  updateAreaAttack(elapsedSeconds, ship, enemies) {
    if (this.strikeFlashSeconds > 0) {
      this.strikeFlashSeconds -= elapsedSeconds;
      return;
    }

    this.timeUntilShotSeconds -= elapsedSeconds;

    // Прокаст от танка
    if (this.timeUntilShotSeconds > 0 && this.timeUntilShotSeconds <= this.areaCastSeconds) {
      if (!this.areaCastStarted) {
        this.areaCastStarted = true;
        const target = this.pickAreaTarget(ship, enemies ?? []);
        this.areaTargetX = target.x;
        this.areaTargetY = target.y;
      }
    } else {
      this.areaCastStarted = false;
    }

    if (this.timeUntilShotSeconds > 0) {
      return;
    }


    this.timeUntilShotSeconds = this.attackCooldownSeconds + this.areaCastSeconds;
    this.strikeFlashSeconds = this.strikeFlashDurationSeconds;
    const distanceToShip = Math.hypot(
      ship.positionX - this.areaTargetX,
      ship.positionY - this.areaTargetY,
    );
    if (distanceToShip < this.areaRadiusPixels + ship.collisionRadiusPixels) {
      ship.takeDamage(this.damage);
    }
  }

  // Отрисовка корабля врага
  traceShape(ctx) {
    const radius = this.collisionRadiusPixels + 3;
    ctx.beginPath();
    for (let index = 0; index <= this.shapeSides; index += 1) {
      const angle = index / this.shapeSides * Math.PI * 2;
      const pointX = Math.cos(angle) * radius;
      const pointY = Math.sin(angle) * radius;
      if (index === 0) {
        ctx.moveTo(pointX, pointY);
      } else {
        ctx.lineTo(pointX, pointY);
      }
    }
    ctx.closePath();
  }

  draw(ctx) {
    if (this.type === 'tank') {
      if (this.timeUntilShotSeconds <= this.areaCastSeconds && this.timeUntilShotSeconds > 0) {
        this.drawTelegraph(ctx);
      } else if (this.strikeFlashSeconds > 0) {
        this.drawStrike(ctx);
      }
    }

    ctx.save();
    ctx.translate(this.positionX, this.positionY);
    ctx.rotate(this.angleRadians);
    // Спавн: белый приглушённый контур, в бою тело врага становится красным
    const bodyColor = this.isSpawning ? colors.foreground : colors.accent;
    ctx.shadowColor = bodyColor;
    ctx.shadowBlur = 8;

    // Фаза спавна
    if (this.isSpawning) {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = 2;
      this.traceShape(ctx);
      ctx.stroke();
    } else {
      ctx.fillStyle = this.hitFlashSeconds > 0
        ? colors.accent
        : colors.background;
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = 2;
      this.traceShape(ctx);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Прокаст
  drawTelegraph(ctx) {
    const progress = 1 - this.timeUntilShotSeconds / this.areaCastSeconds;

    ctx.save();
    ctx.translate(this.areaTargetX, this.areaTargetY);
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);

    ctx.globalAlpha = 0.2 + 0.4 * progress;
    ctx.beginPath();
    ctx.arc(0, 0, this.areaRadiusPixels, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha *= 0.4;
    ctx.fillStyle = colors.accent;
    ctx.fill();
    ctx.restore();
  }

  // Атака танка
  drawStrike(ctx) {
    const progress = Math.max(0, this.strikeFlashSeconds)
      / this.strikeFlashDurationSeconds;

    ctx.save();
    ctx.translate(this.areaTargetX, this.areaTargetY);
    ctx.shadowColor = colors.accent;
    ctx.shadowBlur = 20;

    ctx.globalAlpha = 0.5 * progress;
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.arc(0, 0, this.areaRadiusPixels, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = Math.min(1, 0.9 * progress);
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(
      0, 0,
      this.areaRadiusPixels * (1 + (1 - progress) * 0.3),
      0, Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  }
}
