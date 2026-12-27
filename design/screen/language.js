'use strict';
// Общий для обеих страниц. Словарь страницы хранит пары [en, ka] по русской строке.
window.setupLanguage = words => {
  const languages = { ru: 'Русский', en: 'English', ka: 'ქართული' };
  const url = new URL(location.href), requested = url.searchParams.get('lang');
  const lang = Object.hasOwn(languages, requested) ? requested : 'ru';
  const withLang = (href, code) => {
    const u = new URL(href, location.href);
    u.searchParams.set('lang', code);
    return u.href;
  };
  if (requested !== lang && /^https?:$/.test(location.protocol)) {
    history.replaceState(history.state, '', withLang(location.href, lang));
  }
  document.documentElement.lang = lang;
  for (const a of document.querySelectorAll('a[data-local]')) a.href = withLang(a.href, lang);

  function t(key, ...args) {
    const text = lang === 'ru' ? key : words[key]?.[lang === 'en' ? 0 : 1] ?? key;
    return args.length ? text.replace(/\{(\d+)\}/g, (_, i) => args[i]) : text;
  }
  // Только исходная разметка. Динамические подписи переводятся при отрисовке.
  if (lang !== 'ru') {
    const walker = document.createTreeWalker(document, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode, key = node.data.trim();
      if (Object.hasOwn(words, key)) node.data = node.data.replace(key, t(key));
    }
    for (const attr of ['aria-label', 'title', 'content']) {
      for (const el of document.querySelectorAll('[' + attr + ']')) el.setAttribute(attr, t(el.getAttribute(attr)));
    }
  }

  // SVG вместо emoji, чтобы флаги отображались и в Windows.
  const cross = '<path d="M-1-3Q0-2 1-3L.7-.7 3-1Q2 0 3 1L.7.7 1 3Q0 2-1 3L-.7.7-3 1Q-2 0-3-1L-.7-.7Z"/>';
  const flags = {
    ru: '<path fill="#fff" d="M0 0h24v16H0z"/><path fill="#0643a1" d="M0 5.33h24v5.34H0z"/><path fill="#dc302f" d="M0 10.67h24V16H0z"/>',
    en: '<path fill="#163677" d="M0 0h24v16H0z"/><path stroke="white" stroke-width="4" d="M0 1l24 14M0 15L24 1"/><path stroke="#ce1636" stroke-width="1.5" d="M0 1l24 14M0 15L24 1"/><path stroke="white" stroke-width="6" d="M12 0v16M0 8h24"/><path stroke="#ce1636" stroke-width="3.5" d="M12 0v16M0 8h24"/>',
    ka: '<path fill="white" d="M0 0h24v16H0z"/><g fill="#e11"><path d="M10.4 0h3.2v16h-3.2zM0 6.4h24v3.2H0z"/>' +
      [[5,3.2],[19,3.2],[5,12.8],[19,12.8]].map(([x,y]) => `<g transform="translate(${x} ${y}) scale(.76)">${cross}</g>`).join('') + '</g>'
  };
  const flag = code => `<svg aria-hidden="true" viewBox="0 0 24 16">${flags[code]}</svg>`;
  const menu = document.createElement('div');
  menu.className = 'language';
  menu.innerHTML = `<button type="button" aria-controls="languages" aria-expanded="false"
    aria-label="${t('Язык')} · ${languages[lang]}">${flag(lang)}</button>
    <div id="languages" hidden>${Object.entries(languages).map(([code, name]) =>
      `<a lang="${code}" hreflang="${code}" ${code === lang ? 'aria-current="true"' : ''}>${flag(code)}${name}</a>`
    ).join('')}</div>`;
  document.querySelector('header').append(menu);
  const button = menu.querySelector('button'), list = menu.querySelector('#languages');
  function updateLinks() {
    for (const a of list.children) a.href = withLang(location.href, a.lang);
  }
  updateLinks();
  addEventListener('hashchange', updateLinks);
  function open(show) {
    if (show) updateLinks(); // 3D-просмотр меняет hash через replaceState
    list.hidden = !show;
    button.setAttribute('aria-expanded', show);
  }
  menu.onpointerenter = e => { if (e.pointerType === 'mouse') open(true); };
  menu.onpointerleave = e => { if (e.pointerType === 'mouse' && !list.contains(document.activeElement)) open(false); };
  button.onclick = e => open(list.hidden || e.pointerType === 'mouse');
  menu.onfocusout = e => { if (!menu.contains(e.relatedTarget)) open(false); };
  document.addEventListener('pointerdown', e => { if (!list.hidden && !menu.contains(e.target)) open(false); });
  addEventListener('scroll', () => { if (!list.hidden) open(false); }, { passive: true });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !list.hidden) {
      e.stopPropagation();
      open(false);
      button.focus();
    }
  });
  return { lang, t };
};
