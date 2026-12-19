/* ===================================================
   KumbhSathi — Main App Logic
   Kumbh Mela Nashik 2027 PWA
   =================================================== */

const GAS_URL = 'https://script.google.com/macros/s/AKfycbxIpxbFmkxOIJi-dNMPmleSq17DrMkBIUCICb6r8Cp_7H8cLU96N-wM-JuKTX0XV-ct/exec';

/* ===== COUNTDOWN TIMER ===== */
function updateCountdown() {
  const now = new Date();
  const target = FIRST_SHAHI_SNAN_DATE;
  const diff = target - now;

  if (diff <= 0) {
    document.getElementById('cd-days').textContent  = '00';
    document.getElementById('cd-hours').textContent = '00';
    document.getElementById('cd-mins').textContent  = '00';
    document.getElementById('cd-secs').textContent  = '00';
    return;
  }

  const days  = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const mins  = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const secs  = Math.floor((diff % (1000 * 60)) / 1000);

  const pad = n => String(n).padStart(2, '0');
  document.getElementById('cd-days').textContent  = pad(days);
  document.getElementById('cd-hours').textContent = pad(hours);
  document.getElementById('cd-mins').textContent  = pad(mins);
  document.getElementById('cd-secs').textContent  = pad(secs);
}

/* ===== SCHEDULE PAGE ===== */
let activeScheduleFilter = 'all';
window._scheduleCache = null;
const scheduleAiTranslationCache = { hi: new Map(), mr: new Map() };
const scheduleAiTranslationPending = { hi: null, mr: null };
const scheduleAiTranslationFailures = { hi: new Map(), mr: new Map() };

/* Convert Google Sheets time value (fraction or string) to readable format */
function parseSheetTime(val) {
  if (!val && val !== 0) return '';
  if (typeof val === 'number') {
    const totalMins = Math.round(val * 24 * 60);
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return h12 + ':' + String(m).padStart(2, '0') + ' ' + ampm;
  }
  if (typeof val === 'string') {
    if (val.trim().toLowerCase() === 'all day') {
      return ({ en: 'All Day', hi: 'पूरा दिन', mr: 'संपूर्ण दिवस' })[currentLang] || 'All Day';
    }
    const anyIsoMatch = val.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    if (anyIsoMatch) {
      const d = new Date(val);
      if (!isNaN(d.getTime())) {
        const ist = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
        let h = ist.getUTCHours();
        const m = String(ist.getUTCMinutes()).padStart(2, '0');
        const ampm = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 || 12;
        return h12 + ':' + m + ' ' + ampm;
      }
    }
    return val;
  }
  return String(val);
}

function parseSheetDateParts(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr);
  if (str.includes('T') && str.includes('Z')) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const ist = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
      return { day: ist.getUTCDate(), month: ist.getUTCMonth() + 1, year: ist.getUTCFullYear() };
    }
  }
  const datePart = str.split('T')[0];
  const parts = datePart.split('-');
  if (parts.length >= 3) {
    return { day: parseInt(parts[2], 10), month: parseInt(parts[1], 10), year: parseInt(parts[0], 10) };
  }
  return null;
}

function getShortMonth(dateStr) {
  const parts = parseSheetDateParts(dateStr);
  if (!parts) return '';
  const locale = ({ en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' })[currentLang] || 'en-IN';
  return new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(parts.year, parts.month - 1, 1, 12)));
}

function getSheetDay(dateStr) {
  const parts = parseSheetDateParts(dateStr);
  if (!parts) return String(dateStr || '');
  return parts.day;
}

function getSheetYear(dateStr) {
  const parts = parseSheetDateParts(dateStr);
  return parts ? parts.year : '';
}

function getSheetIsoDate(dateStr) {
  const parts = parseSheetDateParts(dateStr);
  if (!parts || !Number.isInteger(parts.year) || !Number.isInteger(parts.month) || !Number.isInteger(parts.day)) return '';
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

function renderSchedule() {
  const container = document.getElementById('events-container');
  if (!container) return;

  let filtered = EVENTS_DATA;
  if (activeScheduleFilter !== 'all') {
    filtered = EVENTS_DATA.filter(ev => ev.type === activeScheduleFilter);
  }

  const lang = currentLang;
  container.innerHTML = filtered.map(ev => {
    const title = ev[`title_${lang}`] || ev.title_en;
    const localized = EVENT_TRANSLATIONS[ev.id] && EVENT_TRANSLATIONS[ev.id][lang];
    const desc = lang === 'en'
      ? (ev.significance_en || '')
      : (localized && localized.significance) || t('translation_unavailable');
    const tithi = (localized && localized.tithi) || ev.tithi;
    const typeClass = ev.type === 'shahi' ? 'type-shahi' : ev.type === 'cultural' ? 'type-cultural' : 'type-religious';
    const typeLabels = {
      shahi: { en: '⭐ Shahi Snan', hi: '⭐ शाही स्नान', mr: '⭐ शाही स्नान' },
      cultural: { en: '🎭 Cultural', hi: '🎭 सांस्कृतिक', mr: '🎭 सांस्कृतिक' },
      religious: { en: '🕉️ Religious', hi: '🕉️ धार्मिक', mr: '🕉️ धार्मिक' },
    };
    const typeLabel = typeLabels[ev.type][lang] || typeLabels[ev.type].en;
    const calUrl  = makeCalendarUrl(ev);

    return `
      <div class="event-card ${typeClass} reveal" data-type="${ev.type}">
        <div class="event-card-inner">
          <div style="display:flex;gap:12px;align-items:flex-start;">
            <div class="event-date-badge ${ev.type === 'shahi' ? 'shahi' : ''}">
              <span class="day">${ev.day}</span>
              <span class="month">${ev.month}</span>
              <span class="year">${ev.year}</span>
            </div>
            <div style="flex:1;">
              <div class="event-tithi">${tithi}</div>
              <div class="event-title">${title}</div>
              <div class="event-desc">${desc}</div>
              <div class="event-meta">
                <span><i class="fa-solid fa-location-dot"></i> ${ev.location}</span>
                <span><i class="fa-solid fa-clock"></i> ${ev.time}</span>
              </div>
            </div>
          </div>
          <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
            <span style="font-size:10px;font-weight:700;padding:3px 10px;border-radius:12px;
                         background:${ev.type==='shahi'?'rgba(255,215,0,0.15)':ev.type==='cultural'?'rgba(123,31,162,0.12)':'rgba(21,101,192,0.12)'};
                         color:${ev.type==='shahi'?'#e65100':ev.type==='cultural'?'#6a1b9a':'#1565c0'};">
              ${typeLabel}
            </span>
            <a href="${calUrl}" onclick="return ksCalClick(this)" data-ev-title="${encodeURIComponent(ev.title_en + ' — Kumbh Nashik 2027')}" data-ev-details="${encodeURIComponent(ev.significance_en || '')}" data-ev-loc="${encodeURIComponent(ev.location || '')}" data-ev-date="${ev.date}" class="btn btn-outline btn-sm" style="padding:4px 12px;font-size:11px;">
              <i class="fa-solid fa-calendar-plus"></i>
              <span data-t="add_to_calendar">${t('add_to_calendar')}</span>
            </a>
          </div>
        </div>
      </div>
    `;
  }).join('');
  if (typeof applyTranslations === 'function') applyTranslations();
}

// Maps any sheet Category value to the internal filter key used by data-filter chips
function normalizeCat(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'shahi snan' || v === 'shahi') return 'shahi';
  if (v === 'cultural')   return 'cultural';
  if (v === 'religious')  return 'religious';
  if (v === 'administrative') return 'religious'; // treat admin as religious for display
  return 'religious';
}

function localizedSheetValue(row, field, allowSourceValue) {
  const language = currentLang || 'en';
  const suffix = language.toUpperCase();
  const value = row[field + '_' + suffix] || row[field + '_' + language] ||
    (language === 'en' ? row[field + '_EN'] || row[field] : '') ||
    (allowSourceValue ? row[field] : '');
  return String(value || '').trim();
}

function normalizeScheduleEventTitle(value) {
  return String(value || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getEnglishScheduleValue(row, field) {
  return String(row[field + '_EN'] || row[field + '_en'] || row[field] || '').trim();
}

function getEnglishScheduleItem(row, id) {
  return {
    id: String(id),
    title: getEnglishScheduleValue(row, 'Event'),
    description: getEnglishScheduleValue(row, 'Description'),
    location: getEnglishScheduleValue(row, 'Location'),
  };
}

function getScheduleTranslationKey(item) {
  return JSON.stringify([item.title, item.description, item.location]);
}

function getLocalizedScheduleContent(row, language) {
  const requestedLanguage = language || currentLang || 'en';
  const lang = requestedLanguage === 'hi' || requestedLanguage === 'mr' ? requestedLanguage : 'en';
  const source = getEnglishScheduleItem(row, '');
  if (lang === 'en') return source;

  const aiTranslation = scheduleAiTranslationCache[lang].get(getScheduleTranslationKey(source));
  const sheetTranslation = SHEET_SCHEDULE_TRANSLATIONS[normalizeScheduleEventTitle(source.title)];
  const localizedSheetTranslation = sheetTranslation && sheetTranslation[lang];
  const fallbackEvent = EVENTS_DATA.find(ev => ev.date === getSheetIsoDate(row['Date']));
  const fallbackLocalized = fallbackEvent && EVENT_TRANSLATIONS[fallbackEvent.id] && EVENT_TRANSLATIONS[fallbackEvent.id][lang];

  return {
    title: localizedSheetValue(row, 'Event', false) ||
      (aiTranslation && aiTranslation.title) ||
      (localizedSheetTranslation && localizedSheetTranslation.title) ||
      (fallbackEvent && fallbackEvent['title_' + lang]) ||
      t('translation_unavailable'),
    description: localizedSheetValue(row, 'Description', false) ||
      (aiTranslation && aiTranslation.description) ||
      (localizedSheetTranslation && localizedSheetTranslation.description) ||
      (fallbackLocalized && fallbackLocalized.significance) ||
      t('translation_unavailable'),
    location: localizedSheetValue(row, 'Location', false) ||
      (aiTranslation && aiTranslation.location) ||
      source.location,
  };
}

function escapeScheduleHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function scheduleTranslationEndpoint() {
  // Set window.KUMBHSATHI_API_ORIGIN to the published API origin when the site is hosted separately.
  const apiOriginMeta = document.querySelector('meta[name="kumbhsathi-api-origin"]');
  const configuredOrigin = window.KUMBHSATHI_API_ORIGIN || (apiOriginMeta && apiOriginMeta.content) || '';
  const apiOrigin = String(configuredOrigin).trim().replace(/\/+$/, '');
  return apiOrigin + '/api/translations/schedule';
}

function ensureScheduleTranslations(rows, language) {
  if (language !== 'hi' && language !== 'mr') return Promise.resolve();
  if (scheduleAiTranslationPending[language]) {
    return scheduleAiTranslationPending[language].then(() => ensureScheduleTranslations(rows, language));
  }

  const now = Date.now();
  const missing = [];
  rows.forEach((row, index) => {
    const source = getEnglishScheduleItem(row, index);
    if (!source.title && !source.description && !source.location) return;
    const key = getScheduleTranslationKey(source);
    if (scheduleAiTranslationCache[language].has(key)) return;

    const failedUntil = scheduleAiTranslationFailures[language].get(key);
    if (failedUntil && failedUntil > now) return;
    scheduleAiTranslationFailures[language].delete(key);

    const hasUntranslatedEnglish = [
      ['Event', source.title],
      ['Description', source.description],
      ['Location', source.location],
    ].some(([field, value]) => value && !localizedSheetValue(row, field, false));
    if (hasUntranslatedEnglish) missing.push({ row, source, key });
  });
  if (missing.length === 0) return Promise.resolve();

  const request = (async () => {
    try {
      const response = await fetch(scheduleTranslationEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLanguage: language,
          items: missing.map(entry => entry.source),
        }),
      });
      if (!response.ok) throw new Error('Translation request failed: ' + response.status);
      const payload = await response.json();
      if (!Array.isArray(payload.items)) throw new Error('Translation response is invalid');

      const translatedById = new Map(payload.items.map(item => [String(item.id), item]));
      for (const entry of missing) {
        const translated = translatedById.get(String(entry.source.id));
        if (!translated || typeof translated.title !== 'string' ||
            typeof translated.description !== 'string' || typeof translated.location !== 'string') {
          throw new Error('Translation response is incomplete');
        }
        scheduleAiTranslationCache[language].set(entry.key, {
          title: translated.title,
          description: translated.description,
          location: translated.location,
        });
        scheduleAiTranslationFailures[language].delete(entry.key);
      }

      if (currentLang === language && window._scheduleCache && window._scheduleCache.length) {
        renderSheetSchedule(window._scheduleCache);
      }
      if (currentLang === language && window._homeShahiEvents && window._homeShahiEvents.length) {
        renderHomeShahiSnan(window._homeShahiEvents);
      }
    } catch (error) {
      for (const entry of missing) {
        scheduleAiTranslationFailures[language].set(entry.key, Date.now() + 60000);
      }
      console.warn('Gemini schedule translation unavailable; using saved translations.', error);
    }
  })();

  scheduleAiTranslationPending[language] = request;
  request.finally(() => {
    if (scheduleAiTranslationPending[language] === request) scheduleAiTranslationPending[language] = null;
  });
  return request;
}

