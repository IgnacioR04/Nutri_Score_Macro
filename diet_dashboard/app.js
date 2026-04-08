const DAILY_PROMPT = `Quiero que me devuelvas el seguimiento del día en este formato exacto, sin explicaciones extra y con números redondos cuando haga falta:

DIA: <numero>
FECHA: <YYYY-MM-DD>
CALORIAS: <numero>
PROTEINA_G: <numero>
EJERCICIO_KCAL: <numero>
TIPO_ENTRENO: <descanso / cardio / pecho + triceps / espalda + biceps / pierna / hombro + abdomen / otro>
ALCOHOL: <si/no>
PESO_KG: <numero o vacio>
NOTAS: <una frase corta con lo comido y entrenado>
RESUMEN: <deficit fuerte / deficit moderado / mantenimiento / superavit>

Si te doy un resumen largo, conviértelo tú a este formato limpio.`;

const state = {
  payload: null,
  filteredDays: [],
  range: 'all',
  charts: {},
};

const summaryCards = document.getElementById('summaryCards');
const metaNotes = document.getElementById('metaNotes');
const monthlyCards = document.getElementById('monthlyCards');
const recentDaysBody = document.getElementById('recentDaysBody');
const heatmap = document.getElementById('heatmap');
const rangeFilters = document.getElementById('rangeFilters');
const dailyPrompt = document.getElementById('dailyPrompt');
const parseDailyBtn = document.getElementById('parseDailyBtn');
const clearDailyBtn = document.getElementById('clearDailyBtn');
const copyJsonBtn = document.getElementById('copyJsonBtn');
const copyPromptBtn = document.getElementById('copyPromptBtn');
const dailyInput = document.getElementById('dailyInput');
const parserOutput = document.getElementById('parserOutput');

dailyPrompt.textContent = DAILY_PROMPT;

init();

async function init() {
  const response = await fetch('data.json');
  const payload = await response.json();
  state.payload = enrichPayload(payload);
  applyRange('all');
  bindEvents();
}


function enrichPayload(payload) {
  const meta = { ...payload.meta };
  const sortedDays = [...payload.days].sort((a, b) => a.day - b.day).map((day) => ({
    alcohol: false,
    training_type: 'descanso',
    exercise_kcal: 0,
    protein_g: 0,
    weight_actual_kg: null,
    notes: '',
    flags: {},
    ...day,
  }));

  const lastActualWeight = [...sortedDays].reverse().find((day) => typeof day.weight_actual_kg === 'number')?.weight_actual_kg;
  const currentWeight = lastActualWeight ?? meta.current_weight_kg;
  const startWeight = meta.start_weight_kg;
  const baseMaintenance = meta.calibrated_base_maintenance_kcal;
  let cumulativeDeficit = 0;

  sortedDays.forEach((day, index) => {
    day.maintenance_kcal = baseMaintenance + Number(day.exercise_kcal || 0);
    day.net_intake_kcal = Number(day.calories || 0) - Number(day.exercise_kcal || 0);
    day.deficit_kcal = day.maintenance_kcal - Number(day.calories || 0);
    cumulativeDeficit += day.deficit_kcal;
    day.cumulative_deficit_kcal = Math.round(cumulativeDeficit);
    day.estimated_weight_kg = round(startWeight - cumulativeDeficit / 7700, 2);
    const trendRatio = sortedDays.length === 1 ? 0 : index / (sortedDays.length - 1);
    day.trend_weight_kg = round(startWeight + (currentWeight - startWeight) * trendRatio, 2);
    day.estimated_body_fat_pct = estimateBodyFat(day.estimated_weight_kg, meta.person.height_cm, meta.person.age, meta.person.sex);
    day.trend_body_fat_pct = estimateBodyFat(day.trend_weight_kg, meta.person.height_cm, meta.person.age, meta.person.sex);
  });

  meta.current_day = sortedDays.length;
  meta.current_date = sortedDays.at(-1)?.date || meta.current_date;
  meta.current_weight_kg = currentWeight;

  return {
    ...payload,
    meta,
    days: sortedDays,
    monthly_summary: buildMonthlySummary(sortedDays),
  };
}

