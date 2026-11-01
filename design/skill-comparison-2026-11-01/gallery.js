(() => {
  const data = JSON.parse(document.getElementById('study-data').textContent);
  const stage = document.getElementById('stage');
  const choices = Array.from(document.querySelectorAll('[data-choice]'));

  function render() {
    const requested = location.hash.slice(1);
    const concept = data.concepts.find((item) => requested.startsWith(item.id + '-')) || data.concepts[0];
    const requestedScreen = requested.slice(concept.id.length + 1);
    const screen = Object.hasOwn(data.screens, requestedScreen) ? requestedScreen : 'settings';
    const index = data.concepts.indexOf(concept);
    document.getElementById('concept-title').textContent = String(index + 1).padStart(2, '0') + ' / ' + concept.name;
    document.getElementById('idea').textContent = concept.idea;
    document.getElementById('tradeoff').textContent = concept.tradeoff;
    document.getElementById('recommendation').textContent = concept.recommendation ? 'Meine engere Auswahl' : '';
    const source = document.getElementById('skill-source');
    source.textContent = concept.skill + ' · ' + concept.source.repo;
    source.href = concept.source.catalog_url;
    choices.forEach((link) => {
      link.href = '#' + link.dataset.choice + '-' + screen;
      if (link.dataset.choice === concept.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    const nav = document.getElementById('screen-nav');
    nav.replaceChildren(...Object.entries(data.screens).map(([key, label]) => {
      const link = document.createElement('a');
      link.href = '#' + concept.id + '-' + key;
      link.textContent = label;
      if (screen === key) link.setAttribute('aria-current', 'page');
      return link;
    }));
    stage.innerHTML = data.svgs[concept.id + '-' + screen];
    stage.setAttribute('aria-label', concept.name + ': ' + data.screens[screen]);
    const previous = data.concepts[(index + data.concepts.length - 1) % data.concepts.length];
    const next = data.concepts[(index + 1) % data.concepts.length];
    document.getElementById('previous').href = '#' + previous.id + '-' + screen;
    document.getElementById('next').href = '#' + next.id + '-' + screen;
  }

  const research = document.getElementById('research');
  const sources = data.concepts.map((item) => item.source).sort((a, b) => b.install_count - a.install_count);
  sources.forEach((source) => {
    const row = document.createElement('div');
    row.className = 'source-row';
    const link = document.createElement('a');
    link.href = source.catalog_url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = source.installed_name;
    const label = document.createElement('div');
    label.className = 'source-name';
    const bar = document.createElement('span');
    bar.className = 'popularity-bar';
    bar.style.width = Math.max(1, source.install_count / sources[0].install_count * 100) + '%';
    label.append(link, bar);
    const installs = document.createElement('span');
    installs.textContent = source.installs + ' Inst.';
    const stars = document.createElement('span');
    stars.textContent = (source.stars / 1000).toFixed(1) + 'k ★ Repo';
    row.append(label, installs, stars);
    research.append(row);
  });
  window.addEventListener('hashchange', render);
  render();
})();
