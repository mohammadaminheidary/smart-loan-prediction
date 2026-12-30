export function initReadingProgress(page) {
  const rail = page.querySelector('.insights-rail');
  const paths = rail.querySelectorAll('[data-insights-path]');
  const fill = rail.querySelector('[data-insights-fill]');
  const markerGroup = rail.querySelector('[data-insights-markers]');
  const sections = [...page.querySelectorAll('.insights-topic')].map((heading) => {
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    marker.setAttribute('r', 4);
    marker.classList.add('insights-rail-marker');
    markerGroup.append(marker);
    return { heading, marker, center: 0 };
  });
  const scroller = document.scrollingElement;
  let frame;
  let needsMeasure = true;
  let height;

  function measure() {
    const bounds = rail.getBoundingClientRect();
    height = bounds.height;
    const axis = bounds.width / 2;
    const direction = document.documentElement.dir === 'rtl' ? -1 : 1;
    const inset = axis + direction * 9;
    const path = ['M ' + axis + ' 0'];

    for (const section of sections) {
      const { heading, marker } = section;
      const lineHeight = parseFloat(getComputedStyle(heading).lineHeight);
      const y = heading.getBoundingClientRect().top - bounds.top + lineHeight / 2;
      section.center = y;
      marker.setAttribute('cx', inset);
      marker.setAttribute('cy', y);
      path.push(
        'L ' + axis + ' ' + (y - 26),
        'C ' + axis + ' ' + (y - 13) + ' ' + inset + ' ' + (y - 13) + ' ' + inset + ' ' + y,
        'C ' + inset + ' ' + (y + 13) + ' ' + axis + ' ' + (y + 13) + ' ' + axis + ' ' + (y + 26),
      );
    }

    path.push('L ' + axis + ' ' + height);
    const curve = path.join(' ');
    for (const line of paths) line.setAttribute('d', curve);
    needsMeasure = false;
  }

  function update() {
    frame = undefined;
    if (page.hidden) return;
    if (needsMeasure) measure();

    const { scrollTop, scrollHeight, clientHeight } = scroller;
    const travel = Math.max(1, scrollHeight - clientHeight);
    const progress = Math.max(0, Math.min(1, scrollTop / travel));
    const end = height * progress;

    fill.setAttribute('height', end);
    rail.setAttribute('aria-valuenow', Math.round(progress * 100));
    for (const { marker, center } of sections) marker.toggleAttribute('data-reached', center <= end);
  }

  function scheduleFrame() {
    if (!page.hidden && frame === undefined) frame = requestAnimationFrame(update);
  }

  function schedule() {
    needsMeasure = true;
    scheduleFrame();
  }

  window.addEventListener('scroll', scheduleFrame, { passive: true });
  window.addEventListener('resize', schedule);
  const observer = new ResizeObserver(schedule);
  observer.observe(rail);
  for (const { heading } of sections) observer.observe(heading);

  return {
    schedule,
    destroy() {
      window.removeEventListener('scroll', scheduleFrame);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