function buildMonthlySummary(days) {
  const buckets = {};
  days.forEach((day) => {
    const key = day.date.slice(0, 7);
    if (!buckets[key]) buckets[key] = [];
    buckets[key].push(day);
  });

  return Object.entries(buckets).map(([month, monthDays]) => ({
    month,
    days_logged: monthDays.length,
    avg_calories: Math.round(mean(monthDays.map((day) => day.calories))),
    avg_protein_g: Math.round(mean(monthDays.map((day) => day.protein_g))),
    avg_deficit_kcal: Math.round(mean(monthDays.map((day) => day.deficit_kcal))),
    exercise_days: monthDays.filter((day) => day.exercise_kcal > 0).length,
    estimated_weight_change_kg: round(monthDays.at(-1).estimated_weight_kg - monthDays[0].estimated_weight_kg, 2),
  }));
}

function estimateBodyFat(weightKg, heightCm, age, sex) {
  const bmi = weightKg / ((heightCm / 100) ** 2);
  const sexValue = sex === 'male' ? 1 : 0;
  const bf = 1.2 * bmi + 0.23 * age - 10.8 * sexValue - 5.4;
  return round(Math.max(5, Math.min(45, bf)), 1);
}

function bindEvents() {
  rangeFilters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-range]');
    if (!button) return;
    applyRange(button.dataset.range);
  });

  parseDailyBtn.addEventListener('click', () => {
    const parsed = parseDailyText(dailyInput.value, getNextDayNumber());
    parserOutput.textContent = JSON.stringify(parsed, null, 2);
  });

  clearDailyBtn.addEventListener('click', () => {
    dailyInput.value = '';
    parserOutput.textContent = 'Aquí aparecerá el JSON listo para copiar.';
  });

  copyJsonBtn.addEventListener('click', async () => {
    if (!parserOutput.textContent || parserOutput.textContent.startsWith('Aquí aparecerá')) return;
    await navigator.clipboard.writeText(parserOutput.textContent);
    copyJsonBtn.textContent = 'Copiado';
    setTimeout(() => (copyJsonBtn.textContent = 'Copiar JSON'), 1200);
  });

  copyPromptBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(DAILY_PROMPT);
    copyPromptBtn.textContent = 'Prompt copiado';
    setTimeout(() => (copyPromptBtn.textContent = 'Copiar prompt diario'), 1200);
  });
}

function applyRange(range) {
  state.range = range;
  const allDays = state.payload.days;
  state.filteredDays = range === 'all' ? allDays : allDays.slice(-Number(range));

  document.querySelectorAll('.filter-btn').forEach((button) => {
    button.classList.toggle('active', button.dataset.range === range);
  });

  renderAll();
}

function renderAll() {
  renderSummaryCards();
  renderMetaNotes();
  renderCharts();
  renderHeatmap();
  renderMonthlyCards();
  renderRecentDays();
}