function renderSheetSchedule(rows) {
  const container = document.getElementById('events-container');
  if (!container) return;

  // Debug: log raw Category values from sheet
  rows.forEach(r => console.log('Category value:', JSON.stringify(r['Category'])));

  let filtered = rows;
  if (activeScheduleFilter !== 'all') {
    filtered = rows.filter(r => normalizeCat(r['Category']) === activeScheduleFilter);
  }
  if (filtered.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:30px;color:var(--light-brown);">' + t('no_events') + '</div>';
    return;
  }
  container.innerHTML = filtered.map(r => {
    const cat = normalizeCat(r['Category']);
    const typeClass = cat === 'shahi' ? 'type-shahi' : cat === 'cultural' ? 'type-cultural' : 'type-religious';
    const typeLabels = {
      shahi: { en: '⭐ Shahi Snan', hi: '⭐ शाही स्नान', mr: '⭐ शाही स्नान' },
      cultural: { en: '🎭 Cultural', hi: '🎭 सांस्कृतिक', mr: '🎭 सांस्कृतिक' },
      religious: { en: '🕉️ Religious', hi: '🕉️ धार्मिक', mr: '🕉️ धार्मिक' },
    };
    const typeLabel = typeLabels[cat][currentLang] || typeLabels[cat].en;
    const dateStr = String(r['Date'] || '');
    const dayNum = getSheetDay(dateStr);
    const yearNum = getSheetYear(dateStr) || '2027';
    const timeVal = parseSheetTime(r['Time']);
    const localizedContent = getLocalizedScheduleContent(r, currentLang);
    const eventTitle = localizedContent.title;
    const eventDescription = localizedContent.description;
    const location = localizedContent.location;
    const imageSource = String(r['Image'] || '').trim();
    const imageUrl = /^https?:\/\//i.test(imageSource) ? escapeScheduleHtml(imageSource) : '';
    return `
      <div class="event-card ${typeClass} reveal">
        <div class="event-card-inner">
          ${imageUrl ? `<img src="${imageUrl}" style="width:100%;height:140px;object-fit:cover;border-radius:8px;margin-bottom:10px;" onerror="this.style.display='none'">` : ''}
          <div style="display:flex;gap:12px;align-items:flex-start;">
            <div class="event-date-badge ${cat === 'shahi' ? 'shahi' : ''}">
              <span class="day">${escapeScheduleHtml(dayNum)}</span>
              <span class="month">${escapeScheduleHtml(getShortMonth(dateStr))}</span>
              <span class="year">${escapeScheduleHtml(yearNum)}</span>
            </div>
            <div style="flex:1;">
              <div class="event-title">${escapeScheduleHtml(eventTitle)}</div>
              <div class="event-desc">${escapeScheduleHtml(eventDescription)}</div>
              <div class="event-meta">
                ${location ? `<span><i class="fa-solid fa-location-dot"></i> ${escapeScheduleHtml(location)}</span>` : ''}
                ${timeVal ? `<span><i class="fa-solid fa-clock"></i> ${escapeScheduleHtml(timeVal)}</span>` : ''}
              </div>
            </div>
          </div>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <span style="font-size:10px;font-weight:700;padding:3px 10px;border-radius:12px;
                         background:${cat==='shahi'?'rgba(255,215,0,0.15)':cat==='cultural'?'rgba(123,31,162,0.12)':'rgba(21,101,192,0.12)'};
                         color:${cat==='shahi'?'#e65100':cat==='cultural'?'#6a1b9a':'#1565c0'};">
              ${typeLabel}
            </span>
            <a href="${makeSheetCalendarUrl(r)}" onclick="return ksCalClick(this)" data-sheet-cal="1" class="btn btn-outline btn-sm" style="padding:4px 12px;font-size:11px;" target="_blank" rel="noopener">
              <i class="fa-solid fa-calendar-plus"></i>
              <span data-t="add_to_calendar">${t('add_to_calendar')}</span>
            </a>
          </div>
        </div>
      </div>
    `;
  }).join('');
  if (typeof applyTranslations === 'function') applyTranslations();
  if (currentLang === 'hi' || currentLang === 'mr') ensureScheduleTranslations(filtered, currentLang);
}

function makeSheetCalendarUrl(r) {
  const normalizedDate = getSheetIsoDate(r['Date']) || String(r['Date'] || '').split('T')[0];
  const dateStr = normalizedDate.replace(/-/g, '');
  const year    = getSheetYear(r['Date']) || '2027';
  const localizedContent = getLocalizedScheduleContent(r, currentLang);
  const title   = encodeURIComponent((localizedContent.title || '') + ' — Kumbh Nashik ' + year);
  const details = encodeURIComponent(localizedContent.description || '');
  const loc     = encodeURIComponent(localizedContent.location || '');
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dateStr}/${dateStr}&details=${details}&location=${loc}`;
}

function fetchAndRenderSchedule() {
  const container = document.getElementById('events-container');
  if (!container) return;
  container.innerHTML = '<div style="text-align:center;padding:40px;color:#FF6F00;">📅 ' + t('loading') + '</div>';
  cachedFetch(GAS_URL + '?sheet=Schedule')
    .then(r => r.text())
    .then(text => {
      let rows;
      try { rows = JSON.parse(text); } catch(e) { throw new Error('JSON parse error'); }
      if (!Array.isArray(rows) || rows.length === 0) {
        container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--light-brown);">' + t('no_events') + '</div>';
        return;
      }
      window._scheduleCache = rows;
      renderSheetSchedule(rows);
    })
    .catch(() => {
      container.innerHTML =
        '<div style="text-align:center;padding:40px;">' +
        '<i class="fa-solid fa-triangle-exclamation" style="font-size:28px;color:#b71c1c;"></i>' +
        '<p style="margin-top:10px;font-size:13px;color:#b71c1c;">Could not load schedule. Please check your connection.</p>' +
        '<button onclick="fetchAndRenderSchedule()" style="margin-top:12px;padding:8px 20px;background:var(--saffron);color:#fff;border:none;border-radius:20px;font-size:13px;cursor:pointer;">Retry</button>' +
        '</div>';
    });
}

function makeCalendarUrl(ev) {
  const dateStr = ev.date.replace(/-/g, '');
  const title = encodeURIComponent(ev.title_en + ' — Kumbh Nashik 2027');
  const details = encodeURIComponent(ev.significance_en || '');
  const loc = encodeURIComponent(ev.location);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dateStr}/${dateStr}&details=${details}&location=${loc}`;
}

function initSchedule() {
  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeScheduleFilter = chip.dataset.filter;
      if (window._scheduleCache && window._scheduleCache.length > 0) {
        renderSheetSchedule(window._scheduleCache);
      } else {
        fetchAndRenderSchedule();
      }
    });
  });
  fetchAndRenderSchedule();
}

/* ── HOME PAGE — Shahi Snan live section ─────────────── */
var _homeShahiLoaded = false;

function loadHomeShahiSnan() {
  if (_homeShahiLoaded) return; // only fetch once per session
  var container = document.getElementById('home-shahi-snan-list');
  if (!container) return;
  cachedFetch(GAS_URL + '?sheet=Schedule')
    .then(function(r) { return r.text(); })
    .then(function(text) {
      var data;
      try { data = JSON.parse(text); } catch(e) { throw new Error('parse'); }
      var shahiEvents = (Array.isArray(data) ? data : []).filter(function(item) {
        return normalizeCat(item['Category']) === 'shahi';
      });
      window._homeShahiEvents = shahiEvents;
      renderHomeShahiSnan(shahiEvents);
      _homeShahiLoaded = true;
    })
    .catch(function() {
      var container = document.getElementById('home-shahi-snan-list');
      if (container) container.innerHTML =
        '<div style="text-align:center;padding:16px;font-size:12px;color:var(--light-brown);">Could not load events.</div>';
    });
}

var _shaihiGradients = [
  'linear-gradient(135deg,var(--gold),#ff8f00)',
  'linear-gradient(135deg,var(--saffron),var(--deep-orange))',
  'linear-gradient(135deg,var(--dark-brown),var(--light-brown))'
];

function renderHomeShahiSnan(events) {
  var container = document.getElementById('home-shahi-snan-list');
  if (!container) return;
  if (!events.length) {
    container.innerHTML = '<div style="text-align:center;padding:16px;font-size:12px;color:var(--light-brown);">No Shahi Snan events found.</div>';
    return;
  }
  container.innerHTML = events.map(function(item, i) {
    var localizedContent = getLocalizedScheduleContent(item, currentLang);
    var dateStr  = String(item['Date'] || '');
    var day      = getSheetDay(dateStr);
    var month    = getShortMonth(dateStr);
    var parts    = parseSheetDateParts(dateStr);
    var year     = parts ? parts.year : '2027';
    var gradient = _shaihiGradients[i % _shaihiGradients.length];
    return (
      '<div class="card nav-link" style="padding:14px;display:flex;align-items:center;gap:12px;cursor:pointer;" data-nav="schedule">' +
        '<div style="width:50px;height:50px;background:' + gradient + ';border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0;">⭐</div>' +
        '<div>' +
        '<div style="font-weight:700;color:var(--dark-brown);font-size:14px;">' + escapeScheduleHtml(localizedContent.title) + '</div>' +
          '<div style="font-size:12px;color:var(--saffron);font-weight:600;">' + escapeScheduleHtml(day) + ' ' + escapeScheduleHtml(month) + ' ' + escapeScheduleHtml(year) + '</div>' +
          '<div style="font-size:11px;color:var(--light-brown);">' + escapeScheduleHtml(localizedContent.location) + '</div>' +
        '</div>' +
        '<i class="fa-solid fa-chevron-right" style="margin-left:auto;color:var(--light-brown);"></i>' +
      '</div>'
    );
  }).join('');
  // re-attach nav-link click handlers
  container.querySelectorAll('.nav-link[data-nav]').forEach(function(el) {
    el.addEventListener('click', function() { navigateTo(el.dataset.nav); });
  });
  if (currentLang === 'hi' || currentLang === 'mr') ensureScheduleTranslations(events, currentLang);
}

/* ── STAY PAGE ──────────────────────────────────────────
   Real data only. No hardcoded fallback.
   Root bug fixed: GAS returns Phone as a NUMBER — always
   coerce to String before calling .replace() on it.
   ───────────────────────────────────────────────────── */
var activeStayFilter = 'all';
window._stayCache = null;

