// All / Papers / Patents filter on the Publications page.
const filters = document.getElementById('publication-filters');
function filterPublications() {
  const view = ['#papers', '#patents'].includes(location.hash) ? location.hash : '#all';
  for (const link of filters.querySelectorAll('a')) {
    if (link.hash === view) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  for (const list of document.querySelectorAll('.bl-pubs ol.bibliography')) {
    let count = 0;
    for (const item of list.children) {
      const patent = Boolean(item.querySelector('[data-patent]'));
      item.hidden = (view === '#papers' && patent) || (view === '#patents' && !patent);
      if (!item.hidden) count++;
    }
    list.hidden = list.previousElementSibling.hidden = count === 0;
  }
}
filters.hidden = false;
filterPublications();
window.addEventListener('hashchange', filterPublications);
