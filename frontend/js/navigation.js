import { translateTitle } from './translations.js';

export function initNavigation({ preparePageChange, onPageChange }) {
  const root = document.documentElement;
  const views = new Map(Array.from(document.querySelectorAll('main'), (view) => [view.id, view]));
  const navLinks = Array.from(document.querySelectorAll('header nav [data-page-link]'));
  const pageOrder = navLinks.map((link) => link.dataset.pageLink);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const entryUrl = document.baseURI;
  let pageAnimation;

  document.querySelectorAll('a[data-page-link]').forEach((link) => {
    // Resolve links relative to the entry document before pushState changes its URL.
    link.href = new URL(link.getAttribute('href'), entryUrl).href;
  });
  const routes = new Map(navLinks.map((link) => [link.pathname, link.dataset.pageLink]));
  const predictionUrl = document.querySelector('header nav [data-page-link="prediction"]').href;
  routes.set(new URL('./', predictionUrl).pathname, 'prediction');

  function showPage(page, { scrollToTop = false } = {}) {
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
    if (scrollToTop) window.scrollTo({ top: 0, behavior: 'instant' });
    current.querySelector('h1').focus({ preventScroll: true });
    onPageChange(page);
  }

  function pageDirection(from, to) {
    const order = Math.sign(pageOrder.indexOf(to) - pageOrder.indexOf(from));
    return root.dir === 'rtl' ? -order : order;
  }

  function stopPageAnimation() {
    const animation = pageAnimation;
    pageAnimation = undefined;
    animation?.cancel();
    delete root.dataset.pageTransition;
  }

  function enterPage(view, direction) {
    if (reducedMotion.matches || !view.animate) return;

    root.dataset.pageTransition = '';
    const incoming = view.animate([
      { opacity: 0, transform: `translateX(${direction * 16}px)` },
      { opacity: 1, transform: 'none' },
    ], { duration: 320, easing: 'cubic-bezier(.2, .75, .3, 1)' });
    pageAnimation = incoming;
    incoming.finished.then(() => {
      if (pageAnimation === incoming) stopPageAnimation();
    }, () => {});
  }

  document.addEventListener('click', async (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[data-page-link]');
    if (!link) return;

    event.preventDefault();
    const { href } = link;
    const page = link.dataset.pageLink;
    const from = root.dataset.page;
    const direction = pageDirection(from, page);
    const previous = views.get(from);

    if (direction && !reducedMotion.matches && previous.animate) {
      preparePageChange();
      // Continue from the visible frame if a second link is clicked mid-animation.
      const { opacity, transform } = getComputedStyle(previous);
      stopPageAnimation();
      root.dataset.pageTransition = '';
      const outgoing = previous.animate([
        { opacity, transform },
        { opacity: 0, transform: `translateX(${-direction * 10}px)` },
      ], { duration: 120, easing: 'ease-in', fill: 'forwards' });
      pageAnimation = outgoing;
      try {
        await outgoing.finished;
      } catch {
        return;
      }
      if (pageAnimation !== outgoing) return;
    }

    stopPageAnimation();
    if (href !== location.href) history.pushState(null, '', href);
    if (!direction) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    showPage(page, { scrollToTop: true });
    enterPage(views.get(page), direction);
  });

  // Let the browser restore each history entry's scroll position after the view changes.
  window.addEventListener('popstate', () => {
    stopPageAnimation();
    const page = routes.get(location.pathname);
    if (page && page !== root.dataset.page) {
      const direction = pageDirection(root.dataset.page, page);
      showPage(page);
      enterPage(views.get(page), direction);
    }
  });

  reducedMotion.addEventListener('change', ({ matches }) => {
    if (matches) pageAnimation?.finish();
  });
  window.addEventListener('pagehide', stopPageAnimation);

  onPageChange(root.dataset.page);
}
