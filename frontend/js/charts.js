import { ArcElement, Chart, DoughnutController } from 'chart.js';

Chart.register(DoughnutController, ArcElement);

const FILL_DURATION = 1100;

export function createGauge(canvas, renderValue) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let target;
  let displayed;
  let frame;
  let glint = 0;

  const chart = new Chart(canvas, {
    type: 'doughnut',
    data: { labels: [], datasets: [{ data: [0, 1], borderWidth: 0, borderRadius: 8 }] },
    plugins: [{
      id: 'gaugeGlint',
      afterDatasetsDraw(chart) {
        if (!glint || !displayed) return;
        const { ctx } = chart;
        const arc = chart.getDatasetMeta(0).data[0];
        const thickness = arc.outerRadius - arc.innerRadius;
        const radius = arc.innerRadius + thickness / 2;
        if (radius <= 0) return;
        const span = arc.endAngle - arc.startAngle;
        const angle = arc.endAngle - Math.min(span / 2, thickness / (2 * radius));
        const size = Math.min(thickness / 6, span * radius / 4);

        ctx.save();
        ctx.globalAlpha = glint;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(arc.x + Math.cos(angle) * radius, arc.y + Math.sin(angle) * radius, size, 0, 2 * Math.PI);
        ctx.fill();
        ctx.restore();
      },
    }],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      events: [],
      rotation: -90,
      circumference: 180,
      cutout: '88%',
    },
  });

  function draw(probability, highlight = 0) {
    displayed = probability;
    glint = highlight;
    const fraction = probability ?? 0;
    const [dataset] = chart.data.datasets;
    dataset.data[0] = fraction;
    dataset.data[1] = 1 - fraction;
    const [filled, remaining] = chart.getDatasetMeta(0).data;
    if (filled && remaining) {
      // The layout stays fixed during the sweep. Move only the boundary between the arcs.
      const span = remaining.endAngle - filled.startAngle;
      filled.circumference = span * fraction;
      remaining.circumference = span * (1 - fraction);
      remaining.startAngle = filled.endAngle = filled.startAngle + filled.circumference;
      chart.draw();
    }
    renderValue(probability, target);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = undefined;
  }

  function finish() {
    stop();
    draw(target);
  }

  function onMotionChange() {
    if (reducedMotion.matches && frame !== undefined) finish();
  }

  reducedMotion.addEventListener('change', onMotionChange);

  return {
    update(probability, approvalLabel, remainingLabel) {
      const style = getComputedStyle(canvas);
      const track = style.getPropertyValue('--gauge-track').trim();
      const accent = style.getPropertyValue('--accent').trim();
      chart.data.labels = [approvalLabel, remainingLabel];
      chart.data.datasets[0].backgroundColor = [accent, track];
      chart.update('none');
      if (probability === target) {
        draw(displayed, glint);
        return;
      }

      stop();
      target = probability;
      if (!target || reducedMotion.matches) {
        finish();
        return;
      }

      draw(0);
      let start;
      function animate(now) {
        start ??= now;
        const progress = Math.min(1, (now - start) / FILL_DURATION);
        if (progress === 1) {
          finish();
          return;
        }
        const eased = progress * progress * (3 - 2 * progress);
        // Use one interpolated value for the arc and its percentage readout.
        draw(probability * eased, 0.65 * Math.sin(Math.PI * progress));
        frame = requestAnimationFrame(animate);
      }
      frame = requestAnimationFrame(animate);
    },
    destroy() {
      stop();
      reducedMotion.removeEventListener('change', onMotionChange);
      chart.destroy();
    },
  };
}
