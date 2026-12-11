(() => {
  'use strict';
  const KEY = 'arristix-consent-v1';
  const MAX_AGE = 180 * 24 * 60 * 60 * 1000;
  const panel = document.getElementById('cookie-panel');
  const close = document.getElementById('cookie-close');
  const status = document.getElementById('cookie-status');
  let choice = readChoice();
  let started = false;
  let returnFocus;

  function readChoice() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && typeof saved.analytics === 'boolean' && Number.isFinite(saved.time)
          && saved.time <= Date.now() && Date.now() - saved.time < MAX_AGE) return saved;
    } catch (_) { /* A blocked browser store must never enable analytics. */ }
    return null;
  }

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  const denied = {
    analytics_storage: 'denied', ad_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  };
  window.gtag('consent', 'default', denied);

  function pageLocation() {
    const url = new URL(location.href);
    const safe = new URL(url.origin + url.pathname);
    // Keep campaign labels, never arbitrary queries or fragments (e.g. form data).
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const value = url.searchParams.get(key);
      if (value && /^[a-z0-9_-]{1,100}$/i.test(value)) safe.searchParams.set(key, value);
    }
    return safe.href;
  }

  function start() {
    if (started || !choice?.analytics) return;
    started = true;
    let referrer = '';
    try { referrer = new URL(document.referrer).origin + '/'; } catch (_) { /* Direct visit. */ }
    window.gtag('consent', 'update', { ...denied, analytics_storage: 'granted' });
    window.gtag('set', {
      page_location: pageLocation(), page_referrer: referrer,
      allow_google_signals: false, allow_ad_personalization_signals: false
    });
    window.gtag('js', new Date());
    const tag = document.createElement('script');
    tag.id = 'arristix-google-tag';
    tag.async = true;
    // Use the unified Google tag snippet supplied for this website.
    tag.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-WP54TSJF';
    document.head.append(tag);
  }

  function clearAnalyticsCookies() {
    const names = document.cookie.split(';').map(part => part.trim().split('=')[0])
      .filter(name => /^_ga(?:_|$)/.test(name) || name === '_gid' || name === '_gat');
    const parts = location.hostname.split('.');
    const domains = ['', ...parts.map((_, i) => parts.slice(i).join('.'))];
    for (const name of names) for (const domain of domains) {
      document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax' + (domain ? '; Domain=' + domain : '');
    }
  }

  function show(focus = false) {
    returnFocus = document.activeElement;
    panel.hidden = false;
    close.hidden = !choice;
    status.textContent = choice ? (choice.analytics ? 'Aktuell: Statistik erlaubt.' : 'Aktuell: Statistik abgelehnt.') : '';
    if (focus) document.getElementById('cookie-title').focus();
  }

  function hide() {
    panel.hidden = true;
    if (returnFocus?.isConnected && panel.contains(document.activeElement)) returnFocus.focus();
  }

  function choose(analytics) {
    const wasStarted = started;
    choice = { analytics, time: Date.now() };
    try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch (_) { /* Applies to this page only. */ }
    hide();
    if (analytics) start();
    else {
      clearAnalyticsCookies();
      if (wasStarted) {
        window.gtag('consent', 'update', denied);
        // Reload unloads the Google library and its automatically installed listeners.
        location.reload();
      }
    }
  }

  document.getElementById('cookie-accept').addEventListener('click', () => choose(true));
  document.getElementById('cookie-reject').addEventListener('click', () => choose(false));
  close.addEventListener('click', hide);
  document.querySelectorAll('[data-cookie-settings]').forEach(button => button.addEventListener('click', () => show(true)));
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape' && choice) hide();
  });
  window.addEventListener('storage', event => {
    if (event.key === KEY || event.key === null) {
      choice = readChoice();
      if (started && !choice?.analytics) { clearAnalyticsCookies(); location.reload(); }
      else if (choice?.analytics) { hide(); start(); }
      else if (choice) hide();
      else show();
    }
  });

  function event(name, params = {}) {
    if (!choice?.analytics || !started || Date.now() - choice.time >= MAX_AGE) return;
    const safe = {};
    if (name === 'inquiry_step') {
      if (!Number.isInteger(params.step) || params.step < 1 || params.step > 4) return;
      safe.step = params.step;
    } else if (!['inquiry_start', 'inquiry_click', 'email_click', 'generate_lead'].includes(name)) return;
    // Only fixed event names and a numeric step are allowed; never form values.
    window.gtag('event', name, safe);
  }
  window.arristixAnalytics = { event };
  document.addEventListener('click', click => {
    const link = click.target.closest('a[href]');
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.origin === location.origin && url.pathname === '/arristix-anfrage.html') event('inquiry_click');
    else if (url.protocol === 'mailto:') event('email_click');
  });
  const form = document.getElementById('inquiry');
  let formStarted = false;
  form?.addEventListener('change', () => {
    if (!formStarted && choice?.analytics) { formStarted = true; event('inquiry_start'); }
  });
  // The form sends generate_lead only after the backend confirms storage.
  if (choice?.analytics) start();
  else clearAnalyticsCookies();
  if (!choice) show();
})();