function renderSummaryCards() {
  const meta = state.payload.meta;
  const days = state.filteredDays;
  const calories = mean(days.map((day) => day.calories));
  const protein = mean(days.map((day) => day.protein_g));
  const deficit = mean(days.map((day) => day.deficit_kcal));
  const exerciseDays = days.filter((day) => day.exercise_kcal > 0).length;
  const latest = days[days.length - 1];
  const delta = meta.current_weight_kg - meta.start_weight_kg;
  const estimatedWeeklyLoss = ((meta.start_weight_kg - meta.current_weight_kg) / state.payload.days.length) * 7;

  const cards = [
    {
      label: 'Peso actual',
      value: `${formatNumber(meta.current_weight_kg, 1)} kg`,
      sub: `Inicio ${formatNumber(meta.start_weight_kg, 1)} kg`,
    },
    {
      label: 'Cambio total',
      value: `${delta < 0 ? '' : '+'}${formatNumber(delta, 1)} kg`,
      sub: 'Desde el día 1',
      tone: delta < 0 ? 'good' : 'bad',
    },
    {
      label: 'Media calorías',
      value: `${formatNumber(calories, 0)} kcal`,
      sub: state.range === 'all' ? 'Todo el histórico' : `Últimos ${state.range} días`,
    },
    {
      label: 'Media proteína',
      value: `${formatNumber(protein, 0)} g`,
      sub: `Objetivo ${meta.protein_target_g} g`,
      tone: protein >= meta.protein_target_g ? 'good' : 'warn',
    },
    {
      label: 'Déficit medio',
      value: `${formatNumber(deficit, 0)} kcal`,
      sub: 'Mantenimiento calibrado',
      tone: deficit > 0 ? 'good' : 'bad',
    },
    {
      label: 'Entreno / actividad',
      value: `${exerciseDays}/${days.length} días`,
      sub: `Último peso est. ${formatNumber(latest.estimated_weight_kg, 1)} kg`,
    },
    {
      label: 'Pérdida semanal',
      value: `${formatNumber(estimatedWeeklyLoss, 2)} kg/sem`,
      sub: 'Ritmo medio del proceso',
      tone: estimatedWeeklyLoss > 0 ? 'good' : 'warn',
    },
    {
      label: '% graso actual',
      value: `${formatNumber(latest.estimated_body_fat_pct, 1)}%`,
      sub: 'Estimación orientativa',
    },
    {
      label: 'Base mantenimiento',
      value: `${formatNumber(meta.calibrated_base_maintenance_kcal, 0)} kcal`,
      sub: 'Sin sumar ejercicio',
    },
    {
      label: 'Días con alcohol',
      value: `${days.filter((day) => day.alcohol).length}`,
      sub: state.range === 'all' ? 'En todo el histórico' : `En ${state.range} días`,
    },
    {
      label: 'Día más alto',
      value: `${formatNumber(Math.max(...days.map((day) => day.calories)), 0)} kcal`,
      sub: 'Máximo del rango activo',
      tone: 'bad',
    },
    {
      label: 'Mejor déficit',
      value: `${formatNumber(Math.max(...days.map((day) => day.deficit_kcal)), 0)} kcal`,
      sub: 'Máximo del rango activo',
      tone: 'good',
    },
  ];

  summaryCards.innerHTML = cards
    .map(
      (card) => `
        <article class="card summary-card">
          <span class="summary-label">${card.label}</span>
          <div class="summary-value ${card.tone || ''}">${card.value}</div>
          <div class="summary-sub">${card.sub}</div>
        </article>
      `,
    )
    .join('');
}

function renderMetaNotes() {
  metaNotes.innerHTML = state.payload.meta.notes
    .map((note) => `<div class="note-item">${note}</div>`)
    .join('');
}

