export function initReadingProgress(page) {
  const rail = page.querySelector('.insights-rail');
  const headings = page.querySelectorAll('.insights-topic');
  const scroller = document.scrollingElement;
  let frame;

  function update() {
    frame = undefined;
    if (page.hidden) return;

    const { scrollTop, scrollHeight, clientHeight } = scroller;
    const travel = Math.max(1, scrollHeight - clientHeight);
    const progress = Math.max(0, Math.min(1, scrollTop / travel));
    const bounds = rail.getBoundingClientRect();
    const end = bounds.top + bounds.height * progress;

    rail.style.setProperty('--reading-progress', progress);
    rail.setAttribute('aria-valuenow', Math.round(progress * 100));
    for (const heading of headings) {
      const marker = getComputedStyle(heading, '::before');
      const center = heading.getBoundingClientRect().top + parseFloat(marker.top);
      heading.toggleAttribute('data-insights-reached', center <= end);
    }
  }

  function schedule() {
    if (!page.hidden && frame === undefined) frame = requestAnimationFrame(update);
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  const observer = new ResizeObserver(schedule);
  observer.observe(page);

  return {
    schedule,
    destroy() {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