/* Stay listings switch: set to true when real hotel listings are ready */
var KS_STAY_LISTINGS_ON = true;
function ksRenderStayComingSoon() {
  var chip = document.querySelector('.stay-filter-chip');
  var cont = document.getElementById('stay-container');
  if (!cont) return;
  if (chip && chip.parentElement && !chip.parentElement.contains(cont)) chip.parentElement.style.display = 'none';
  var info = document.querySelector('[data-t="stay_sponsored_info"]');
  if (info && info.parentElement && !info.parentElement.contains(cont)) info.parentElement.style.display = 'none';
  cont.innerHTML =
    '<div style="text-align:center;padding:28px 16px;margin-top:12px;border:1px solid rgba(128,128,128,0.25);border-radius:16px;">' +
      '<div style="font-size:42px;">🏨</div>' +
      '<h2 style="margin:10px 0 6px;font-size:20px;color:var(--saffron);">' + t('stay_soon_title') + '</h2>' +
      '<p style="margin:0 0 18px;font-size:14px;line-height:1.5;">' + t('stay_soon_text') + '</p>' +
      '<h3 style="margin:0 0 4px;font-size:16px;">' + t('stay_owner_title') + '</h3>' +
      '<p style="margin:0 0 14px;font-size:14px;">' + t('stay_owner_text') + '</p>' +
      '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">' +
        '<a href="https://wa.me/918830266546" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">' +
          '<i class="fa-brands fa-whatsapp"></i> ' + t('stay_owner_wa') +
        '</a>' +
        '<a href="mailto:kumbhsathi@gmail.com" class="btn btn-primary btn-sm">' +
          '<i class="fa-solid fa-envelope"></i> ' + t('stay_owner_email') +
        '</a>' +
      '</div>' +
    '</div>';
}

var activeStayPrice = 'all';
function ksStayApproved(r) {
  var v = r['Approved'];
  return v === true || String(v == null ? '' : v).trim().toUpperCase() === 'TRUE';
}
function ksStayPhotoUrl(u) {
  u = String(u || '').trim();
  var m = u.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
  if (m) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1000';
  return /^https:\/\//i.test(u) ? u : '';
}
function ksStayPhotos(r) {
  var list = String(r['Photos'] || '').split(',').map(ksStayPhotoUrl).filter(Boolean);
  if (!list.length) { var one = ksStayPhotoUrl(r['Image']); if (one) list = [one]; }
  return list;
}
function ksStayPriceNum(p) {
  var n = parseInt(String(p || '').replace(/[^0-9]/g, ''), 10);
  return isNaN(n) ? null : n;
}
function ksStayPriceInit() {
  document.querySelectorAll('.stay-price-chip').forEach(function(chip) {
    chip.addEventListener('click', function() {
      document.querySelectorAll('.stay-price-chip').forEach(function(c) { c.classList.remove('active'); });
      chip.classList.add('active');
      activeStayPrice = chip.dataset.price;
      renderStay(window._stayCache || null);
    });
  });
}
function ksStayFind(id) {
  return (window._stayCache || []).filter(function(x) { return x.id === id; })[0];
}
function ksStayClose() {
  var o = document.getElementById('ks-stay-pop');
  if (o) o.remove();
  document.body.style.overflow = '';
}
function ksStayCount(el) {
  var c = document.getElementById('ks-stay-count');
  if (!c || !el.clientWidth) return;
  c.textContent = (Math.round(el.scrollLeft / el.clientWidth) + 1) + '/' + el.children.length;
}
function ksStayDirections(id) {
  var s = ksStayFind(id);
  if (!s || isNaN(s.lat) || isNaN(s.lng)) return;
  if (window.KumbhNative && KumbhNative.openMap) {
    KumbhNative.openMap(s.lat, s.lng, s.name);
  } else {
    window.open('https://www.google.com/maps/search/?api=1&query=' + s.lat + ',' + s.lng, '_blank');
  }
}
function ksStayOpen(id) {
  var s = ksStayFind(id);
  if (!s) return;
  ksStayClose();
  var lang = currentLang || 'en';
  var name = s['name_' + lang] || s.name;
  var type = s['type_' + lang] || s.type;
  var address = s['address_' + lang] || s.address;
  var desc = s['description_' + lang] || s.description_en || '';
  var digits = String(s.phone == null ? '' : s.phone).replace(/[^0-9]/g, '');
  if (digits.length === 10) digits = '91' + digits;
  var hasPhone = digits.length >= 11;
  var gallery = s.photos.length
    ? '<div style="position:relative;">' +
        '<div onscroll="ksStayCount(this)" style="display:flex;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;">' +
          s.photos.map(function(p) {
            return '<img src="' + ksEsc(p) + '" alt="" loading="lazy" style="flex:0 0 100%;scroll-snap-align:start;height:230px;object-fit:cover;background:#ccc;">';
          }).join('') +
        '</div>' +
        (s.photos.length > 1 ? '<span id="ks-stay-count" style="position:absolute;bottom:8px;right:10px;background:rgba(0,0,0,0.6);color:#fff;font-size:12px;padding:2px 10px;border-radius:12px;">1/' + s.photos.length + '</span>' : '') +
      '</div>'
    : '<div style="height:140px;display:flex;align-items:center;justify-content:center;font-size:48px;background:rgba(128,128,128,0.15);">🏨</div>';
  var facilities = s.facilities.length
    ? '<div style="margin:12px 0 4px;font-weight:600;font-size:14px;">' + t('stay_facilities') + '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
        s.facilities.map(function(f) {
          return '<span style="font-size:12px;padding:4px 10px;border-radius:12px;border:1px solid rgba(128,128,128,0.35);">' + ksEsc(f) + '</span>';
        }).join('') +
      '</div>'
    : '';
  var buttons = '';
  if (!isNaN(s.lat) && !isNaN(s.lng)) {
    buttons += '<button onclick="ksStayDirections(\'' + s.id + '\')" class="btn btn-primary btn-sm"><i class="fa-solid fa-location-arrow"></i> ' + t('stay_directions') + '</button>';
  }
  if (hasPhone) {
    buttons += '<a href="tel:+' + digits + '" class="btn btn-primary btn-sm"><i class="fa-solid fa-phone"></i> ' + t('stay_call') + '</a>' +
      '<a href="https://wa.me/' + digits + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a>';
  }
  var o = document.createElement('div');
  o.id = 'ks-stay-pop';
  o.setAttribute('style', 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,0.6);display:flex;align-items:flex-end;justify-content:center;');
  o.onclick = function(ev) { if (ev.target === o) ksStayClose(); };
  o.innerHTML =
    '<div style="position:relative;width:100%;max-width:520px;max-height:92vh;overflow-y:auto;background:var(--card-bg);border-radius:18px 18px 0 0;">' +
      '<button onclick="ksStayClose()" aria-label="' + t('stay_close') + '" style="position:absolute;top:8px;left:8px;z-index:2;width:34px;height:34px;border:none;border-radius:50%;background:rgba(0,0,0,0.6);color:#fff;font-size:18px;cursor:pointer;">✕</button>' +
      gallery +
      '<div style="padding:14px 16px 20px;">' +
        '<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">' +
          '<div style="font-size:19px;font-weight:700;">' + ksEsc(name) + '</div>' +
          '<div style="text-align:right;font-weight:700;color:var(--saffron);white-space:nowrap;">' + ksEsc(s.price) +
            '<div style="font-size:10px;font-weight:400;">' + t('per_night') + '</div></div>' +
        '</div>' +
        '<div style="font-size:13px;margin-top:4px;">' + ksEsc(type) + (s.verified ? ' &nbsp;<span style="color:#2e7d32;font-weight:600;">✔ ' + t('stay_verified') + '</span>' : '') + '</div>' +
        (address ? '<div style="font-size:13px;margin-top:6px;"><i class="fa-solid fa-map-marker-alt"></i> ' + ksEsc(address) + '</div>' : '') +
        (desc ? '<p style="font-size:13px;line-height:1.6;margin:12px 0 0;">' + ksEsc(desc) + '</p>' : '') +
        facilities +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;">' + buttons + '</div>' +
        '<p style="font-size:11px;margin:14px 0 0;opacity:0.75;">' + t('stay_contact_note') + '</p>' +
      '</div>' +
    '</div>';
  document.body.appendChild(o);
  document.body.style.overflow = 'hidden';
}

function _stayPhoneStr(raw) {
  /* GAS may send Phone as number or string — always return a string */
  return String(raw == null ? '' : raw).replace(/[^0-9+]/g, '');
}

function _stayCategoryFromType(typeStr) {
  var v = String(typeStr || '').toLowerCase().trim();
  if (!v) return 'hotel';
  if (v === 'dharamshala') return 'dharam';
  return v; /* hotel / budget / camping unchanged */
}

function _stayCard(s) {
  var lang = currentLang || 'en';
  var name = s['name_' + lang] || s.name || '';
  var type = s['type_' + lang] || s.type || '';
  var price = String(s.price || '');
  if (price && price.indexOf('₹') === -1) price = '₹' + price;
  var badges = '';
  if (s.verified) {
    badges += '<span class="listing-sponsored-badge" style="background:#2e7d32;color:#fff;">✔ ' + t('stay_verified') + '</span>';
  }
  if (s.sponsored) {
    badges += '<span class="listing-sponsored-badge"><i class="fa-solid fa-star"></i> ' + t('sponsored_tag') + '</span>';
  }
  var photo = s.image
    ? '<img src="' + ksEsc(s.image) + '" alt="' + ksEsc(name) + '" loading="lazy" onerror="this.style.display=\'none\'">'
    : '<div style="height:100%;display:flex;align-items:center;justify-content:center;font-size:44px;">🏨</div>';
  return (
    '<div class="listing-card' + (s.sponsored ? ' sponsored' : '') + ' reveal" style="cursor:pointer;" onclick="ksStayOpen(\'' + s.id + '\')">' +
      '<div class="stay-card-image">' + photo +
        '<div class="stay-card-overlay"></div>' +
        (badges ? '<div class="stay-badges">' + badges + '</div>' : '') +
      '</div>' +
      '<div class="listing-card-header">' +
        '<div>' +
          '<div class="listing-name">' + ksEsc(name) + '</div>' +
          '<div class="listing-meta"><span><i class="fa-solid fa-hotel"></i> ' + ksEsc(type) + '</span></div>' +
        '</div>' +
        '<div class="listing-price">' + ksEsc(price) +
          '<br><span style="font-size:10px;color:var(--light-brown);font-weight:400;">' + t('per_night') + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="listing-card-footer" style="justify-content:center;font-size:13px;font-weight:600;color:var(--saffron);">' +
        t('stay_view_details') + ' ›' +
      '</div>' +
    '</div>'
  );
}

function renderStay(staysArray) {
  if (!KS_STAY_LISTINGS_ON) { ksRenderStayComingSoon(); return; }
  var container = document.getElementById('stay-container');
  if (!container) return;

  var source = staysArray || window._stayCache || [];

  var filtered = (activeStayFilter === 'all')
    ? source.slice()
    : source.filter(function(s) { return s.category === activeStayFilter; });

  if (activeStayPrice !== 'all') {
    filtered = filtered.filter(function(s) {
      var n = ksStayPriceNum(s.price);
      if (n === null) return false;
      if (activeStayPrice === 'low') return n < 1000;
      if (activeStayPrice === 'mid') return n >= 1000 && n <= 3000;
      return n > 3000;
    });
  }
  filtered.sort(function(a, b) { return (b.sponsored ? 1 : 0) - (a.sponsored ? 1 : 0); });

  if (!filtered.length) {
    container.innerHTML =
      '<div style="text-align:center;padding:40px;color:var(--light-brown);">' +
      '<i class="fa-solid fa-bed" style="font-size:28px;opacity:0.4;"></i>' +
      '<p style="margin-top:10px;">' + t('no_results') + '</p></div>';
    return;
  }

  try {
    container.innerHTML = filtered.map(_stayCard).join('');
  } catch (e) {
    console.error('[KumbhSathi] renderStay error:', e);
    container.innerHTML =
      '<div style="text-align:center;padding:30px;color:#b71c1c;font-size:13px;">Render error: ' + e.message + '</div>';
    return;
  }

  if (typeof applyTranslations === 'function') applyTranslations();
}

