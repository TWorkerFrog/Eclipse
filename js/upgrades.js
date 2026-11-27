
const effectOperations = {
  // Присваивает значение полностью (для уникальных улучшений)
  set(target, key, value) {
    target[key] = value;
  },
  add(target, key, value) {
    target[key] += value;
  },
  subtract(target, key, value) {
    target[key] -= value;
  },
  multiply(target, key, value) {
    target[key] *= value;
  },
  divide(target, key, value) {
    target[key] /= value;
  },
};


function applyEffect(ship, effect) {
  const steps = Array.isArray(effect) ? effect : [effect];
  for (const step of steps) {
    const path = step.field.split('.');
    const key = path.pop();
    let target = ship;
    for (const part of path) target = target[part];
    // Все операции работают от текущего значения без base
    effectOperations[step.operation](target, key, step.value);
  }
}

// Числа и тексты живут в upgradesConfig.js, здесь только общая фабрика
const upgradeDefinitions = upgradeBase.map((entry) => ({
  ...entry,
  apply(game) {
    applyEffect(game.ship, entry.effect);
  },
}));

// Шафл для карточек, чтобы выбирать карточки для игрока
function shuffleUpgrades(list) {
  const copy = list.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

const uniqueWaveNumbers = [3, 6, 9];

class UpgradeSystem {
  // Находит DOM экрана выбора и запоминает игру, чьим состоянием управляет
  constructor(game) {
    this.game = game;
    this.element = document.getElementById('upgrade-screen');
    this.cardsElement = this.element.querySelector('.upgrade-cards');
    this.lastOfferedIds = []; // Предложенные в прошлый раз: пропускают следующий выбор
  }

  // Показывает экран выбора после волны. 
  showChoices(waveNumber) {
    const choices = this.pickChoices(waveNumber);
    // false — выбора нет, игра идёт дальше
    if (choices.length === 0) return false;

    this.lastOfferedIds = choices.map((definition) => definition.id);
    this.renderChoices(choices);
    return true;
  }

  // Пул карточек для волны
  pickChoices(waveNumber) {
    const isUniqueWave = uniqueWaveNumbers.includes(waveNumber);
    // Проверка на последнюю волну
    if (waveNumber >= waveConfigs.length) return [];

    const choiceType = isUniqueWave ? 'unique' : 'common';
    const pool = upgradeDefinitions.filter((definition) => {
      // Чисто по типом отсеивание
      if (definition.type !== choiceType) return false;
      // Взятое не предлагать
      if (this.game.acquiredUpgrades.has(definition.id)) return false;
      // Проверку на наличие особого улучшения, чтобы не предлагать поддерживающие. requiresUnique - для поддерживающих
      if (definition.requiresUnique
        && !this.game.acquiredUpgrades.has(definition.requiresUnique)) {
        return false;
      }
      // Часть сильных улучшений открывается только на поздних волнах
      if (definition.minWave && waveNumber < definition.minWave) return false;
      return true;
    });
    // Невыбранные в прошлый раз карточки пропускают следующий выбор
    const freshPool = pool.filter(
      (definition) => !this.lastOfferedIds.includes(definition.id),
    );
    const sourcePool = freshPool.length >= 3 ? freshPool : pool;
    return shuffleUpgrades(sourcePool).slice(0, 3);
  }

  // Карточки на экран и переход в состояние выбора
  renderChoices(choices) {
    this.cardsElement.replaceChildren();
    for (const definition of choices) {
      this.cardsElement.append(this.createCard(definition));
    }
    this.element.classList.remove('hidden');
    // Затемнение фона, как на паузе
    pauseDimmer.classList.remove('hidden');
    this.game.hud.hide();
    this.game.state = states.Selection;
  }

  // Карточка-кнопка: уникальные визуально отличаются отдельным классом
  createCard(definition) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = definition.type === 'unique'
      ? 'upgrade-card upgrade-card-unique'
      : 'upgrade-card';

    const title = document.createElement('span');
    title.className = 'upgrade-title';
    title.textContent = definition.title;

    const description = document.createElement('span');
    description.className = 'upgrade-description';
    description.textContent = definition.description;

    card.append(title, description);
    card.onclick = () => this.choose(definition.id);
    return card;
  }

  // Применяет улучшение немедленно и возвращает игру в Play
  choose(id) {
    // Берём только то, что сейчас на экране
    if (!this.lastOfferedIds.includes(id)) return;
    const definition = upgradeDefinitions.find((item) => item.id === id);
    if (!definition) return;

    music.buttonSound('click');
    definition.apply(this.game);
    this.game.acquiredUpgrades.add(id);
    this.hide();
    this.game.state = states.Play;
  }

  // Скрыть экран: вызывается при выборе, рестарте и выходе в меню
  hide() {
    this.element.classList.add('hidden');
    pauseDimmer.classList.add('hidden');
    this.cardsElement.replaceChildren();
  }

  reset() {
    this.hide();
    // Ротация невыбранных карточек - на новый забег
    this.lastOfferedIds = [];
  }
}