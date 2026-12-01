const menu = document.querySelector('.menu-toggle');
const navigation = document.getElementById('site-nav');
menu?.addEventListener('click', () => {
  const expanded = menu.getAttribute('aria-expanded') === 'true';
  menu.setAttribute('aria-expanded', String(!expanded));
  navigation.classList.toggle('is-open', !expanded);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu?.getAttribute('aria-expanded') === 'true') {
    menu.setAttribute('aria-expanded', 'false');
    navigation.classList.remove('is-open');
    menu.focus();
  }
});

const staticPreview = document.body.dataset.previewStatic === 'true';
const previewBase = (document.body.dataset.previewBase || '').replace(/\/$/, '');
const previewSessionKey = 'nccpPreviewSession';

if (staticPreview) {
  for (const form of document.querySelectorAll('form[action$="/preview/sign-out"]')) {
    form.addEventListener('submit', event => {
      event.preventDefault();
      sessionStorage.removeItem(previewSessionKey);
      location.assign(`${previewBase}/`);
    });
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted && !sessionStorage.getItem(previewSessionKey)) location.reload();
  });
}

for (const root of document.querySelectorAll('[data-filter-root]')) {
  const form = root.querySelector('form');
  const search = root.querySelector('[data-search]');
  const filter = root.querySelector('[data-filter]');
  const items = [...root.querySelectorAll('[data-item]')];
  const count = root.querySelector('[data-count]');
  const empty = root.querySelector('[data-empty]');
  const categoryKey = root.dataset.filterRoot === 'resources' ? 'category' : 'city';
  const applyFilters = (updateUrl = true) => {
    const query = search.value.trim().toLowerCase();
    const category = filter.value;
    let visible = 0;
    for (const item of items) {
      const match = item.dataset.searchText.includes(query) && (!category || item.dataset.filterValue === category);
      item.hidden = !match;
      if (match) visible++;
    }
    count.textContent = `${visible} ${root.dataset.filterRoot === 'resources' ? (visible === 1 ? 'resource' : 'resources') : 'congregations & ministries'}`;
    empty.hidden = visible !== 0;
    if (updateUrl) {
      const url = new URL(location.href);
      query ? url.searchParams.set('q', search.value) : url.searchParams.delete('q');
      category ? url.searchParams.set(categoryKey,category) : url.searchParams.delete(categoryKey);
      history.replaceState(null,'',url);
    }
    if (root.dataset.filterRoot === 'resources') {
      root.querySelector('.results-heading h2').textContent = category || 'All resources';
      for (const a of root.querySelectorAll('.library-aside nav a')) {
        const selected = (new URL(a.href).searchParams.get('category') || '') === category;
        selected ? a.setAttribute('aria-current','true') : a.removeAttribute('aria-current');
      }
    }
  };
  const restoreFilters = () => {
    const params = new URL(location.href).searchParams;
    search.value = params.get('q') || '';
    const selected = params.get(categoryKey) || '';
    filter.value = [...filter.options].some(option => option.value === selected) ? selected : '';
    applyFilters(false);
  };
  search.addEventListener('input', () => applyFilters());
  filter.addEventListener('change', () => applyFilters());
  form.addEventListener('submit', event => { event.preventDefault(); applyFilters(); });
  window.addEventListener('popstate', restoreFilters);
  restoreFilters();
}

const calendar = document.querySelector('[data-calendar-root]');
const calendarData = document.getElementById('calendar-events');
if (staticPreview && calendar && calendarData) {
  const events = JSON.parse(calendarData.textContent);
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
  }[character]));
  const formatDate = (value, options) => new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC', ...options,
  }).format(new Date(`${value}T12:00:00Z`));
  const currentMonth = () => new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Los_Angeles',
  }).slice(0,7);
  const validMonth = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '')
    && Number(value.slice(0,4)) >= 2020 && Number(value.slice(0,4)) <= 2100;
  const requestedMonth = () => {
    const value = new URL(location.href).searchParams.get('month');
    return validMonth(value) ? value : currentMonth();
  };
  const shiftMonth = (month, shift) => new Date(Date.UTC(
    Number(month.slice(0,4)), Number(month.slice(5,7)) - 1 + shift, 1, 12,
  )).toISOString().slice(0,7);
  const monthHref = month => `${previewBase}/events/${month ? `?month=${encodeURIComponent(month)}` : ''}`;
  const eventLink = (event, title) => `<a href="${escapeHtml(event.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)}</a>`;
  const eventRow = event => `<article class="event-row"><div class="event-date"><span>${formatDate(event.date,{month:'short'})}</span><strong>${formatDate(event.date,{day:'numeric'})}</strong></div><div class="event-copy"><p class="eyebrow">${escapeHtml(event.category || 'Presbytery meeting')}</p><h3>${eventLink(event,event.title)}</h3><p>${escapeHtml(formatDate(event.date,{weekday:'long'}))}${event.time ? ` · ${escapeHtml(event.time)}` : ''}${event.location ? ` · ${escapeHtml(event.location)}` : ''}</p></div><span class="event-more" aria-hidden="true">+</span></article>`;
  let displayedMonth;
  const renderCalendar = () => {
    displayedMonth = requestedMonth();
    const first = new Date(`${displayedMonth}-01T12:00:00Z`);
    const dayCount = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth()+1, 0)).getUTCDate();
    const offset = first.getUTCDay();
    const selected = events.filter(event => event.date.startsWith(displayedMonth));
    const monthLabel = formatDate(`${displayedMonth}-01`,{month:'long',year:'numeric'});
    calendar.querySelector('[data-calendar-month]').textContent = monthLabel;
    calendar.querySelector('.calendar').setAttribute('aria-label',`${monthLabel} calendar`);
    calendar.querySelector('.calendar-days').innerHTML = Array.from({
      length: Math.ceil((dayCount+offset)/7)*7,
    }, (_,index) => {
      const day = index-offset+1;
      if (day<1 || day>dayCount) return '<div class="calendar-day outside" aria-hidden="true"></div>';
      const value = `${displayedMonth}-${String(day).padStart(2,'0')}`;
      const dayEvents = selected.filter(event => event.date === value);
      return `<div class="calendar-day${dayEvents.length?' has-event':''}"><time datetime="${value}">${day}</time>${dayEvents.map(event=>eventLink(event,event.category === 'Presbytery' ? 'Stated Presbytery Meeting' : event.title.replace(/(?: Committee)? Meeting$/, ''))).join('')}</div>`;
    }).join('');
    calendar.querySelector('.calendar-agenda h2').textContent = selected.length
      ? 'This month’s gatherings' : 'No listed gatherings this month';
    calendar.querySelector('[data-calendar-events-list]').innerHTML = selected.length
      ? selected.map(eventRow).join('') : '<p>Check the official calendar for changes or choose another month.</p>';
    for (const control of calendar.querySelectorAll('[data-calendar-shift]')) {
      const shift = Number(control.dataset.calendarShift);
      control.href = monthHref(shift ? shiftMonth(displayedMonth,shift) : '');
    }
  };
  calendar.querySelector('.calendar-toolbar').addEventListener('click', event => {
    const control = event.target.closest('a[data-calendar-shift]');
    if (!control || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState(null,'',control.href);
    renderCalendar();
  });
  window.addEventListener('popstate', renderCalendar);
  renderCalendar();
}