function fetchAndRenderStay() {
  if (!KS_STAY_LISTINGS_ON) { ksRenderStayComingSoon(); return; }
  var container = document.getElementById('stay-container');
  if (!container) return;

  container.innerHTML =
    '<div style="text-align:center;padding:40px;color:var(--saffron);">' +
    '<i class="fa-solid fa-bed" style="font-size:28px;"></i>' +
    '<p style="margin-top:10px;font-size:13px;">Loading accommodations…</p></div>';

  cachedFetch(GAS_URL + '?sheet=Stay')
    .then(function(res) { return res.json(); })
    .then(function(rows) {
      console.log('[KumbhSathi Stay] GAS response:', rows); /* DEBUG — remove once confirmed */

      if (!Array.isArray(rows)) {
        /* GAS returned an error object */
        throw new Error('Not an array: ' + JSON.stringify(rows).slice(0, 120));
      }

      if (rows.length === 0) {
        container.innerHTML =
          '<div style="text-align:center;padding:40px;color:var(--light-brown);">' +
          '<i class="fa-solid fa-bed" style="font-size:28px;opacity:0.4;"></i>' +
          '<p style="margin-top:10px;">No accommodations available yet. Check back soon.</p></div>';
        return;
      }

      var stays = rows.filter(ksStayApproved).map(function(r, i) {
        return {
          id:          'stay-' + i,
          name:        String(r['Name']        || ''),
          name_hi:     String(r['Name_HI'] || r['Name_Hindi'] || ''),
          name_mr:     String(r['Name_MR'] || r['Name_Marathi'] || ''),
          type:        String(r['Type']        || '').trim(),
          type_hi:     String(r['Type_HI'] || r['Type_Hindi'] || ''),
          type_mr:     String(r['Type_MR'] || r['Type_Marathi'] || ''),
          category:    _stayCategoryFromType(r['Type']),
          address:     String(r['Address']     || ''),
          address_hi:  String(r['Address_HI'] || r['Address_Hindi'] || ''),
          address_mr:  String(r['Address_MR'] || r['Address_Marathi'] || ''),
          price:       String(r['Price']       || ''),
          phone:       r['Phone'],                 /* kept raw — _stayPhoneStr handles number/string */
          rating:      parseFloat(r['Rating'])  || 3.5,
          description: String(r['Description'] || ''),
          description_en: String(r['Description_EN'] || r['Description'] || ''),
          description_hi: String(r['Description_HI'] || r['Description_Hindi'] || ''),
          description_mr: String(r['Description_MR'] || r['Description_Marathi'] || ''),
          image:       (ksStayPhotos(r)[0] || ''),
          sponsored:   (r['Sponsored'] === true || r['Sponsored'] === 'TRUE' || r['Sponsored'] === 'true'),
          photos:      ksStayPhotos(r),
          facilities:  String(r['Facilities'] || '').split(',').map(function(x) { return x.trim(); }).filter(Boolean),
          verified:    (r['Verified'] === true || String(r['Verified']).toUpperCase() === 'TRUE'),
          lat:         parseFloat(r['Lat']),
          lng:         parseFloat(r['Lng']),
        };
      });

      window._stayCache = stays;
      renderStay(stays);
    })
    .catch(function(err) {
      /* Network/parse failure — show error message, NEVER leave spinner */
      console.error('[KumbhSathi Stay] fetch failed:', err);
      container.innerHTML =
        '<div style="text-align:center;padding:30px;color:#b71c1c;">' +
        '<i class="fa-solid fa-triangle-exclamation" style="font-size:28px;"></i>' +
        '<p style="margin-top:10px;font-size:12px;word-break:break-word;">' +
          'Error loading accommodations: ' + (err.message || err) +
        '</p>' +
        '<button onclick="fetchAndRenderStay()" ' +
          'style="margin-top:12px;padding:8px 20px;background:var(--saffron);color:#fff;' +
                 'border:none;border-radius:20px;font-size:13px;cursor:pointer;">' +
          'Try again' +
        '</button></div>';
    });
}

function initStay() {
  document.querySelectorAll('.stay-filter-chip').forEach(function(chip) {
    chip.addEventListener('click', function() {
      document.querySelectorAll('.stay-filter-chip').forEach(function(c) { c.classList.remove('active'); });
      chip.classList.add('active');
      activeStayFilter = chip.dataset.filter;
      renderStay(window._stayCache || null);
    });
  });
  ksStayPriceInit();
  fetchAndRenderStay();
}

/* ===== TRANSPORT PAGE ===== */
function initTransport() {
  renderTransport();
  document.querySelectorAll('.transport-mode-header').forEach(header => {
    header.addEventListener('click', () => {
      const body = header.nextElementSibling;
      const isOpen = body.classList.contains('open');
      document.querySelectorAll('.transport-mode-body').forEach(b => b.classList.remove('open'));
      document.querySelectorAll('.transport-mode-header').forEach(h => h.classList.remove('open'));
      if (!isOpen) {
        body.classList.add('open');
        header.classList.add('open');
      }
    });
  });
}

function renderTransport() {
  const localContainer = document.getElementById('local-transport-container');
  if (localContainer) {
    localContainer.innerHTML = TRANSPORT_DATA.local.map(item => `
      <div class="transport-route">
        <div class="transport-route-icon"><i class="fa-solid ${item.icon}"></i></div>
        <div class="transport-route-info">
          <h4>${item.mode}</h4>
          <p>${item.route}</p>
          <p><strong>${t('frequency')}:</strong> ${item.frequency}</p>
          <div class="route-tags">
            <span class="route-tag"><i class="fa-solid fa-tag"></i> ${item.cost}</span>
          </div>
        </div>
      </div>
    `).join('');
  }

  const trainContainer = document.getElementById('train-routes-container');
  if (trainContainer) {
    trainContainer.innerHTML = TRANSPORT_DATA.byTrain.map(r => `
      <div class="transport-route">
        <div class="transport-route-icon"><i class="fa-solid fa-train"></i></div>
        <div class="transport-route-info">
          <h4>${r.route}</h4>
          <p>${r['info_' + currentLang] || r.info}</p>
          <div class="route-tags">
            <span class="route-tag">⏱ ${r.duration}</span>
            <span class="route-tag">💰 ${r.cost}</span>
          </div>
        </div>
      </div>
    `).join('');
  }

  const busContainer = document.getElementById('bus-routes-container');
  if (busContainer) {
    busContainer.innerHTML = TRANSPORT_DATA.byBus.map(r => `
      <div class="transport-route">
        <div class="transport-route-icon"><i class="fa-solid fa-bus"></i></div>
        <div class="transport-route-info">
          <h4>${r.route}</h4>
          <p>${r['info_' + currentLang] || r.info}</p>
          <div class="route-tags">
            <span class="route-tag">⏱ ${r.duration}</span>
            <span class="route-tag">💰 ${r.cost}</span>
          </div>
        </div>
      </div>
    `).join('');
  }

  const airContainer = document.getElementById('air-routes-container');
  if (airContainer) {
    airContainer.innerHTML = TRANSPORT_DATA.byAir.map(r => `
      <div class="transport-route">
        <div class="transport-route-icon"><i class="fa-solid fa-plane"></i></div>
        <div class="transport-route-info">
          <h4>${r.airport}</h4>
          <p>${r['info_' + currentLang] || r.info}</p>
          ${r.dist ? `<div class="route-tags"><span class="route-tag">📍 ${r.dist}</span></div>` : ''}
        </div>
      </div>
    `).join('');
  }

  const roadContainer = document.getElementById('road-routes-container');
  if (roadContainer) {
    roadContainer.innerHTML = TRANSPORT_DATA.byRoad.map(r => `
      <div class="transport-route">
        <div class="transport-route-icon"><i class="fa-solid fa-car"></i></div>
        <div class="transport-route-info">
          <h4>${r.route}</h4>
          <p><strong>${r.highway}</strong></p>
          <p>${r['info_' + currentLang] || r.info}</p>
          <div class="route-tags">
            <span class="route-tag">⏱ ${r.duration}</span>
            <span class="route-tag">📍 ${r.dist}</span>
          </div>
        </div>
      </div>
    `).join('');
  }
}

/* ===== EMERGENCY PAGE ===== */
function initEmergency() {
  renderHospitals();
  renderFirstAid();
}

function renderHospitals() {
  const container = document.getElementById('hospitals-container');
  if (!container) return;
  container.innerHTML = HOSPITALS_DATA.map(h => `
    <div class="hospital-card">
      <div class="hospital-icon"><i class="fa-solid fa-hospital"></i></div>
      <div class="hospital-info">
        <div class="hospital-name">${h.name}</div>
        <div class="hospital-addr"><i class="fa-solid fa-location-dot"></i> ${h.addr}</div>
      </div>
      <a href="tel:${h.phone.replace(/[^0-9]/g,'')}" class="btn btn-primary btn-sm" style="flex-shrink:0;">
        <i class="fa-solid fa-phone"></i>
      </a>
    </div>
  `).join('');
}

function renderFirstAid() {
  const container = document.getElementById('first-aid-container');
  if (!container) return;
  const lang = currentLang || 'en';
  container.innerHTML = FIRST_AID_DATA.map((item, i) => `
    <div class="first-aid-item">
      <div class="first-aid-header" id="fa-header-${i}">
        <i class="fa-solid fa-kit-medical main-icon"></i>
        <h4>${item['title_' + lang] || item.title_en}</h4>
        <i class="fa-solid fa-chevron-down toggle"></i>
      </div>
      <div class="first-aid-body" id="fa-body-${i}">
        <ul>
          ${(item['tips_' + lang] || item.tips_en).map(tip => `<li>${tip}</li>`).join('')}
        </ul>
      </div>
    </div>
  `).join('');
  document.querySelectorAll('.first-aid-header').forEach(header => {
    header.addEventListener('click', () => {
      const body = header.nextElementSibling;
      const isOpen = body.classList.contains('open');
      document.querySelectorAll('.first-aid-body').forEach(b => b.classList.remove('open'));
      document.querySelectorAll('.first-aid-header').forEach(h => h.classList.remove('open'));
      if (!isOpen) {
        body.classList.add('open');
        header.classList.add('open');
      }
    });
  });
  if (typeof applyTranslations === 'function') applyTranslations();
}

function shareLocation() {
  if (!navigator.geolocation) {
    showToast('Geolocation not supported on this device.');
    return;
  }
  ksGetLocation(pos => {
    const url = `https://maps.google.com/?q=${pos.coords.latitude},${pos.coords.longitude}`;
    if (window.KumbhNative && typeof window.KumbhNative.openMap === 'function') {
      window.KumbhNative.openMap(pos.coords.latitude, pos.coords.longitude, 'My location');
    } else {
      window.open(url, '_blank');
    }
  });
}

/* ===== LOST & FOUND PAGE — handled by scripts/lostfound.js ===== */

/* ===== NEWS PAGE ===== */
let activeNewsCategory = 'all';

function renderNews(newsArray) {
  const container = document.getElementById('news-container');
  if (!container) return;
  const data = newsArray || window._newsCache || [];
  let filtered = data;
  if (activeNewsCategory !== 'all') {
    filtered = data.filter(n => n.category === activeNewsCategory);
  }
  if (!filtered.length) {
    container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--light-brown);">' + t('no_news') + '</div>';
    return;
  }
  const lang = currentLang;
  container.innerHTML = filtered.map(n => {
    const matchingStatic = NEWS_DATA.find(item => item.headline_en && item.headline_en === n.headline_en);
    const headline = n[`headline_${lang}`] || (matchingStatic && matchingStatic[`headline_${lang}`]) ||
      (lang === 'en' ? n.headline_en || n.title || '' : t('translation_unavailable'));
    const short = n[`short_${lang}`] || (matchingStatic && matchingStatic[`short_${lang}`]) ||
      (lang === 'en' ? n.short_en || n.description || '' : t('translation_unavailable'));
    const catColors = { announce:'#FF6F00', vip:'#6a1b9a', weather:'#1565c0', traffic:'#e65100' };
    const catLabels = {
      announce: { en: '📢 Announcement', hi: '📢 घोषणा', mr: '📢 घोषणा' },
      vip: { en: '⭐ VIP', hi: '⭐ विशिष्ट अतिथि', mr: '⭐ मान्यवर' },
      weather: { en: '🌧 Weather', hi: '🌧 मौसम', mr: '🌧 हवामान' },
      traffic: { en: '🚗 Traffic', hi: '🚗 यातायात', mr: '🚗 वाहतूक' },
    };

    return `
      <div class="news-card reveal" onclick="toggleNewsCard(this)">
        ${n.image ? `
        <div class="news-card-image">
          <img src="${n.image}" alt="${headline}" loading="lazy" onerror="this.style.display='none'">
          <span class="news-card-category" style="background:${catColors[n.category]||'#FF6F00'};">
            ${(catLabels[n.category] && (catLabels[n.category][lang] || catLabels[n.category].en)) || n.category}
          </span>
        </div>` : ''}
        <div class="news-card-content">
          <div class="news-card-title">${headline}</div>
          <div class="news-card-date"><i class="fa-solid fa-calendar-days"></i> ${n.date || ''}</div>
          <div class="news-card-desc">${short}</div>
          <div class="news-card-expanded">${n[`full_${lang}`] || short}</div>
          <button class="btn btn-outline btn-sm" style="margin-top:8px;font-size:11px;" onclick="event.stopPropagation();toggleNewsCard(this.closest('.news-card'))">
            <i class="fa-solid fa-chevron-down"></i>
            <span class="read-more-label" data-t="read_more">${t('read_more')}</span>
          </button>
        </div>
      </div>
    `;
  }).join('');
  if (typeof applyTranslations === 'function') applyTranslations();
}

