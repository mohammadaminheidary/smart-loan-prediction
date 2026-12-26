const decelerationTime = 180;
const minimumSpeed = 0.05;
const releaseWindow = 80;

function trackScroll(element) {
  const position = element.scrollTop;
  return { element, position, appliedPosition: position };
}

function scrollBy(track, distance) {
  const { element } = track;
  if (element.scrollTop !== track.appliedPosition) track.position = element.scrollTop;

  const target = track.position + distance;
  const limit = element.scrollHeight - element.clientHeight;
  // Keep fractional distances across frames even when the browser rounds scrollTop.
  track.position = Math.max(0, Math.min(limit, target));
  element.scrollTo({ top: track.position, behavior: 'instant' });
  track.appliedPosition = element.scrollTop;
  return target - track.position;
}

function scrollFormAndPage({ formScroll, pageScroll }, distance) {
  const remaining = scrollBy(formScroll, distance);
  return remaining ? scrollBy(pageScroll, remaining) : 0;
}

export function initTouchScroll(scroller) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let gesture;
  let momentumFrame;

  function stopScrolling() {
    gesture = undefined;
    if (momentumFrame !== undefined) {
      cancelAnimationFrame(momentumFrame);
      momentumFrame = undefined;
    }
  }

  function continueScrolling(released, speed) {
    const { formScroll, pageScroll } = released;
    let previousTime = performance.now();

    function animate(time) {
      momentumFrame = undefined;
      if (reducedMotion.matches || scroller.scrollTop !== formScroll.appliedPosition
        || pageScroll.element.scrollTop !== pageScroll.appliedPosition) return;

      const elapsed = Math.max(0, time - previousTime);
      previousTime += elapsed;
      const decay = Math.exp(-elapsed / decelerationTime);
      const unconsumed = scrollFormAndPage(released, speed * decelerationTime * (1 - decay));
      speed *= decay;

      if (!unconsumed && Math.abs(speed) >= minimumSpeed) {
        momentumFrame = requestAnimationFrame(animate);
      }
    }

    momentumFrame = requestAnimationFrame(animate);
  }

  scroller.addEventListener('touchstart', ({ touches, timeStamp }) => {
    stopScrolling();
    const touch = touches[0];
    gesture = touches.length === 1
      ? { id: touch.identifier, x: touch.clientX, y: touch.clientY, time: timeStamp, speed: 0, dragging: false }
      : undefined;
  }, { passive: true });

  scroller.addEventListener('touchmove', (event) => {
    const { touches } = event;
    if (!gesture || !event.cancelable || touches.length !== 1 || touches[0].identifier !== gesture.id) {
      gesture = undefined;
      return;
    }

    const touch = touches[0];
    const deltaY = gesture.y - touch.clientY;
    if (!gesture.dragging) {
      const deltaX = Math.abs(gesture.x - touch.clientX);
      if (Math.max(deltaX, Math.abs(deltaY)) < 8) return;
      if (deltaX >= Math.abs(deltaY)) {
        gesture = undefined;
        return;
      }
      gesture.dragging = true;
      gesture.formScroll = trackScroll(scroller);
      gesture.pageScroll = trackScroll(document.scrollingElement);
    }

    // Keep one continuous movement across the form boundary, including momentum.
    event.preventDefault();
    gesture.y = touch.clientY;
    scrollFormAndPage(gesture, deltaY);
    const elapsed = Math.max(8, event.timeStamp - gesture.time);
    const speed = Math.max(-2.5, Math.min(2.5, deltaY / elapsed));
    gesture.speed = Math.sign(speed) === Math.sign(gesture.speed)
      ? 0.35 * gesture.speed + 0.65 * speed
      : speed;
    gesture.time = event.timeStamp;
  }, { passive: false });

  scroller.addEventListener('touchend', ({ touches, timeStamp }) => {
    const released = gesture;
    gesture = undefined;
    if (!released?.dragging || touches.length || reducedMotion.matches) return;

    const idleTime = Math.max(0, timeStamp - released.time);
    const speed = released.speed * Math.exp(-idleTime / releaseWindow);
    if (idleTime <= releaseWindow && Math.abs(speed) >= minimumSpeed) continueScrolling(released, speed);
  }, { passive: true });

  scroller.addEventListener('touchcancel', stopScrolling, { passive: true });
  document.addEventListener('pointerdown', stopScrolling, { passive: true, capture: true });
  document.addEventListener('wheel', stopScrolling, { passive: true, capture: true });
  document.addEventListener('keydown', stopScrolling, { capture: true });

  return stopScrolling;
}
