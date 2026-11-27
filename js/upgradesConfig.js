 // ОБЫЧНЫЕ
const upgradeBase = [
  {
    id: 'damage',
    type: 'common',
    title: 'Урон корабля',
    description: 'Увеличение урона обычной пули на 20%',
    requiresUnique: null,
    // +20% от текущего урона: умножаем текущий итог на 1.2
    effect: {
      operation: 'multiply',
      field: 'totalRegularDamage',
      value: 1.2,
    },
  },
  {
    id: 'fire_rate',
    type: 'common',
    title: 'Перезарядка выстрелов',
    description: 'Уменьшение интервала между выстрелами на 10%',
    requiresUnique: null,
    // Интервал сокращается на 10%: множитель 0.9 от текущего значения
    effect: {
      operation: 'multiply',
      field: 'totalFireCooldownSeconds',
      value: 0.9,
    },
  },
  {
    id: 'regular_speed',
    type: 'common',
    title: 'Скорость пули',
    description: 'Увеличение скорости обычной пули на 15%',
    requiresUnique: null,
    effect: {
      operation: 'multiply',
      field: 'totalRegularSpeed',
      value: 1.15,
    },
  },
  {
    id: 'regular_range',
    type: 'common',
    title: 'Дальность пули',
    description: 'Увеличение дальности обычной пули на 15%',
    requiresUnique: null,
    // Дальность растёт через время жизни пули
    effect: {
      operation: 'multiply',
      field: 'totalRegularLifetimeSeconds',
      value: 1.15,
    },
  },
  {
    id: 'ship_speed',
    type: 'common',
    title: 'Скорость корабля',
    description: 'Увеличение скорости разгона корабля на 25%',
    requiresUnique: null,
    effect: {
      operation: 'multiply',
      field: 'totalAccelerationPixelsPerSecondSquared',
      value: 1.25,
    },
  },
  {
    id: 'max_hp',
    type: 'common',
    title: 'Корпус корабля',
    description: 'Увеличение максимума здоровья на 20 хп',
    requiresUnique: null,
    effect: {
      operation: 'add',
      field: 'totalMaxHp',
      value: 20,
    },
  },
  {
    id: 'wave_heal',
    type: 'common',
    title: 'Ремонт между волнами',
    description: 'Увеличение лечения между волнами на 10 хп',
    requiresUnique: null,
    effect: {
      operation: 'add',
      field: 'totalWaveHealAmount',
      value: 10,
    },
  },
  {
    id: 'special_damage',
    type: 'common',
    title: 'Урон особого выстрела',
    description: 'Увеличение урона особого выстрела на 25%',
    requiresUnique: null,
    // +25% от текущего урона особого выстрела
    effect: {
      operation: 'multiply',
      field: 'totalSpecialDamage',
      value: 1.25,
    },
  },
  {
    id: 'special_speed',
    type: 'common',
    title: 'Скорость особого выстрела',
    description: 'Увеличение скорости особого выстрела на 20%',
    requiresUnique: null,
    // +20% от текущей скорости особого выстрела
    effect: {
      operation: 'multiply',
      field: 'totalSpecialSpeed',
      value: 1.2,
    },
  },
  {
    id: 'special_charges',
    minWave: 3,
    type: 'common',
    title: 'Заряды особого выстрела',
    description: 'Увеличение запаса зарядов особого выстрела на 1',
    requiresUnique: null,
    effect: {
      operation: 'add',
      field: 'totalMaxCharge',
      value: 1,
    },
  },
  {
    id: 'special_range',
    minWave: 3,
    type: 'common',
    title: 'Длительности особого выстрела',
    description: 'Увеличение длительности особого выстрела на 1 секунду',
    effect: {
      operation: 'add',
      field: 'totalSpecialLifetime',
      value: 1,
    },
  },
  {
    id: 'dash_recharge',
    minWave: 3,
    type: 'common',
    title: 'Перезарядка рывка',
    description: 'Ускорение перезарядки рывка на 20%',
    requiresUnique: null,

    effect: {
      operation: 'divide',
      field: 'totalDashCooldown',
      value: 1.2,
    },
  },
  {
    id: 'dash_distance',
    minWave: 3,
    type: 'common',
    title: 'Дальность рывка',
    description: 'Увеличение дальности рывка на 30%',
    requiresUnique: null,
    effect: {
      operation: 'multiply',
      field: 'totalDashSpeed',
      value: 1.3,
    },
  },
  {
    id: 'shard_lifetime',
    minWave: 2,
    type: 'common',
    title: 'Время жизни осколков',
    description: 'Увеличение времени жизни осколков на 2 секунды',
    requiresUnique: null,
    effect: {
      operation: 'add',
      field: 'totalShardLifetimeSeconds',
      value: 2,
    },
  },
  {
    id: 'shard_charge',
    minWave: 3,
    type: 'common',
    title: 'Заряд осколка',
    description: 'Увеличение заряда с каждого осколка на 20%',
    requiresUnique: null,
    // +20% от текущего заряда с осколка
    effect: {
      operation: 'multiply',
      field: 'totalShardChargeValue',
      value: 1.2,
    },
  },
  {
    id: 'shard_attraction',
    minWave: 2,
    type: 'common',
    title: 'Магнит осколков',
    description: 'Увеличение радиуса действия магнита осколков в два раза',
    requiresUnique: null,
    effect: {
      operation: 'multiply',
      field: 'totalShardAttractionRadiusPixels',
      value: 2,
    },
  },


  // УНИКАЛЬНЫЕ
  {
    id: 'ricochet',
    type: 'unique',
    title: 'Рикошет',
    description: 'Обычная пуля отскакивает в ближайшего врага после попадания',
    requiresUnique: null,
    effect: [
      { operation: 'set', field: 'upgrades.ricochet', value: true },
      { operation: 'set', field: 'ricochetBounces', value: 1 },
      // Дальность поиска следующей цели
      { operation: 'set', field: 'ricochetRangePixels', value: 320 },
    ],
  },
  {
    id: 'scavenger',
    type: 'unique',
    title: 'Падальщик',
    description: 'Лечение на 5 HP за убийство особым выстрелом',
    requiresUnique: null,
    effect: [
      { operation: 'set', field: 'upgrades.scavenger', value: true },
      { operation: 'set', field: 'scavengerHealAmount', value: 5 },
    ],
  },
  {
    id: 'boom',
    type: 'unique',
    title: 'Бабах',
    description: 'Особый выстрел взрывается в конце полёта и бьёт по площади',
    requiresUnique: null,
    effect: [
      { operation: 'set', field: 'upgrades.boom', value: true },
      { operation: 'set', field: 'boomDamage', value: 40 },
      { operation: 'set', field: 'boomRadiusPixels', value: 90 },
      // Сколько живёт визуальное кольцо взрыва
      { operation: 'set', field: 'boomEffectSeconds', value: 0.2 },
    ],
  },
  {
    id: 'ram',
    type: 'unique',
    title: 'Таран',
    description: 'Рывок наносит врагам урон и отбрасывает их',
    requiresUnique: null,
    effect: [
      { operation: 'set', field: 'upgrades.ram', value: true },
      { operation: 'set', field: 'ramDamage', value: 25 },
      // Отброс врага на 60 px за 0.2 с
      { operation: 'set', field: 'ramKnockbackPixels', value: 60 },
      { operation: 'set', field: 'ramKnockbackSeconds', value: 0.2 },
    ],
  },
  {
    id: 'double_dash',
    type: 'unique',
    title: 'Двойной рывок',
    description: 'Добавляет второй заряд рывка',
    requiresUnique: null,
    effect: [
      { operation: 'set', field: 'upgrades.double_dash', value: true },
      { operation: 'set', field: 'dash.maxCharges', value: 2 },
      { operation: 'add', field: 'dash.charges', value: 1 },
    ],
  },
  {
    id: 'healing_shards',
    type: 'unique',
    title: 'Лечебные осколки',
    description: 'Подбор осколка лечит на 2 HP',
    requiresUnique: null,
    effect: [
      { operation: 'set', field: 'upgrades.healing_shards', value: true },
      { operation: 'set', field: 'healingShardsHealAmount', value: 2 },
    ],
  },


  // ПОДДЕРЖИВАЮЩИЕ
  {
    id: 'ricochet_bounce',
    type: 'common',
    title: 'Дополнительный отскок',
    description: 'Увеличение числа отскоков пули на 1',
    requiresUnique: 'ricochet',
    effect: {
      operation: 'add',
      field: 'ricochetBounces',
      value: 1,
    },
  },
  {
    id: 'scavenger_heal',
    type: 'common',
    title: 'Жадность',
    description: 'Увеличение лечения за убийство особым выстрелом на 2 HP',
    requiresUnique: 'scavenger',
    effect: {
      operation: 'add',
      field: 'scavengerHealAmount',
      value: 2,
    },
  },
  {
    id: 'boom_radius',
    type: 'common',
    title: 'Большой бабах',
    description: 'Увеличение радиуса взрыва в два раза',
    requiresUnique: 'boom',
    // +треть от текущего радиуса взрыва
    effect: {
      operation: 'multiply',
      field: 'boomRadiusPixels',
      value: 2,
    },
  },
  {
    id: 'ram_damage',
    type: 'common',
    title: 'Тяжёлый таран',
    description: 'Увеличение урона тарана на 40%',
    requiresUnique: 'ram',
    // +40% от текущего урона тарана
    effect: {
      operation: 'multiply',
      field: 'ramDamage',
      value: 1.4,
    },
  },
  {
    id: 'healing_shards_heal',
    type: 'common',
    title: 'Сильные осколки',
    description: 'Увеличение лечения за осколок на 2 HP',
    requiresUnique: 'healing_shards',
    effect: {
      operation: 'add',
      field: 'healingShardsHealAmount',
      value: 2,
    },
  },
];