function toggleNewsCard(card) {
  const expanded = card.querySelector('.news-card-expanded');
  const label    = card.querySelector('.read-more-label');
  const isOpen   = expanded.classList.contains('open');
  expanded.classList.toggle('open');
  if (label) label.textContent = isOpen ? t('read_more') : t('read_less');
}

function fetchAndRenderNews() {
  const container = document.getElementById('news-container');
  if (!container) return;
  container.innerHTML = '<div style="text-align:center;padding:40px;color:#FF6F00;">📰 ' + t('loading') + '</div>';
  cachedFetch(GAS_URL + '?sheet=News')
    .then(r => r.json())
    .then(rows => {
      if (!rows || rows.length === 0) {
        renderNews(NEWS_DATA);
        return;
      }
      const news = rows.map((r, i) => ({
        id: 'n' + i,
        category: (r['Category'] || 'announce').toLowerCase(),
        headline_en: r['Headline_EN'] || '',
        headline_hi: r['Headline_HI'] || '',
        headline_mr: r['Headline_MR'] || '',
        short_en: r['Short_EN'] || '',
        short_hi: r['Short_HI'] || '',
        short_mr: r['Short_MR'] || '',
        full_en: r['Short_EN'] || '',
        full_hi: r['Full_HI'] || r['Short_HI'] || '',
        full_mr: r['Full_MR'] || r['Short_MR'] || '',
        date: r['Date'] || '',
        image: r['Image'] || ''
      }));
      window._newsCache = news;
      renderNews(news);
    })
    .catch(() => {
      renderNews(NEWS_DATA);
    });
}

/* ===== SPECIAL THANKS (home card, from the Thanks tab) ===== */
window._thCache = null;
function renderThanks(x) {
  var c = document.getElementById('home-thanks');
  if (!c) return;
  x = x || window._thCache;
  if (!x) { c.innerHTML = ''; return; }
  var lang = currentLang || 'en';
  var msg = x['m_' + lang] || x.m_en;
  var photo = x.photo
    ? '<img src="' + ksEsc(x.photo) + '" alt="" style="width:84px;height:84px;border-radius:50%;object-fit:cover;border:3px solid var(--gold);box-shadow:0 0 0 3px rgba(255,193,7,0.35),0 4px 14px rgba(0,0,0,0.25);">'
    : '';
  var btn = x.link
    ? '<a href="' + ksEsc(x.link) + '" target="_blank" rel="noopener" style="display:inline-block;margin-top:12px;padding:9px 18px;border-radius:22px;background:linear-gradient(45deg,#f09433,#dc2743,#bc1888);color:#fff;font-size:13px;font-weight:600;text-decoration:none;"><i class="fa-brands fa-instagram"></i> ' + t('thanks_follow') + '</a>'
    : '';
  c.innerHTML = '<div style="margin:14px 16px 4px;padding:18px 16px;text-align:center;border-radius:18px;border:1.5px solid rgba(255,193,7,0.6);background:linear-gradient(135deg,rgba(255,153,0,0.16),rgba(255,215,0,0.22));">' +
    '<div style="font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:var(--saffron);font-weight:700;margin-bottom:12px;">' + t('thanks_title') + '</div>' +
    photo +
    '<div style="font-size:18px;font-weight:700;margin-top:10px;">' + ksEsc(x.name) + '</div>' +
    (x.handle ? '<div style="font-size:13px;color:var(--saffron);font-weight:600;">' + ksEsc(x.handle) + '</div>' : '') +
    (x.role ? '<div style="font-size:12px;color:var(--light-brown);margin-top:2px;">' + ksEsc(x.role) + '</div>' : '') +
    '<p style="font-size:13px;line-height:1.6;margin:12px 4px 0;">' + ksEsc(msg) + '</p>' +
    btn + '</div>';
}
function initThanks() {
  cachedFetch(GAS_URL + '?sheet=Thanks')
    .then(function(r) { return r.json(); })
    .then(function(rows) {
      var list = (Array.isArray(rows) ? rows : []).filter(function(r) {
        var v = r['Approved'];
        return (v === true || String(v).trim().toUpperCase() === 'TRUE') &&
          String(r['Name'] || '').trim() && String(r['Message_EN'] || '').trim();
      });
      if (!list.length) { window._thCache = null; renderThanks(null); return; }
      var r = list[list.length - 1];
      var link = String(r['Link'] || '').trim();
      window._thCache = {
        name: String(r['Name']).trim(),
        handle: String(r['Handle'] || '').trim(),
        link: /^https:\/\//i.test(link) ? link : '',
        role: String(r['Role'] || '').trim(),
        photo: ksStayPhotoUrl(r['Photo']),
        m_en: String(r['Message_EN']).trim(),
        m_hi: String(r['Message_HI'] || '').trim(),
        m_mr: String(r['Message_MR'] || '').trim()
      };
      renderThanks(window._thCache);
    })
    .catch(function() {});
}

/* ===== SPECIAL THANKS: home banner + full page ===== */
window._thList = [];
function ksThanksGo() {
  if (typeof navigateTo === 'function') navigateTo('thanks');
  else location.hash = 'thanks';
}
function ksThanksCard(x) {
  var lang = currentLang || 'en';
  var msg = x['m_' + lang] || x.m_en;
  var photo = x.photo
    ? '<img src="' + ksEsc(x.photo) + '" alt="" loading="lazy" style="width:84px;height:84px;border-radius:50%;object-fit:cover;border:3px solid var(--gold);box-shadow:0 0 0 3px rgba(255,193,7,0.35),0 4px 14px rgba(0,0,0,0.25);">'
    : '';
  var btn = x.link
    ? '<a href="' + ksEsc(x.link) + '" target="_blank" rel="noopener" style="display:inline-block;margin-top:12px;padding:9px 18px;border-radius:22px;background:linear-gradient(45deg,#f09433,#dc2743,#bc1888);color:#fff;font-size:13px;font-weight:600;text-decoration:none;"><i class="fa-brands fa-instagram"></i> ' + t('thanks_follow') + '</a>'
    : '';
  return '<div style="margin:0 0 14px;padding:18px 16px;text-align:center;border-radius:18px;border:1.5px solid rgba(255,193,7,0.6);background:linear-gradient(135deg,rgba(255,153,0,0.16),rgba(255,215,0,0.22));">' +
    photo +
    '<div style="font-size:18px;font-weight:700;margin-top:10px;">' + ksEsc(x.name) + '</div>' +
    (x.handle ? '<div style="font-size:13px;color:var(--saffron);font-weight:600;">' + ksEsc(x.handle) + '</div>' : '') +
    (x.role ? '<div style="font-size:12px;color:var(--light-brown);margin-top:2px;">' + ksEsc(x.role) + '</div>' : '') +
    '<p style="font-size:13px;line-height:1.6;margin:12px 4px 0;">' + ksEsc(msg) + '</p>' +
    btn + '</div>';
}
function ksThanksRender() {
  var list = window._thList || [];
  var b = document.getElementById('home-thanks');
  if (b) {
    if (!list.length) { b.innerHTML = ''; }
    else {
      var faces = list.filter(function(x) { return x.photo; }).slice(0, 3).map(function(x, i) {
        return '<img src="' + ksEsc(x.photo) + '" alt="" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid #fff;' + (i ? 'margin-left:-10px;' : '') + '">';
      }).join('');
      b.innerHTML = '<div onclick="ksThanksGo()" style="margin:14px 16px 4px;padding:10px 14px;display:flex;align-items:center;gap:12px;cursor:pointer;border-radius:16px;border:1.5px solid rgba(255,193,7,0.6);background:linear-gradient(90deg,rgba(255,153,0,0.2),rgba(255,215,0,0.28));">' +
        (faces ? '<div style="display:flex;">' + faces + '</div>' : '') +
        '<div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:15px;">' + t('thanks_title') + '</div>' +
        '<div style="font-size:12px;color:var(--light-brown);">' + t('thanks_sub') + '</div></div>' +
        '<div style="font-size:24px;color:var(--saffron);line-height:1;">›</div></div>';
    }
  }
  var p = document.getElementById('thanks-container');
  if (p) {
    p.innerHTML = list.length
      ? list.map(ksThanksCard).join('')
      : '<div style="text-align:center;padding:40px;color:var(--light-brown);">' + t('thanks_empty') + '</div>';
  }
}
function ksThanksInit() {
  cachedFetch(GAS_URL + '?sheet=Thanks')
    .then(function(r) { return r.json(); })
    .then(function(rows) {
      var list = (Array.isArray(rows) ? rows : []).filter(function(r) {
        var v = r['Approved'];
        return (v === true || String(v).trim().toUpperCase() === 'TRUE') &&
          String(r['Name'] || '').trim() && String(r['Message_EN'] || '').trim();
      }).map(function(r) {
        var link = String(r['Link'] || '').trim();
        return {
          name: String(r['Name']).trim(),
          handle: String(r['Handle'] || '').trim(),
          link: /^https:\/\//i.test(link) ? link : '',
          role: String(r['Role'] || '').trim(),
          photo: ksStayPhotoUrl(r['Photo']),
          m_en: String(r['Message_EN']).trim(),
          m_hi: String(r['Message_HI'] || '').trim(),
          m_mr: String(r['Message_MR'] || '').trim()
        };
      }).reverse();
      window._thList = list;
      ksThanksRender();
    })
    .catch(function() {});
}

