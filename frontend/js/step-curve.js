export function createStepCurve(container, tracks, points) {
  const namespace = 'http://www.w3.org/2000/svg';
  const curve = document.createElementNS(namespace, 'svg');
  const completed = document.createElementNS(namespace, 'path');
  const remaining = document.createElementNS(namespace, 'path');
  curve.classList.add('step-curve');
  curve.setAttribute('aria-hidden', 'true');
  completed.classList.add('step-curve-completed');
  curve.append(remaining, completed);
  tracks[0].before(curve);

  let release;

  function stop() {
    release?.();
    release = undefined;
  }

  function lift(point) {
    stop();

    // Physical coordinates keep the same curve in both reading directions.
    const { left, right } = tracks[0].getBoundingClientRect();
    const endTrack = tracks.at(-1).getBoundingClientRect();
    const rtl = getComputedStyle(container).direction === 'rtl';
    const start = rtl ? right - left : 0;
    const end = (rtl ? endTrack.left : endTrack.right) - left;
    const center = (element) => {
      const bounds = element.getBoundingClientRect();
      return bounds.left + bounds.width / 2 - left;
    };
    const index = points.indexOf(point);
    const peak = center(point);
    const before = index > 0 ? center(points[index - 1]) : start;
    const after = index + 1 < points.length ? center(points[index + 1]) : end;
    const incomingControl = (before + peak) / 2;
    const outgoingControl = (peak + after) / 2;

    function draw(height) {
      const tip = 0.5 - height;
      completed.setAttribute('d', `M ${start} .5 H ${before} C ${incomingControl} .5 ${incomingControl} ${tip} ${peak} ${tip}`);
      remaining.setAttribute('d', `M ${peak} ${tip} C ${outgoingControl} ${tip} ${outgoingControl} .5 ${after} .5 H ${end}`);
      point.style.translate = `0 ${-height}px`;
    }

    draw(0);
    container.dataset.bending = '';
    const started = performance.now();
    let frame;
    function animate(now) {
      const elapsed = Math.min(1, (now - started) / 480);
      if (elapsed === 1) {
        stop();
        return;
      }
      draw(7 * Math.sin(Math.PI * elapsed) ** 2);
      frame = requestAnimationFrame(animate);
    }
    release = () => {
      cancelAnimationFrame(frame);
      container.removeAttribute('data-bending');
      point.style.removeProperty('translate');
    };
    frame = requestAnimationFrame(animate);
  }

  return { lift, stop };
}
