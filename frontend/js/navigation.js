import { translateTitle } from './translations.js';

export function initNavigation({ preparePageChange, onPageChange }) {
  const root = document.documentElement;
  const views = new Map(Array.from(document.querySelectorAll('main'), (view) => [view.id, view]));
  const navLinks = document.querySelectorAll('header nav [data-page-link]');
  const entryUrl = document.baseURI;
  document.querySelectorAll('a[data-page-link]').forEach((link) => {
    // Resolve links relative to the entry document before pushState changes its URL.
    link.href = new URL(link.getAttribute('href'), entryUrl).href;
  });
  const routes = new Map(Array.from(navLinks, (link) => [link.pathname, link.dataset.pageLink]));
  const predictionUrl = document.querySelector('header nav [data-page-link="prediction"]').href;
  routes.set(new URL('./', predictionUrl).pathname, 'prediction');

  function showPage(page) {
    if (page === root.dataset.page) return;
    preparePageChange();
    const previous = views.get(root.dataset.page);
    const current = views.get(page);
    root.dataset.inAppNavigation = '';
    delete root.dataset.insightsLoading;
    root.dataset.page = page;

    previous.hidden = true;
    current.hidden = false;
    navLinks.forEach((link) => {
      if (link.dataset.pageLink === page) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    translateTitle();
    current.querySelector('h1').focus({ preventScroll: true });
    onPageChange(page);
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[data-page-link]');
    if (!link) return;

    event.preventDefault();
    if (link.href !== location.href) history.pushState(null, '', link.href);
    // Start the destination at the top before enabling its scroll effects.
    window.scrollTo({ top: 0, behavior: 'instant' });
    showPage(link.dataset.pageLink);
  });

  // Let the browser restore each history entry's scroll position after the view changes.
  window.addEventListener('popstate', () => {
    const page = routes.get(location.pathname);
    if (page) showPage(page);
  });

  onPageChange(root.dataset.page);
}