/* ===== RESTAURANTS ===== */
var KS_RESTAURANTS_ON = true;
window._restList = [];
var activeRestFilter = 'all';
function ksRestMatch(r, f) {
  if (f === 'all') return true;
  var t = String(r.type).toLowerCase();
  if (f === 'veg') return /veg/.test(t.replace(/non-?\s*veg/g, ''));
  if (f === 'nonveg') return /non-?\s*veg/.test(t);
  if (f === 'jain') return /jain/.test(t);
  if (f === 'snacks') return /snack|chai|tea/.test(t);
  return true;
}
function ksRestCard(r) {
  var price = String(r.price || '');
  if (price && price.indexOf('₹') === -1) price = '₹' + price;
  var badges = '';
  if (r.verified) badges += '<span class="listing-sponsored-badge" style="background:#2e7d32;color:#fff;">✔ ' + t('stay_verified') + '</span>';
  if (r.sponsored) badges += '<span class="listing-sponsored-badge"><i class="fa-solid fa-star"></i> ' + t('sponsored_tag') + '</span>';
  var photo = r.image
    ? '<img src="' + ksEsc(r.image) + '" alt="' + ksEsc(r.name) + '" loading="lazy" onerror="this.style.display=\'none\'">'
    : '<div style="height:100%;display:flex;align-items:center;justify-content:center;font-size:44px;">🍽️</div>';
  return '<div class="listing-card' + (r.sponsored ? ' sponsored' : '') + '" style="cursor:pointer;" onclick="ksRestOpen(\'' + r.id + '\')">' +
    '<div class="stay-card-image">' + photo + '<div class="stay-card-overlay"></div>' +
      (badges ? '<div class="stay-badges">' + badges + '</div>' : '') + '</div>' +
    '<div class="listing-card-header"><div>' +
      '<div class="listing-name">' + ksEsc(r.name) + '</div>' +
      '<div class="listing-meta"><span><i class="fa-solid fa-utensils"></i> ' + ksEsc(r.type) + '</span></div>' +
      (r.hours ? '<div class="listing-meta"><span><i class="fa-regular fa-clock"></i> ' + ksEsc(r.hours) + '</span></div>' : '') +
    '</div>' +
    (price ? '<div class="listing-price">' + ksEsc(price) + '<br><span style="font-size:10px;color:var(--light-brown);font-weight:400;">' + t('rest_per_person') + '</span></div>' : '') +
    '</div>' +
    '<div class="listing-card-footer" style="justify-content:center;font-size:13px;font-weight:600;color:var(--saffron);">' + t('stay_view_details') + ' ›</div>' +
  '</div>';
}
function ksRestRender() {
  var c = document.getElementById('restaurants-container');
  if (!c) return;
  var all = window._restList || [];
  if (!all.length) {
    c.innerHTML = '<div style="text-align:center;padding:28px 16px;margin-top:12px;border:1px solid rgba(128,128,128,0.25);border-radius:16px;">' +
      '<div style="font-size:42px;">🍽️</div>' +
      '<h2 style="margin:10px 0 6px;font-size:20px;color:var(--saffron);">' + t('rest_empty') + '</h2>' +
      '<h3 style="margin:14px 0 4px;font-size:16px;">' + t('rest_owner_title') + '</h3>' +
      '<p style="margin:0 0 14px;font-size:14px;">' + t('rest_owner_text') + '</p>' +
      '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">' +
        '<a href="https://wa.me/918830266546" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm"><i class="fa-brands fa-whatsapp"></i> ' + t('stay_owner_wa') + '</a>' +
        '<a href="mailto:kumbhsathi@gmail.com" class="btn btn-primary btn-sm"><i class="fa-solid fa-envelope"></i> ' + t('stay_owner_email') + '</a>' +
      '</div></div>';
    return;
  }
  var list = all.filter(function(r) { return ksRestMatch(r, activeRestFilter); });
  c.innerHTML = list.length ? list.map(ksRestCard).join('')
    : '<div style="text-align:center;padding:40px;color:var(--light-brown);">' + t('no_results') + '</div>';
}
function ksRestDirections(id) {
  var s = (window._restList || []).filter(function(x) { return x.id === id; })[0];
  if (!s || isNaN(s.lat) || isNaN(s.lng)) return;
  if (window.KumbhNative && KumbhNative.openMap) KumbhNative.openMap(s.lat, s.lng, s.name);
  else window.open('https://www.google.com/maps/search/?api=1&query=' + s.lat + ',' + s.lng, '_blank');
}
function ksRestOpen(id) {
  var s = (window._restList || []).filter(function(x) { return x.id === id; })[0];
  if (!s) return;
  ksStayClose();
  var digits = String(s.phone == null ? '' : s.phone).replace(/[^0-9]/g, '');
  if (digits.length === 10) digits = '91' + digits;
  var hasPhone = digits.length >= 11;
  var price = String(s.price || '');
  if (price && price.indexOf('₹') === -1) price = '₹' + price;
  var gallery = s.photos.length
    ? '<div style="position:relative;"><div onscroll="ksStayCount(this)" style="display:flex;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;">' +
        s.photos.map(function(p) { return '<img src="' + ksEsc(p) + '" alt="" loading="lazy" style="flex:0 0 100%;scroll-snap-align:start;height:230px;object-fit:cover;background:#ccc;">'; }).join('') +
      '</div>' +
      (s.photos.length > 1 ? '<span id="ks-stay-count" style="position:absolute;bottom:8px;right:10px;background:rgba(0,0,0,0.6);color:#fff;font-size:12px;padding:2px 10px;border-radius:12px;">1/' + s.photos.length + '</span>' : '') +
      '</div>'
    : '<div style="height:140px;display:flex;align-items:center;justify-content:center;font-size:48px;background:rgba(128,128,128,0.15);">🍽️</div>';
  var buttons = '';
  if (!isNaN(s.lat) && !isNaN(s.lng)) buttons += '<button onclick="ksRestDirections(\'' + s.id + '\')" class="btn btn-primary btn-sm"><i class="fa-solid fa-location-arrow"></i> ' + t('stay_directions') + '</button>';
  if (hasPhone) buttons += '<a href="tel:+' + digits + '" class="btn btn-primary btn-sm"><i class="fa-solid fa-phone"></i> ' + t('stay_call') + '</a>' +
    '<a href="https://wa.me/' + digits + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a>';
  var o = document.createElement('div');
  o.id = 'ks-stay-pop';
  o.setAttribute('style', 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,0.6);display:flex;align-items:flex-end;justify-content:center;');
  o.onclick = function(ev) { if (ev.target === o) ksStayClose(); };
  o.innerHTML = '<div style="position:relative;width:100%;max-width:520px;max-height:92vh;overflow-y:auto;background:var(--card-bg);border-radius:18px 18px 0 0;">' +
    '<button onclick="ksStayClose()" aria-label="' + t('stay_close') + '" style="position:absolute;top:8px;left:8px;z-index:2;width:34px;height:34px;border:none;border-radius:50%;background:rgba(0,0,0,0.6);color:#fff;font-size:18px;cursor:pointer;">✕</button>' +
    gallery +
    '<div style="padding:14px 16px 20px;">' +
      '<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">' +
        '<div style="font-size:19px;font-weight:700;">' + ksEsc(s.name) + '</div>' +
        (price ? '<div style="text-align:right;font-weight:700;color:var(--saffron);white-space:nowrap;">' + ksEsc(price) + '<div style="font-size:10px;font-weight:400;">' + t('rest_per_person') + '</div></div>' : '') +
      '</div>' +
      '<div style="font-size:13px;margin-top:4px;">' + ksEsc(s.type) + (s.verified ? ' &nbsp;<span style="color:#2e7d32;font-weight:600;">✔ ' + t('stay_verified') + '</span>' : '') + '</div>' +
      (s.hours ? '<div style="font-size:13px;margin-top:6px;"><i class="fa-regular fa-clock"></i> ' + ksEsc(s.hours) + '</div>' : '') +
      (s.address ? '<div style="font-size:13px;margin-top:6px;"><i class="fa-solid fa-map-marker-alt"></i> ' + ksEsc(s.address) + '</div>' : '') +
      (s.desc ? '<p style="font-size:13px;line-height:1.6;margin:12px 0 0;">' + ksEsc(s.desc) + '</p>' : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;">' + buttons + '</div>' +
      '<p style="font-size:11px;margin:14px 0 0;opacity:0.75;">' + t('rest_contact_note') + '</p>' +
    '</div></div>';
  document.body.appendChild(o);
  document.body.style.overflow = 'hidden';
}
function ksRestInit() {
  var card = document.querySelector('[data-nav="restaurants"]');
  if (!KS_RESTAURANTS_ON) { if (card) card.style.display = 'none'; return; }
  document.querySelectorAll('.rest-chip').forEach(function(chip) {
    chip.addEventListener('click', function() {
      document.querySelectorAll('.rest-chip').forEach(function(c) { c.classList.remove('active'); });
      chip.classList.add('active');
      activeRestFilter = chip.dataset.f;
      ksRestRender();
    });
  });
  ksRestRender();
  cachedFetch(GAS_URL + '?sheet=Restaurants')
    .then(function(r) { return r.json(); })
    .then(function(rows) {
      var list = (Array.isArray(rows) ? rows : []).filter(function(r) {
        var v = r['Approved'];
        return (v === true || String(v).trim().toUpperCase() === 'TRUE') && String(r['Name'] || '').trim();
      }).map(function(r, i) {
        var photos = ksStayPhotos(r);
        return {
          id: 'rest-' + i,
          name: String(r['Name']).trim(),
          type: String(r['Type'] || '').trim(),
          address: String(r['Address'] || '').trim(),
          hours: String(r['Hours'] || '').trim(),
          price: String(r['Price'] || '').trim(),
          phone: r['Phone'],
          desc: String(r['Description'] || '').trim(),
          photos: photos,
          image: photos[0] || '',
          lat: parseFloat(r['Lat']),
          lng: parseFloat(r['Lng']),
          verified: (r['Verified'] === true || String(r['Verified']).toUpperCase() === 'TRUE'),
          sponsored: (r['Sponsored'] === true || String(r['Sponsored']).toUpperCase() === 'TRUE')
        };
      });
      list.sort(function(a, b) { return (b.sponsored ? 1 : 0) - (a.sponsored ? 1 : 0); });
      window._restList = list;
      ksRestRender();
    })
    .catch(function() {});
}

/* ===== NOTIFICATIONS BUTTON (only inside the Android app v9) ===== */
function ksNotifAvail() {
  return !!(window.KumbhNative && typeof KumbhNative.enableNotifications === 'function');
}
function ksNotifOn() {
  try { return localStorage.getItem('ks_notif') === '1' && KumbhNative.areNotificationsEnabled() === true; }
  catch (e) { return false; }
}
function ksNotifBtn() {
  if (!ksNotifAvail()) return '';
  if (ksNotifOn()) return '<div style="margin-top:10px;font-size:12px;font-weight:600;color:#2e7d32;">✔ ' + t('notif_done') + '</div>';
  return '<button onclick="ksNotifTap()" style="margin-top:10px;padding:8px 16px;border:none;border-radius:20px;background:var(--saffron);color:#fff;font-size:13px;font-weight:600;cursor:pointer;"><i class="fa-solid fa-bell"></i> ' + t('notif_btn') + '</button>' +
    '<div id="ks-notif-msg" style="margin-top:6px;font-size:12px;color:var(--light-brown);"></div>';
}
function ksNotifTap() {
  window.onKumbhNotificationsReady = function(ok) {
    if (ok) { try { localStorage.setItem('ks_notif', '1'); } catch (e) {} ksTipRender(); }
    else { var m = document.getElementById('ks-notif-msg'); if (m) m.textContent = t('notif_denied'); }
  };
  try { KumbhNative.enableNotifications(); } catch (e) {}
}

/* ===== DAILY TIP + OPENING STREAK ===== */
window._tipList = [];
window._ksStreakN = 0;
function ksDayNum() { return Math.floor((Date.now() + 19800000) / 86400000); }
function ksStreak() {
  var d = ksDayNum(), n = 1;
  try {
    var s = JSON.parse(localStorage.getItem('ks_streak') || '{}');
    if (s.last === d) n = s.n || 1;
    else if (s.last === d - 1) n = (s.n || 0) + 1;
    else n = 1;
    localStorage.setItem('ks_streak', JSON.stringify({ last: d, n: n }));
  } catch (e) {}
  return n;
}
function ksTipRender() {
  var c = document.getElementById('home-tip');
  if (!c) return;
  var l = window._tipList || [];
  if (!l.length) { c.innerHTML = ''; return; }
  var x = l[ksDayNum() % l.length];
  var txt = x['t_' + (currentLang || 'en')] || x.t_en;
  var n = window._ksStreakN;
  c.innerHTML = '<div style="margin:12px 16px 4px;padding:14px 14px 14px 16px;border-radius:18px;border:1px solid rgba(255,153,0,0.35);border-left:5px solid var(--saffron);background:linear-gradient(135deg,rgba(255,153,0,0.14),rgba(255,215,0,0.10));box-shadow:0 3px 12px rgba(0,0,0,0.10);">' +
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">' +
      '<span style="width:34px;height:34px;flex:0 0 34px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:15px;background:linear-gradient(135deg,var(--saffron),#ffc107);box-shadow:0 2px 6px rgba(255,111,0,0.4);"><i class="fa-solid fa-lightbulb"></i></span>' +
      '<span style="flex:1;font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:var(--saffron);font-weight:800;">' + t('tip_title') + '</span>' +
      (n > 1 ? '<span style="font-size:12px;font-weight:700;padding:3px 10px;border-radius:12px;background:rgba(255,87,34,0.16);color:#e64a19;">🔥 ' + n + ' ' + t('tip_streak') + '</span>' : '') +
    '</div>' +
    '<div style="font-size:14.5px;line-height:1.65;font-weight:500;">' + ksEsc(txt) + '</div>' + ksNotifBtn() + '</div>';
}
function ksTipInit() {
  window._ksStreakN = ksStreak();
  cachedFetch(GAS_URL + '?sheet=Tips')
    .then(function(r) { return r.json(); })
    .then(function(rows) {
      window._tipList = (Array.isArray(rows) ? rows : []).filter(function(r) {
        var v = r['Approved'];
        return (v === true || String(v).trim().toUpperCase() === 'TRUE') && String(r['Tip_EN'] || '').trim();
      }).map(function(r) {
        return {
          t_en: String(r['Tip_EN']).trim(),
          t_hi: String(r['Tip_HI'] || '').trim(),
          t_mr: String(r['Tip_MR'] || '').trim()
        };
      });
      ksTipRender();
    })
    .catch(function() {});
}

/* ===== EVENT HIGHLIGHTS (videos on YouTube) ===== */
function ksEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function ksYtId(url) {
  var m = String(url || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}
window._hlCache = null;
function renderHighlights(rows) {
  var c = document.getElementById('highlights-container');
  if (!c) return;
  var data = rows || window._hlCache || [];
  if (!data.length) {
    c.innerHTML = '<div style="text-align:center;padding:40px;color:var(--light-brown);">🎬 ' + t('hl_empty') + '</div>';
    return;
  }
  c.innerHTML = data.map(function(v) {
    var up = v.type === 'upcoming';
    var id = ksYtId(v.link);
    var thumb = id
      ? '<img src="https://img.youtube.com/vi/' + id + '/hqdefault.jpg" alt="" loading="lazy" style="width:100%;display:block;aspect-ratio:16/9;object-fit:cover;background:#000;">'
      : '<div style="aspect-ratio:16/9;display:flex;align-items:center;justify-content:center;font-size:40px;background:#222;">🎬</div>';
    var badgeColor = up ? '#2e7d32' : '#6d4c41';
    return '<div style="border:1px solid rgba(128,128,128,0.25);border-radius:14px;overflow:hidden;margin-bottom:14px;">' +
      '<div style="position:relative;">' + thumb +
        '<span style="position:absolute;top:8px;left:8px;background:' + badgeColor + ';color:#fff;font-size:12px;padding:3px 10px;border-radius:12px;">' +
          (up ? t('hl_upcoming') : t('hl_past')) + '</span>' +
      '</div>' +
      '<div style="padding:12px 14px;">' +
        '<div style="font-weight:600;font-size:15px;margin-bottom:4px;">' + ksEsc(v.title) + '</div>' +
        (v.date ? '<div style="font-size:12px;color:var(--light-brown);margin-bottom:6px;">📅 ' + ksEsc(v.date) + '</div>' : '') +
        (v.desc ? '<div style="font-size:13px;line-height:1.5;margin-bottom:10px;">' + ksEsc(v.desc) + '</div>' : '') +
        '<a href="' + ksEsc(v.link) + '" target="_blank" rel="noopener" class="btn btn-primary btn-sm">' +
          '<i class="fa-brands fa-youtube"></i> ' + t('hl_watch') +
        '</a>' +
      '</div>' +
    '</div>';
  }).join('');
}
function fetchAndRenderHighlights() {
  var c = document.getElementById('highlights-container');
  if (!c) return;
  c.innerHTML = '<div style="text-align:center;padding:40px;color:#FF6F00;">🎬 ' + t('loading') + '</div>';
  cachedFetch(GAS_URL + '?sheet=Highlights')
    .then(function(r) { return r.json(); })
    .then(function(rows) {
      var list = (Array.isArray(rows) ? rows : []).filter(function(r) {
        return String(r['Approved'] || '').toUpperCase() === 'TRUE' && /^https:\/\//i.test(String(r['YouTubeLink'] || ''));
      }).map(function(r) {
        return {
          title: r['Title'] || '',
          date: r['Date'] || '',
          type: String(r['Type'] || 'past').toLowerCase(),
          link: String(r['YouTubeLink'] || ''),
          desc: r['Description'] || ''
        };
      });
      list.sort(function(a, b) { return (a.type === 'upcoming' ? 0 : 1) - (b.type === 'upcoming' ? 0 : 1); });
      window._hlCache = list;
      renderHighlights(list);
    })
    .catch(function() {
      c.innerHTML = '<div style="text-align:center;padding:40px;color:var(--light-brown);">' + t('hl_empty') + '</div>';
    });
}
function initHighlights() { fetchAndRenderHighlights(); }

function initNews() {
  document.querySelectorAll('.news-filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.news-filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeNewsCategory = chip.dataset.cat;
      renderNews(window._newsCache || NEWS_DATA);
    });
  });
  fetchAndRenderNews();
}