function renderCharts() {
  const days = state.filteredDays;
  const labels = days.map((day) => `D${day.day}`);

  buildChart('weightChart', {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Peso estimado por déficit',
          data: days.map((day) => day.estimated_weight_kg),
          borderColor: '#7dd3fc',
          backgroundColor: 'rgba(125, 211, 252, 0.15)',
          tension: 0.25,
          pointRadius: 1.8,
        },
        {
          label: 'Tendencia lineal',
          data: days.map((day) => day.trend_weight_kg),
          borderColor: '#86efac',
          borderDash: [8, 6],
          tension: 0.25,
          pointRadius: 0,
        },
        {
          label: 'Peso real',
          data: days.map((day) => day.weight_actual_kg),
          borderColor: '#fcd34d',
          backgroundColor: '#fcd34d',
          showLine: false,
          pointRadius: 4,
        },
      ],
    },
    options: sharedLineOptions('kg'),
  });

  buildChart('bodyFatChart', {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: '% graso estimado',
          data: days.map((day) => day.estimated_body_fat_pct),
          borderColor: '#f9a8d4',
          backgroundColor: 'rgba(249, 168, 212, 0.15)',
          tension: 0.25,
          pointRadius: 1.8,
        },
        {
          label: '% graso por tendencia',
          data: days.map((day) => day.trend_body_fat_pct),
          borderColor: '#c4b5fd',
          borderDash: [8, 6],
          pointRadius: 0,
          tension: 0.25,
        },
      ],
    },
    options: sharedLineOptions('%'),
  });

  buildChart('caloriesChart', {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Calorías',
          data: days.map((day) => day.calories),
          backgroundColor: days.map((day) => getCalorieColor(day.calories)),
          borderRadius: 6,
        },
        {
          label: 'Media 7 días',
          type: 'line',
          data: movingAverage(days.map((day) => day.calories), 7),
          borderColor: '#ffffff',
          backgroundColor: 'rgba(255,255,255,0.15)',
          tension: 0.25,
          pointRadius: 0,
        },
      ],
    },
    options: sharedBarOptions('kcal'),
  });

  buildChart('proteinChart', {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Proteína',
          data: days.map((day) => day.protein_g),
          backgroundColor: days.map((day) => getProteinColor(day.protein_g, state.payload.meta.protein_target_g)),
          borderRadius: 6,
        },
        {
          label: 'Objetivo proteína',
          type: 'line',
          data: days.map(() => state.payload.meta.protein_target_g),
          borderColor: '#86efac',
          borderDash: [10, 6],
          pointRadius: 0,
          tension: 0,
        },
      ],
    },
    options: sharedBarOptions('g'),
  });

  buildChart('deficitChart', {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Déficit / superávit',
          data: days.map((day) => day.deficit_kcal),
          backgroundColor: days.map((day) => (day.deficit_kcal >= 0 ? 'rgba(134, 239, 172, 0.7)' : 'rgba(252, 165, 165, 0.72)')),
          borderRadius: 6,
        },
      ],
    },
    options: {
      ...sharedBarOptions('kcal'),
      scales: {
        ...sharedBarOptions('kcal').scales,
        y: {
          ...sharedBarOptions('kcal').scales.y,
          grid: { color: 'rgba(255,255,255,0.07)' },
        },
      },
    },
  });

  buildChart('exerciseChart', {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Gasto entrenamiento',
          data: days.map((day) => day.exercise_kcal),
          backgroundColor: days.map((day) => (day.exercise_kcal > 0 ? 'rgba(125, 211, 252, 0.72)' : 'rgba(255,255,255,0.1)')),
          borderRadius: 6,
        },
      ],
    },
    options: sharedBarOptions('kcal'),
  });
}

function renderHeatmap() {
  heatmap.innerHTML = state.payload.days
    .map((day) => {
      const level = getDeficitLevel(day.deficit_kcal);
      return `
        <div class="day-box day-level-${level}" title="Día ${day.day} · ${day.date} · ${day.calories} kcal · déficit ${Math.round(day.deficit_kcal)} kcal">
          <strong>D${day.day}</strong>
          <small>${Math.round(day.deficit_kcal)}</small>
        </div>
      `;
    })
    .join('');
}

function renderMonthlyCards() {
  monthlyCards.innerHTML = state.payload.monthly_summary
    .map(
      (month) => `
        <article class="month-card">
          <h3>${formatMonth(month.month)}</h3>
          <div class="month-stats">
            <div class="month-stat"><span>Días</span><strong>${month.days_logged}</strong></div>
            <div class="month-stat"><span>Kcal medias</span><strong>${month.avg_calories} kcal</strong></div>
            <div class="month-stat"><span>Proteína media</span><strong>${month.avg_protein_g} g</strong></div>
            <div class="month-stat"><span>Déficit medio</span><strong class="${month.avg_deficit_kcal >= 0 ? 'good' : 'bad'}">${month.avg_deficit_kcal} kcal</strong></div>
            <div class="month-stat"><span>Días con entreno</span><strong>${month.exercise_days}</strong></div>
            <div class="month-stat"><span>Cambio est. peso</span><strong>${month.estimated_weight_change_kg} kg</strong></div>
          </div>
        </article>
      `,
    )
    .join('');
}

