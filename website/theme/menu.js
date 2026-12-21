// Opens every section of the side menu except "Types", unless the reader chose otherwise,
// and keeps the Guide links on the same copy of the site (they are written as full addresses).
const menu = document.getElementById('tsd-nav-container');

function openSections() {
  for (const section of menu.querySelectorAll(':scope > li > details')) {
    const name = section.querySelector('summary').dataset.key;
    if (name !== 'Types' && localStorage.getItem(`tsd-accordion-${name}`) === null) section.open = true;
    if (section.querySelector('a.current')) section.open = true;
  }
}

if (menu) {
  new MutationObserver(openSections).observe(menu, { childList: true });
  openSections();
}

const site = 'https://contalert.github.io/duedates/';
for (const link of document.querySelectorAll('#tsd-sidebar-links a')) {
  if (link.href.startsWith(site)) {
    const page = link.href.slice(site.length);
    link.href = `${document.documentElement.dataset.base}${page.startsWith('#') ? 'index.html' : ''}${page}`;
  }
}

// "duedates - v1.2.3" → the name and a small version label.
const title = document.querySelector('.tsd-toolbar-contents > .title');
const [name, version] = title?.textContent.split(' - ') ?? [];
if (version) {
  const label = document.createElement('span');
  label.className = 'version';
  label.textContent = version;
  title.replaceChildren(name, label);
}

// The theme switch is the only setting: show it directly.
const settings = document.querySelector('.settings details');
if (settings) settings.open = true;
