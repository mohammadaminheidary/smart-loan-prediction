export function initReadingProgress(page) {
  const rail = page.querySelector('.insights-rail');
  const track = rail.querySelector('[data-insights-track]');
  const meter = rail.querySelector('[role="progressbar"]');
  const sections = [...track.querySelectorAll('a[href^="#"]')].map((link) => ({
    link,
    section: page.querySelector(link.hash),
  }));
  const scroller = document.scrollingElement;
  let format;
  let frame;

  function update() {
    frame = undefined;
    if (page.hidden) return;

    const { scrollTop, scrollHeight, clientHeight } = scroller;
    const travel = Math.max(1, scrollHeight - clientHeight);
    const progress = Math.max(0, Math.min(1, scrollTop / travel));
    rail.style.setProperty('--reading-progress', progress * 100 + '%');
    const percentage = Math.round(progress * 100);
    meter.setAttribute('aria-valuenow', percentage);
    meter.textContent = format.format(percentage / 100);

    const trackHeight = track.clientHeight;
    // Leave room between targets even when two headings are close to the bottom.
    const gap = Math.min(25, trackHeight / sections.length);
    const available = trackHeight - gap * (sections.length - 1);
    let current;
    sections.forEach(({ section, link }, index) => {
      const headingTop = section.getBoundingClientRect().top;
      const anchor = scrollTop + headingTop - parseFloat(getComputedStyle(section).scrollMarginTop);
      const ratio = Math.max(0, Math.min(1, anchor / travel));
      link.style.setProperty('--section-point', ratio * available + index * gap + 'px');
      if (headingTop <= 96 || progress === 1) current = link;
    });
    for (const { link } of sections) {
      if (link === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function schedule() {
    if (!page.hidden && frame === undefined) frame = requestAnimationFrame(update);
  }

  function renderLanguage() {
    format = new Intl.NumberFormat(document.documentElement.lang, { style: 'percent' });
    schedule();
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  const observer = new ResizeObserver(schedule);
  observer.observe(page);
  renderLanguage();

  return {
    schedule,
    renderLanguage,
    destroy() {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