function renderRecentDays() {
  const recent = state.payload.days.slice(-12).reverse();
  recentDaysBody.innerHTML = recent
    .map(
      (day) => `
        <tr>
          <td>D${day.day}</td>
          <td>${formatDate(day.date)}</td>
          <td>${day.calories}</td>
          <td>${day.protein_g}</td>
          <td>${day.training_type}</td>
          <td class="${day.deficit_kcal >= 0 ? 'good' : 'bad'}">${Math.round(day.deficit_kcal)}</td>
          <td>${formatNumber(day.estimated_weight_kg, 1)} kg</td>
        </tr>
      `,
    )
    .join('');
}

function buildChart(id, config) {
  const canvas = document.getElementById(id);
  const ctx = canvas.getContext('2d');
  if (state.charts[id]) {
    state.charts[id].destroy();
  }
  state.charts[id] = new Chart(ctx, config);
}

function sharedLineOptions(unit) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        labels: { color: '#eef2ff' },
      },
      tooltip: {
        callbacks: {
          label: (context) => `${context.dataset.label}: ${context.parsed.y}${unit}`,
        },
      },
    },
    scales: baseScales(unit),
  };
}

function sharedBarOptions(unit) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        labels: { color: '#eef2ff' },
      },
      tooltip: {
        callbacks: {
          label: (context) => `${context.dataset.label}: ${context.parsed.y}${unit}`,
        },
      },
    },
    scales: baseScales(unit),
  };
}

function baseScales(unit) {
  return {
    x: {
      ticks: { color: '#a8b0d3', maxRotation: 0, autoSkip: true },
      grid: { display: false },
    },
    y: {
      ticks: {
        color: '#a8b0d3',
        callback: (value) => `${value}${unit}`,
      },
      grid: { color: 'rgba(255,255,255,0.07)' },
    },
  };
}

function parseDailyText(text, nextDay) {
  const cleaned = text.trim();
  if (!cleaned) {
    return {
      error: 'Pega primero un resumen del día.',
    };
  }

  const today = new Date();
  const fallbackDate = today.toISOString().slice(0, 10);

  const structured = {
    day: extractExplicit(cleaned, /DIA:\s*(\d+)/i) || extractExplicit(cleaned, /D[IÍ]A\s*[–-]?\s*(\d+)/i) || nextDay,
    date: extractExplicit(cleaned, /FECHA:\s*(\d{4}-\d{2}-\d{2})/i) || fallbackDate,
    calories: extractExplicit(cleaned, /CALORIAS:\s*(\d+)/i) || extractFromNatural(cleaned, ['TOTAL DÍA', 'TOTAL DEL DÍA', 'Total calorías', 'Total comida del día'], 'kcal') || null,
    protein_g: extractExplicit(cleaned, /PROTEINA_G:\s*(\d+)/i) || extractFromNatural(cleaned, ['Proteína', 'Total proteína'], 'g') || null,
    exercise_kcal: extractExplicit(cleaned, /EJERCICIO_KCAL:\s*(\d+)/i) || extractFromNatural(cleaned, ['Gasto estimado', 'Gasto total', 'Cardio', 'Cinta'], 'kcal') || 0,
    training_type: extractExplicit(cleaned, /TIPO_ENTRENO:\s*(.+)/i) || inferTrainingType(cleaned),
    alcohol: normalizeAlcohol(extractExplicit(cleaned, /ALCOHOL:\s*(si|no)/i) || (containsAlcohol(cleaned) ? 'si' : 'no')),
    weight_actual_kg: extractExplicit(cleaned, /PESO_KG:\s*([\d.,]+)/i) ? Number(extractExplicit(cleaned, /PESO_KG:\s*([\d.,]+)/i).replace(',', '.')) : null,
    notes: extractExplicit(cleaned, /NOTAS:\s*(.+)/i) || cleaned.slice(0, 220).replace(/\s+/g, ' '),
    summary: extractExplicit(cleaned, /RESUMEN:\s*(.+)/i) || inferSummary(cleaned),
    flags: {
      parsed_from_text: true,
    },
  };

  return structured;
}