/* ===== AKHARAS PAGE ===== */
function renderAkharas(akharaRows) {
  const container = document.getElementById('akharas-container');
  if (!container) return;
  const lang = currentLang || 'en';
  const source = akharaRows || window._akharaCache || AKHARAS_DATA;
  container.innerHTML = source.map(row => {
    const isSheet = Object.prototype.hasOwnProperty.call(row, 'Name');
    const nameValue = isSheet ? localizedSheetValue(row, 'Name', true) : '';
    const matchName = nameValue || row.name || row.name_en || '';
    const fallback = isSheet
      ? AKHARAS_DATA.find(item => item.name === matchName || item.name_en === matchName || item.name_mr === matchName)
      : row;
    const group = isSheet ? '—' : ((row.type || '').match(/\(([^)]+)\)$/) || [null, ''])[1];
    const types = {
      'Shaiva': { en: 'Shaiva', hi: 'शैव', mr: 'शैव' },
      'Shaiva Naga': { en: 'Shaiva Naga', hi: 'शैव — नागा', mr: 'शैव — नागा' },
      'Sikh': { en: 'Sikh', hi: 'सिख', mr: 'शीख' },
      'Vaishnava': { en: 'Vaishnava', hi: 'वैष्णव', mr: 'वैष्णव' },
      'Udaseen': { en: 'Udaseen', hi: 'उदासीन', mr: 'उदासीन' },
    };
    const type = isSheet
      ? localizedSheetValue(row, 'Type', true)
      : (types[group] && types[group][lang]) || row.type || '';
    const name = isSheet
      ? localizedSheetValue(row, 'Name', false) || (fallback && (fallback['name_' + lang] || (lang === 'hi' ? fallback.name : fallback.name_en))) || nameValue || t('translation_unavailable')
      : (row['name_' + lang] || (lang === 'hi' ? row.name : row.name_en));
    const description = isSheet
      ? localizedSheetValue(row, 'Description', false) || (fallback && (fallback['desc_' + lang] || (lang === 'hi' ? fallback.desc_hi : fallback.desc_en))) || t('translation_unavailable')
      : row['desc_' + lang] || (lang === 'hi' ? row.desc_hi : row.desc_en);
    const camp = isSheet
      ? localizedSheetValue(row, 'Location', true)
      : row['camp_' + lang] || row.camp || '';
    const deityNames = {
      'Lord Shiva (Kapila)': { hi: 'भगवान शिव (कपिल)', mr: 'भगवान शिव (कपिल)' },
      'Lord Dattatreya': { hi: 'भगवान दत्तात्रेय', mr: 'भगवान दत्तात्रेय' },
      'Lord Kartik': { hi: 'भगवान कार्तिकेय', mr: 'भगवान कार्तिकेय' },
      'Lord Ganesha': { hi: 'भगवान गणेश', mr: 'भगवान गणेश' },
      'Guru Granth Sahib': { hi: 'गुरु ग्रंथ साहिब', mr: 'गुरु ग्रंथ साहिब' },
      'Lord Vishnu': { hi: 'भगवान विष्णु', mr: 'भगवान विष्णू' },
      'Lord Ram & Shiva': { hi: 'भगवान राम और शिव', mr: 'भगवान राम आणि शिव' },
    };
    const deityRaw = isSheet ? localizedSheetValue(row, 'Deity', true) : row.deity;
    const deity = lang === 'en' ? deityRaw : (deityNames[deityRaw] && deityNames[deityRaw][lang]) || deityRaw;
    const established = isSheet
      ? localizedSheetValue(row, 'Founded', true)
      : row['est_' + lang] || row.est || '';
    const labels = {
      en: { camp: 'Camp', deity: 'Deity', established: 'Established' },
      hi: { camp: 'छावनी', deity: 'आराध्य देवता', established: 'स्थापना' },
      mr: { camp: 'छावणी', deity: 'आराध्य दैवत', established: 'स्थापना' },
    }[lang] || { camp: 'Camp', deity: 'Deity', established: 'Established' };
    const icon = isSheet ? '🕉️' : row.icon;
    return `
      <div class="akhara-card reveal">
        <div class="akhara-icon">${icon}</div>
        <div style="flex:1;">
          <div class="akhara-name">${name}</div>
          <div class="akhara-type">${type}</div>
          <div class="akhara-desc">${description}</div>
          <div class="akhara-location"><i class="fa-solid fa-location-dot"></i> ${labels.camp}: ${camp}</div>
          <div style="font-size:11px;color:var(--light-brown);margin-top:3px;">
            <i class="fa-solid fa-om"></i> ${labels.deity}: ${deity} &nbsp;|&nbsp; ${labels.established}: ${established}
          </div>
        </div>
      </div>
    `;
  }).join('');
  if (typeof applyTranslations === 'function') applyTranslations();
}

function fetchAndRenderAkharas() {
  const container = document.getElementById('akharas-container');
  if (!container) return;
  container.innerHTML = '<div style="text-align:center;padding:40px;color:#FF6F00;">🕉️ ' + t('loading') + '</div>';
  cachedFetch(GAS_URL + '?sheet=Akharas')
    .then(r => r.json())
    .then(rows => {
      if (!Array.isArray(rows) || rows.length === 0) {
        window._akharaCache = null;
        renderAkharas();
        return;
      }
      window._akharaCache = rows;
      renderAkharas(rows);
    })
    .catch(() => renderAkharas());
}

