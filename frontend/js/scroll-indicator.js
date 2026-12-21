const hideDelay = 450;

export function initScrollIndicator(scroller, indicator) {
  const thumb = indicator.firstElementChild;
  const scrollTarget = scroller === document.scrollingElement ? document : scroller;
  let frame;
  let hideTimer;
  let drag;

  function updateThumb() {
    frame = undefined;
    const range = scroller.scrollHeight - scroller.clientHeight;
    const trackHeight = indicator.clientHeight;
    const height = Math.min(trackHeight, Math.max(20, trackHeight * scroller.clientHeight / scroller.scrollHeight));
    const travel = trackHeight - height;
    if (range <= 0 || travel <= 0) {
      indicator.removeAttribute('data-scrolling');
      return;
    }

    const progress = Math.max(0, Math.min(1, scroller.scrollTop / range));
    thumb.style.height = `${height}px`;
    thumb.style.transform = `translateY(${progress * travel}px)`;
    indicator.setAttribute('data-scrolling', '');
  }

  function hideAfterPause() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => indicator.removeAttribute('data-scrolling'), hideDelay);
  }

  scrollTarget.addEventListener('scroll', () => {
    if (frame === undefined) frame = requestAnimationFrame(updateThumb);
    if (!drag) hideAfterPause();
  }, { passive: true });

  const observer = new ResizeObserver(() => {
    if (indicator.hasAttribute('data-scrolling') && frame === undefined) {
      frame = requestAnimationFrame(updateThumb);
    }
  });
  observer.observe(indicator);

  thumb.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const travel = indicator.clientHeight - thumb.getBoundingClientRect().height;
    const range = scroller.scrollHeight - scroller.clientHeight;
    if (travel <= 0 || range <= 0) return;

    event.preventDefault();
    clearTimeout(hideTimer);
    drag = { y: event.clientY, top: scroller.scrollTop, ratio: range / travel };
    thumb.setPointerCapture(event.pointerId);
  });

  thumb.addEventListener('pointermove', (event) => {
    if (drag) scroller.scrollTo({ top: drag.top + (event.clientY - drag.y) * drag.ratio, behavior: 'instant' });
  });

  thumb.addEventListener('lostpointercapture', () => {
    drag = undefined;
    hideAfterPause();
  });

  // Keep native scrollbars available until the indicator is ready.
  scroller.setAttribute('data-scroll-indicator', '');
}