function extractExplicit(text, regex) {
  const match = text.match(regex);
  return match ? match[1].trim() : null;
}

function extractFromNatural(text, anchors, unit) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (anchors.some((anchor) => line.toLowerCase().includes(anchor.toLowerCase()))) {
      const direct = line.match(new RegExp(`(\\d{1,2}\\.\\d{3}|\\d{2,4})\\s*${unit}`));
      if (direct) {
        return Number(direct[1].replace('.', ''));
      }
      for (let next = index + 1; next < Math.min(index + 4, lines.length); next += 1) {
        const candidate = lines[next].match(new RegExp(`(\\d{1,2}\\.\\d{3}|\\d{2,4})\\s*${unit}`));
        if (candidate) {
          return Number(candidate[1].replace('.', ''));
        }
      }
    }
  }
  return null;
}

function inferTrainingType(text) {
  const lower = text.toLowerCase();
  if (lower.includes('pierna')) return 'pierna';
  if (lower.includes('espalda') && (lower.includes('bíceps') || lower.includes('biceps'))) return 'espalda + bíceps';
  if (lower.includes('pecho') && (lower.includes('tríceps') || lower.includes('triceps'))) return 'pecho + tríceps';
  if (lower.includes('hombro') && lower.includes('abdomen')) return 'hombro + abdomen';
  if (lower.includes('cardio') || lower.includes('cinta')) return 'cardio';
  return 'descanso';
}

function inferSummary(text) {
  const lower = text.toLowerCase();
  if (lower.includes('déficit fuerte') || lower.includes('deficit fuerte')) return 'déficit fuerte';
  if (lower.includes('déficit') || lower.includes('deficit')) return 'déficit moderado';
  if (lower.includes('superávit') || lower.includes('superavit')) return 'superávit';
  if (lower.includes('mantenimiento')) return 'mantenimiento';
  return 'sin clasificar';
}

function containsAlcohol(text) {
  return /cerveza|whisky|whiskies|copa|copas|alcohol|fireball|dyc/i.test(text);
}

function normalizeAlcohol(value) {
  return ['si', 'sí', 'true'].includes(String(value).toLowerCase());
}

function getNextDayNumber() {
  return Math.max(...state.payload.days.map((day) => day.day)) + 1;
}

function movingAverage(values, windowSize) {
  return values.map((_, index) => {
    const slice = values.slice(Math.max(0, index - windowSize + 1), index + 1);
    return round(mean(slice), 1);
  });
}

function mean(values) {
  return values.reduce((acc, value) => acc + value, 0) / values.length;
}

function formatNumber(value, digits = 0) {
  return Number(value).toFixed(digits);
}

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function formatDate(value) {
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(value));
}

function formatMonth(value) {
  const [year, month] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, 1));
}

function getDeficitLevel(deficit) {
  if (deficit < 0) return 0;
  if (deficit < 250) return 1;
  if (deficit < 500) return 2;
  if (deficit < 800) return 3;
  return 4;
}

function getCalorieColor(calories) {
  if (calories <= 1500) return 'rgba(134, 239, 172, 0.75)';
  if (calories <= 1900) return 'rgba(125, 211, 252, 0.72)';
  if (calories <= 2300) return 'rgba(252, 211, 77, 0.72)';
  return 'rgba(252, 165, 165, 0.76)';
}

function getProteinColor(protein, target) {
  if (protein >= target) return 'rgba(134, 239, 172, 0.75)';
  if (protein >= target * 0.8) return 'rgba(125, 211, 252, 0.72)';
  return 'rgba(252, 165, 165, 0.75)';
}
