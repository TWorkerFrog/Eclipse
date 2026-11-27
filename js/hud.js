class Hud {
  constructor() {
    this.element = document.getElementById('hud');
    this.hpFill = this.element.querySelector('.hp-fill');
    this.dashTrack = this.element.querySelector('.dash-bar-track');
    this.dashFills = [];
    this.specialSpires = this.element.querySelector('.special-spires');
    this.hpCurrent = this.element.querySelector('.hp-current');
    this.hpMax = this.element.querySelector('.hp-max');
    this.timeDisplay = this.element.querySelector('.hud-time');
    this.wave = this.element.querySelector('.hud-wave');
    this.specialFills = [];
  }

  clamp(value) {
    return Math.max(0, Math.min(1, value));
  }

  setVisible(visible) {
    this.element.classList.toggle('hidden', !visible);
  }

  createSpecialSpires(count) {
    this.specialSpires.replaceChildren();
    this.specialFills = [];

    for (let index = 0; index < count; index += 1) {
      const track = document.createElement('div');
      const fill = document.createElement('div');

      track.className = 'hud-track special-track';
      fill.className = 'hud-fill special-fill';
      track.append(fill);
      this.specialSpires.append(track);
      this.specialFills.push(fill);
    }
  }

  // Один сегмент полосы дэша на заряд: полоса делится на равные части
  createDashFills(count) {
    this.dashTrack.replaceChildren();
    this.dashFills = [];

    for (let index = 0; index < count; index += 1) {
      const fill = document.createElement('div');
      fill.className = 'hud-fill dash-bar-fill';
      this.dashTrack.append(fill);
      this.dashFills.push(fill);
    }
  }

  draw(ship, game) {
    this.setVisible(true);

    if (this.specialFills.length !== ship.totalMaxCharge) {
      this.createSpecialSpires(ship.totalMaxCharge);
    }
    if (this.dashFills.length !== ship.dash.maxCharges) {
      this.createDashFills(ship.dash.maxCharges);
    }

    const hp = this.clamp(ship.hp / ship.totalMaxHp);
    this.hpFill.style.clipPath = `inset(0 ${(1 - hp) * 100}% 0 0)`;

    // Полоса дэша: свой сегмент на каждый заряд с визуальным падингом между ними.
    // Заряженные сегменты полные, следующий заряжающийся заполняется по ходу перезарядки.
    const dashMaxCharges = ship.dash.maxCharges;
    const trackWidth = this.dashTrack.clientWidth || 195;
    const padding = 4;
    const totalPadding = padding * Math.max(0, dashMaxCharges - 1);
    const segmentWidth = (trackWidth - totalPadding) / dashMaxCharges;

    this.dashFills.forEach((fill, index) => {
      let level = 0;
      if (index < ship.dash.charges) {
        level = 1;
      } else if (index === ship.dash.charges
        && ship.dash.rechargeSeconds > 0) {
        level = this.clamp(1 - ship.dash.rechargeSeconds / ship.totalDashCooldown);
      }
      const left = index * (segmentWidth + padding);
      fill.style.position = 'absolute';
      fill.style.left = `${left}px`;
      fill.style.width = `${segmentWidth}px`;
      fill.style.top = '0';
      fill.style.height = '100%';
      fill.style.clipPath = `inset(0 ${(1 - level) * 100}% 0 0)`;
    });

    this.timeDisplay.textContent = formatRunTime(game.elapsedRunSeconds);
    this.wave.textContent = `ВОЛНА ${game.waveManager.wave}`;

    // Каждый шип показывает свой уровень: при заряде 1.5 первый полон, второй наполовину
    this.specialFills.forEach((fill, index) => {
      const level = this.clamp(ship.charge - index);
      fill.style.clipPath = `inset(${(1 - level) * 100}% 0 0 0)`;
    });

    this.hpCurrent.textContent = Math.ceil(ship.hp);
    this.hpMax.textContent = `/ ${ship.totalMaxHp}`;
  }

  hide() {
    this.setVisible(false);
  }
}