/* ===== MANAGED AD SLOTS ===== */
function fetchAndRenderAds() {
  cachedFetch(GAS_URL + '?sheet=Ads')
    .then(function(r) { return r.json(); })
    .then(function(rows) {
      if (!rows || !Array.isArray(rows)) return;
      var active = rows.filter(function(r) {
        return r['Active'] === true || r['Active'] === 'TRUE' || r['Active'] === 'true';
      });
      ['home', 'map'].forEach(function(slotName) {
        var el = document.getElementById(slotName + '-ad-slot');
        if (!el) return;
        var ad = null;
        for (var i = 0; i < active.length; i++) {
          if ((active[i]['Slot'] || '').toLowerCase().trim() === slotName) { ad = active[i]; break; }
        }
        if (!ad) { el.style.display = 'none'; return; }
        el.style.display = 'block';
        var bg = ad['BgColor'] || 'linear-gradient(135deg,#FF6F00,#E64A19)';
        el.innerHTML =
          '<a href="' + (ad['Link'] || '#') + '" target="_blank" rel="noopener" ' +
          'style="display:flex;align-items:center;gap:12px;padding:12px 14px;' +
          'background:' + bg + ';border-radius:var(--radius-md);text-decoration:none;' +
          'box-shadow:0 2px 10px rgba(255,111,0,0.25);">' +
          (ad['Image'] ? '<img src="' + ad['Image'] + '" style="width:44px;height:44px;object-fit:contain;border-radius:8px;background:#fff;padding:4px;flex-shrink:0;" onerror="this.style.display=\'none\'">' : '') +
          '<div style="flex:1;min-width:0;">' +
          '<div style="font-size:9px;color:rgba(255,255,255,0.75);text-transform:uppercase;letter-spacing:1px;margin-bottom:2px;" data-t="home_ad_label">Sponsored</div>' +
          '<div style="font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (ad['Title'] || '') + '</div>' +
          '</div>' +
          '<i class="fa-solid fa-chevron-right" style="color:rgba(255,255,255,0.7);flex-shrink:0;"></i>' +
          '</a>';
      });
    })
    .catch(function() {
      ['home-ad-slot', 'map-ad-slot'].forEach(function(id) {
        var el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
    });
}

/* ===== ABOUT PAGE ===== */
function fetchAndRenderSponsors() {
  const GAS_URL = 'https://script.google.com/macros/s/AKfycbxIpxbFmkxOIJi-dNMPmleSq17DrMkBIUCICb6r8Cp_7H8cLU96N-wM-JuKTX0XV-ct/exec';
  const container = document.getElementById('sponsors-container');
  if (!container) return;
  container.innerHTML = '<div style="text-align:center;padding:20px;color:#FF6F00;">Loading...</div>';
  cachedFetch(GAS_URL + '?sheet=Sponsors')
    .then(r => r.json())
    .then(rows => {
      const active = rows.filter(r => r['Active'] === true || r['Active'] === 'TRUE');
      if (!active.length) { container.innerHTML = ''; return; }
      container.innerHTML = active.map(s => `
        <a href="${s['Website'] || '#'}" target="_blank" style="display:inline-block;margin:8px;text-align:center;text-decoration:none;">
          <div style="background:var(--card-bg);border-radius:12px;padding:12px;box-shadow:0 2px 8px rgba(0,0,0,0.1);min-width:120px;">
            <img src="${s['Logo']}" alt="${s['Name']}" style="height:50px;object-fit:contain;" onerror="this.style.display='none'">
            <div style="font-size:11px;color:#FF6F00;font-weight:600;margin-top:6px;">${s['Name']}</div>
            <div style="font-size:10px;color:#666;">${s['Tagline'] || ''}</div>
          </div>
        </a>`).join('');
    })
    .catch(() => { container.innerHTML = ''; });
}

function renderAbout() {
  const g = document.getElementById('gallery-container');
  if (g) {
    g.innerHTML = GALLERY_IMAGES.map(img => `
      <div class="gallery-item">
        <img src="${img.src}" alt="${img.alt}" loading="lazy">
        <div class="gallery-overlay"></div>
      </div>
    `).join('');
  }
  fetchAndRenderSponsors();
  const about1 = document.getElementById('about-content-1');
  if (about1) about1.textContent = ABOUT_CONTENT['what_is_kumbh_' + currentLang] || ABOUT_CONTENT.what_is_kumbh_en;
  const about2 = document.getElementById('about-content-2');
  if (about2) about2.textContent = ABOUT_CONTENT['nashik_special_' + currentLang] || ABOUT_CONTENT.nashik_special_en;
  const about3 = document.getElementById('about-content-3');
  if (about3) about3.textContent = ABOUT_CONTENT['shahi_significance_' + currentLang] || ABOUT_CONTENT.shahi_significance_en;
}

/* ===== NEWS TICKER ===== */
function initTicker() {
  const el = document.getElementById('ticker-content');
  if (!el) return;
  const items = TICKER_ITEMS[currentLang] || TICKER_ITEMS.hi;
  el.textContent = items.join('   •••   ');
}

/* ===== TOAST NOTIFICATION ===== */
let toastTimer = null;
function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
}

/* ===== WHATSAPP SHARE APP ===== */
function shareAppWhatsApp() {
  const msg = encodeURIComponent('Check out KumbhSathi app for Kumbh Mela Nashik 2027! 🙏 https://Sam102009.github.io/Kumbh-Sathi/');
  window.open('https://wa.me/?text=' + msg, '_blank');
}

/* ===== LANGUAGE SWITCHER ===== */
function initLangSwitcher() {
  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setLang(btn.dataset.lang);
      // Re-render all dynamic content with new language
      renderSchedule();
      if (window._scheduleCache && window._scheduleCache.length) renderSheetSchedule(window._scheduleCache);
      if (window._homeShahiEvents && window._homeShahiEvents.length) renderHomeShahiSnan(window._homeShahiEvents);
      renderNews(window._newsCache || NEWS_DATA);
      renderAkharas(window._akharaCache || null);
      renderStay(window._stayCache || null);
      renderHighlights(window._hlCache || null);
      ksTipRender();
      ksRestRender();
      ksThanksRender();
      renderTransport();
      renderHospitals();
      renderFirstAid();
      renderAbout();
      if (typeof renderReports === 'function') renderReports();
      if (typeof refreshPilgrimLanguage === 'function') refreshPilgrimLanguage();
      initTicker();
      // Sync second ticker on news page
      var t2 = document.getElementById('ticker-content-2');
      if (t2) {
        var items = TICKER_ITEMS[currentLang] || TICKER_ITEMS['hi'];
        t2.textContent = items.join('   •••   ');
      }
      // Final pass to catch any remaining data-t elements
      if (typeof applyTranslations === 'function') applyTranslations();
    });
  });
}

/* ===== DARK MODE ===== */
function initDarkMode() {
  var saved = localStorage.getItem('theme');
  if (saved === 'dark') {
    document.body.classList.add('dark-mode');
    var btn = document.getElementById('dark-mode-toggle');
    if (btn) btn.textContent = '☀️';
  }
}

function toggleDarkMode() {
  var isDark = document.body.classList.toggle('dark-mode');
  var btn = document.getElementById('dark-mode-toggle');
  if (btn) btn.textContent = isDark ? '☀️' : '🌙';
  localStorage.setItem('theme', isDark ? 'dark' : 'light');
}

/* ===== PWA INSTALL PROMPT ===== */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
});

/* ===== MAIN APP INIT ===== */
document.addEventListener('DOMContentLoaded', () => {
  initDarkMode();
  initLangSwitcher();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  initTicker();
  initRouter();
  initSchedule();
  initStay();
  initHighlights();
  ksThanksInit();
  ksTipInit();
  ksRestInit();
  initTransport();
  initLostFound();
  initNews();
  initEmergency();
  initCrowd();
  fetchAndRenderAkharas();
  renderAbout();
  fetchAndRenderAds();
  if (typeof initChatbot === 'function') initChatbot();
  loadHomeShahiSnan();
});

/* Watch for crowd page activation */
(function() {
  var crowdPage = document.getElementById('page-crowd');
  if (!crowdPage) return;
  var observer = new MutationObserver(function(mutations) {
    mutations.forEach(function(m) {
      if (crowdPage.classList.contains('active')) {
        setTimeout(function() {
          if (typeof renderCrowd === 'function') renderCrowd();
        }, 100);
      }
    });
  });
  observer.observe(crowdPage, { attributes: true, attributeFilter: ['class'] });
})();

/* Resize + compress an image file to a JPEG data URL (max side in px, ~400KB cap).
   Falls back to the original file if the browser can't decode it. */
function resizeImageFile(file, maxSide, callback) {
  var fallback = function() {
    var r = new FileReader();
    r.onload = function(ev) { callback(ev.target.result); };
    r.readAsDataURL(file);
  };
  try {
    var img = new Image();
    var url = URL.createObjectURL(file);
    img.onload = function() {
      URL.revokeObjectURL(url);
      var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      var cw = Math.round(img.width * scale);
      var ch = Math.round(img.height * scale);
      var canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      var q = 0.7;
      var out = canvas.toDataURL('image/jpeg', q);
      while (out.length > 550000 && q > 0.3) {
        q -= 0.1;
        out = canvas.toDataURL('image/jpeg', q);
      }
      callback(out);
    };
    img.onerror = function() { URL.revokeObjectURL(url); fallback(); };
    img.src = url;
  } catch (err) {
    fallback();
  }
}

/* ===== Location helper: right message for each failure, one retry with lower accuracy ===== */
function ksLocationError(err) {
  var icons = { loc_denied: '📍', loc_timeout: '⏳' };
  var key = (err && err.code === 3) ? 'loc_timeout' : 'loc_denied';
  showInfoPopup(icons[key], t(key + '_title'), t(key), '#e65100');
}

function ksGetLocation(onOk, onErr) {
  var fail = function(err) { ksLocationError(err); if (onErr) onErr(err); };
  navigator.geolocation.getCurrentPosition(onOk, function(err) {
    if (err && err.code !== 1) {
      navigator.geolocation.getCurrentPosition(onOk, fail, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
    } else {
      fail(err);
    }
  }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
}

/* ===== Info popup: same look as the Lost & Found "Report Submitted" popup ===== */
function showInfoPopup(icon, title, message, titleColor) {
  var existing = document.getElementById('ks-info-popup');
  if (existing) existing.remove();

  var overlay = document.createElement('div');
  overlay.id = 'ks-info-popup';
  overlay.style.cssText =
    'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:99999;' +
    'display:flex;align-items:center;justify-content:center;padding:24px;';

  var box = document.createElement('div');
  box.style.cssText =
    'background:#fff;border-radius:18px;padding:28px 24px;max-width:340px;width:100%;' +
    'text-align:center;box-shadow:0 8px 40px rgba(0,0,0,0.25);';

  box.innerHTML =
    '<div class="ks-pop-icon" style="font-size:52px;margin-bottom:12px;"></div>' +
    '<div class="ks-pop-title" style="font-size:17px;font-weight:800;margin-bottom:10px;"></div>' +
    '<div class="ks-pop-msg" style="font-size:13px;color:#555;line-height:1.7;margin-bottom:20px;white-space:pre-line;"></div>' +
    '<button class="ks-pop-ok" style="background:linear-gradient(135deg,var(--saffron),var(--deep-orange));' +
      'color:#fff;border:none;border-radius:22px;padding:10px 32px;font-size:14px;font-weight:700;cursor:pointer;"></button>';

  box.querySelector('.ks-pop-icon').textContent = icon || 'ℹ️';
  var titleEl = box.querySelector('.ks-pop-title');
  titleEl.textContent = title;
  titleEl.style.color = titleColor || '#2e7d32';
  box.querySelector('.ks-pop-msg').textContent = message;
  box.querySelector('.ks-pop-ok').textContent = t('ok');

  overlay.appendChild(box);
  document.body.appendChild(overlay);

  function closePopup() { overlay.remove(); }
  box.querySelector('.ks-pop-ok').addEventListener('click', closePopup);
  overlay.addEventListener('click', function(e) { if (e.target === overlay) closePopup(); });
}


/* Add to Calendar: native calendar inside the Android app, Google Calendar link elsewhere */
function ksAddCalendar(title, details, loc, dateStr) {
  try {
    if (!(window.KumbhNative && typeof window.KumbhNative.addCalendarEvent === 'function')) return false;
    var p = String(dateStr || '').split('-');
    if (p.length !== 3) return false;
    var start = Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    if (isNaN(start)) return false;
    window.KumbhNative.addCalendarEvent(title, details, loc, start, start + 86400000, true);
    return true;
  } catch (e) { return false; }
}

function ksCalClick(a) {
  try {
    var ds = a.getAttribute('data-ev-date');
    var title = a.getAttribute('data-ev-title'), details = a.getAttribute('data-ev-details'), loc = a.getAttribute('data-ev-loc');
    if (a.getAttribute('data-sheet-cal')) {
      var u = new URL(a.getAttribute('href'));
      var d = (u.searchParams.get('dates') || '').split('/')[0];
      if (d.length !== 8) return true;
      ds = d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8);
      title = encodeURIComponent(u.searchParams.get('text') || '');
      details = encodeURIComponent(u.searchParams.get('details') || '');
      loc = encodeURIComponent(u.searchParams.get('location') || '');
    }
    if (ksAddCalendar(decodeURIComponent(title || ''), decodeURIComponent(details || ''), decodeURIComponent(loc || ''), ds)) return false;
  } catch (e) {}
  return true;
}


/* Stay contact switch: set to true when real hotel contact numbers are ready */
var KS_STAY_CONTACT_ON = false;
function ksStayContactHtml(phone) {
  if (!KS_STAY_CONTACT_ON) {
    return '<div style="flex:1;text-align:center;font-size:12px;color:var(--light-brown);padding:6px 0;">' + t('stay_contact_soon') + '</div>';
  }
  return '<a href="tel:' + phone + '" class="btn btn-primary btn-sm" style="flex:1;">' +
      '<i class="fa-solid fa-phone"></i> ' + t('book_contact') +
    '</a>' +
    (phone
      ? '<a href="https://wa.me/' + phone + '" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">' +
          '<i class="fa-brands fa-whatsapp"></i>' +
        '</a>'
      : '');
}
