import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SMART_LOAN_PLAYWRIGHT || 'playwright');
const baseUrl = process.env.SMART_LOAN_DASHBOARD_URL || 'http://127.0.0.1:5173';
const sample = JSON.parse(readFileSync(new URL('./fixtures/loan_application.json', import.meta.url)));
const modelIds = ['baseline', 'tuned_joblib', 'tuned_npz'];
const sizes = [
  { name: 'mobile', width: 390, height: 844, isMobile: true },
  { name: 'tablet', width: 834, height: 1112, isMobile: true },
  { name: 'desktop', width: 1440, height: 1000, isMobile: false },
];
const copy = {
  en: { success: 'Prediction complete.', unavailable: 'unavailable', cancelled: 'Prediction cancelled.', timeout: 'timed out', approved: 'Approved', declined: 'Declined' },
  fa: { success: 'پیش‌بینی انجام شد.', unavailable: 'در دسترس نیست', cancelled: 'پیش‌بینی لغو شد.', timeout: 'زمان درخواست', approved: 'تأیید', declined: 'رد' },
};
const cases = [
  {},
  { occupation_status: 'Self-Employed', product_type: 'Line of Credit', loan_intent: 'Home Improvement' },
  { credit_score: 600, annual_income: 40000, current_debt: 24000, loan_amount: 30000, delinquencies_last_2yrs: 2, interest_rate: 16 },
  { occupation_status: 'Student', years_employed: 1, product_type: 'Credit Card', loan_intent: 'Personal' },
  { age: 73, annual_income: 80000, current_debt: 16000, loan_amount: 24000 },
];
const personal = ['age', 'occupation_status', 'years_employed', 'credit_score', 'credit_history_years'];
const financial = ['annual_income', 'savings_assets', 'current_debt', 'defaults_on_file', 'delinquencies_last_2yrs', 'derogatory_marks'];
const loan = ['product_type', 'loan_intent', 'loan_amount', 'interest_rate'];

async function applicationFields(page, names, application) {
  for (const name of names) {
    const value = application[name];
    const field = page.locator(`#${name}`);
    if (name === 'defaults_on_file') await field.locator(`label:has([value="${value}"])`).click();
    else if (typeof value === 'string') await field.selectOption(value);
    else await field.fill(String(value));
  }
}

async function submit(page) {
  const [response] = await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/api/predict')),
    page.locator('#next').press('Enter'),
  ]);
  assert.equal(response.status(), 200);
  return response.json();
}

async function holdPrediction(page) {
  let markIntercepted;
  let release;
  const intercepted = new Promise((resolve) => { markIntercepted = resolve; });
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/api/predict', async (route) => {
    markIntercepted();
    await held;
    await route.abort().catch(() => {});
  }, { times: 1 });
  return { intercepted, release };
}

async function waitText(page, selector, text) {
  await page.waitForFunction(([selector, text]) => document.querySelector(selector).textContent.includes(text), [selector, text]);
}

async function percent(page, value, language) {
  return page.evaluate(([value, language]) => new Intl.NumberFormat(language, {
    style: 'percent', maximumFractionDigits: 2,
  }).format(value), [value, language]);
}

async function gaugeHasAccent(page, selector) {
  await page.waitForFunction((selector) => {
    const canvas = document.querySelector(selector);
    if (!canvas.width) return false;
    const hex = getComputedStyle(canvas).getPropertyValue('--accent').trim().slice(1);
    const red = Number.parseInt(hex.slice(0, 2), 16);
    const green = Number.parseInt(hex.slice(2, 4), 16);
    const blue = Number.parseInt(hex.slice(4, 6), 16);
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === red && pixels[i + 1] === green && pixels[i + 2] === blue && pixels[i + 3] === 255) return true;
    }
    return false;
  }, selector);
}

async function layout(page, size, language) {
  await page.evaluate(() => Promise.all(
    [...document.querySelectorAll('main section')]
      .flatMap((panel) => panel.getAnimations())
      .map((animation) => animation.finished.catch(() => {})),
  ));
  const direction = language === 'fa' ? 'rtl' : 'ltr';
  assert.equal(await page.locator('html').getAttribute('dir'), direction);
  const dimensions = await page.evaluate(() => {
    const applicant = document.querySelector('main section[aria-labelledby="applicant-title"]');
    const resultPanel = document.querySelector('#prediction-result');
    const form = applicant.getBoundingClientRect();
    const result = resultPanel.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      resultHidden: resultPanel.hidden,
      stacked: result.top >= form.bottom,
      beside: Math.abs(form.top - result.top) < 2,
      formLeft: form.left,
      resultLeft: result.left,
    };
  });
  assert.equal(dimensions.overflow, false);
  if (dimensions.resultHidden) return;
  assert.equal(dimensions.stacked, size.name !== 'desktop');
  if (size.name === 'desktop') {
    assert.ok(dimensions.beside);
    assert.equal(dimensions.formLeft > dimensions.resultLeft, language === 'fa');
  }
}

async function verifyCase(browser, size, language, round) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    isMobile: size.isMobile,
    hasTouch: size.isMobile,
    reducedMotion: round === 0 ? 'no-preference' : 'reduce',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  const messages = [];
  const requests = [];
  let inducedFailure = false;
  let inducedFailures = 0;
  page.on('pageerror', (error) => messages.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (inducedFailure && message.text().startsWith('Failed to load resource') && message.text().includes('503')
      && inducedFailures === 0) inducedFailures++;
    else messages.push(message.text());
  });
  page.on('request', (request) => {
    if (request.url().endsWith('/api/predict')) requests.push(request.postDataJSON());
  });

  try {
    const application = { ...sample, ...cases[round] };
    assert.equal((await page.goto(baseUrl)).status(), 200);
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => document.activeElement.matches(':focus-visible')));
    if (language === 'fa') {
      await page.locator('#language-toggle').click();
      await page.waitForFunction(() => document.documentElement.lang === 'fa');
    }
    await layout(page, size, language);
    assert.equal(await page.locator('#prediction-result').isHidden(), true);
    assert.equal(await page.locator('#next').isDisabled(), true);
    const mirrored = await page.locator('#next [data-icon]').evaluate((icon) => getComputedStyle(icon).transform);
    assert.equal(mirrored, language === 'fa' ? 'matrix(-1, 0, 0, 1, 0, 0)' : 'none');

    await page.locator('#age').fill('17');
    assert.equal(await page.locator('#age').getAttribute('aria-invalid'), 'true');
    await applicationFields(page, personal, application);
    await page.locator('#years_employed').fill('90');
    assert.equal(await page.locator('#years_employed').getAttribute('aria-invalid'), 'true');
    assert.equal(await page.locator('#next').isDisabled(), true);
    await page.locator('#years_employed').fill(String(application.years_employed));
    await page.locator('#next').press('Enter');
    await page.locator('#stage-fields[data-stage="financial"]').waitFor();
    const back = await page.locator('#back [data-icon]').evaluate((icon) => getComputedStyle(icon).transform);
    assert.equal(back, mirrored);
    await applicationFields(page, financial, application);
    await page.locator('#annual_income').fill('0');
    assert.equal(await page.locator('#debt-to-income').isHidden(), true);
    assert.equal(await page.locator('#next').isDisabled(), true);
    await page.locator('#back').press('Enter');
    assert.equal(await page.locator('#age').inputValue(), String(application.age));
    await page.locator('#next').press('Enter');
    assert.equal(await page.locator('#annual_income').inputValue(), '');
    await applicationFields(page, financial, application);
    await waitText(page, '#debt-to-income', await percent(page, application.current_debt / application.annual_income, language));
    await page.locator('#next').press('Enter');
    await page.locator('#stage-fields[data-stage="loanRequest"]').waitFor();
    await applicationFields(page, loan, application);
    await waitText(page, '#loan-to-income', await percent(page, application.loan_amount / application.annual_income, language));
    await page.locator('#loan_amount').fill('-1');
    assert.equal(await page.locator('#next').isDisabled(), true);
    assert.equal(requests.length, 0);
    await page.locator('#loan_amount').fill(String(application.loan_amount));
    const ratio = application.loan_amount / application.annual_income / 3;
    const roundedRatio = Math.round(ratio * 1000) / 1000;
    await waitText(page, '#payment_to_income_ratio', await percent(page, roundedRatio, language));

    const model = page.locator('#prediction-model');
    const singles = [];
    for (const id of modelIds) {
      await model.selectOption(id);
      const result = await submit(page);
      await waitText(page, '#result-status', copy[language].success);
      assert.equal(result.predictions.length, 1);
      const [prediction] = result.predictions;
      assert.equal(prediction.model_id, id);
      assert.ok(prediction.approval_probability >= 0 && prediction.approval_probability <= 1);
      const value = await percent(page, prediction.approval_probability, language);
      await waitText(page, '#gauge-accessible-value', value);
      const predictedClass = prediction.predicted_class ? copy[language].approved : copy[language].declined;
      assert.ok((await page.locator('#single-class').textContent()).includes(predictedClass));
      assert.ok((await page.locator('#single-threshold').textContent()).includes(await percent(page, 0.5, language)));
      assert.equal(await page.locator('#comparison').isHidden(), true);
      if (prediction.approval_probability > 0.05) await gaugeHasAccent(page, '#gauge');
      singles.push(prediction);
    }
    if (round === 4) await waitText(page, '#prediction-warnings', language === 'fa' ? 'سن' : 'Age');
    await model.selectOption('all');
    const comparison = await submit(page);
    await waitText(page, '#result-status', copy[language].success);
    assert.deepEqual(comparison.predictions, singles);
    assert.equal(await page.locator('#single-result').isHidden(), true);
    assert.equal(await page.locator('#comparison li canvas').count(), 3);
    for (const [index, prediction] of singles.entries()) {
      const selector = `#comparison li:nth-child(${index + 1})`;
      await waitText(page, selector, await percent(page, prediction.approval_probability, language));
      if (prediction.approval_probability > 0.05) await gaugeHasAccent(page, `${selector} canvas`);
    }
    assert.deepEqual(requests.slice(0, 4).map((request) => request.model_id), [...modelIds, 'all']);
    for (const request of requests.slice(0, 4)) {
      assert.deepEqual(request.application, { ...application, payment_to_income_ratio: roundedRatio });
    }

    const otherLanguage = language === 'fa' ? 'en' : 'fa';
    await page.locator('#language-toggle').click();
    await waitText(page, '#result-status', copy[otherLanguage].success);
    await layout(page, size, otherLanguage);
    await waitText(page, '#comparison li', await percent(page, singles[0].approval_probability, otherLanguage));
    await page.locator('#theme-toggle').click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
    if (singles[0].approval_probability > 0.05) await gaugeHasAccent(page, '#comparison canvas');
    await page.locator('#language-toggle').click();
    await waitText(page, '#result-status', copy[language].success);
    assert.equal(requests.length, 4);

    await page.route('**/api/predict', (route) => {
      inducedFailure = true;
      return route.fulfill({ status: 503, json: { error: { code: 'model_unavailable' } } });
    }, { times: 1 });
    await page.locator('#next').press('Enter');
    await waitText(page, '#result-status', copy[language].unavailable);
    assert.equal(await page.locator('#comparison').isHidden(), true);
    assert.equal(await page.locator('#gauge-value').textContent(), '—');

    const cancelledRequest = await holdPrediction(page);
    await Promise.all([page.locator('#next').press('Enter'), cancelledRequest.intercepted]);
    await page.locator('#cancel-prediction').waitFor();
    await page.locator('#loan-form').evaluate((form) => form.requestSubmit());
    await page.locator('#cancel-prediction').press('Enter');
    await waitText(page, '#result-status', copy[language].cancelled);
    cancelledRequest.release();
    await page.unrouteAll({ behavior: 'wait' });
    assert.equal(requests.length, 6);

    if (round === 0 && size.name === 'desktop' && language === 'en') {
      const timedOutRequest = await holdPrediction(page);
      await Promise.all([page.locator('#next').press('Enter'), timedOutRequest.intercepted]);
      await waitText(page, '#result-status', copy[language].timeout);
      timedOutRequest.release();
      await page.unrouteAll({ behavior: 'wait' });
      assert.equal(await page.locator('#gauge-value').textContent(), '—');

      await page.route('**/api/predict', (route) => route.fulfill({
        status: 200, json: { predictions: singles, warnings: [null] },
      }), { times: 1 });
      const malformed = await submit(page);
      assert.deepEqual(malformed.warnings, [null]);
      await waitText(page, '#result-status', 'could not be loaded');
      assert.equal(await page.locator('#gauge-value').textContent(), '—');
    }

    // A real retry must recover after the induced errors.
    await submit(page);
    await waitText(page, '#result-status', copy[language].success);
    if (round === 4) {
      await page.locator('#loan_amount').fill('500');
      const lowerPaymentLimit = await percent(page, 0.003, language);
      await waitText(page, '#payment_to_income_ratio-message', lowerPaymentLimit);
      const result = await submit(page);
      assert.deepEqual(result.warnings.find(({ field }) => field === 'payment_to_income_ratio'), {
        field: 'payment_to_income_ratio', minimum: 0.003, maximum: 0.667,
      });
      await waitText(page, '#prediction-warnings', lowerPaymentLimit);
    }
    assert.deepEqual(messages, []);
    return inducedFailures;
  } finally {
    await context.close();
  }
}

function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  return { count: sorted.length, median_ms: sorted[Math.ceil(sorted.length / 2) - 1], p95_ms: sorted[Math.ceil(sorted.length * 0.95) - 1] };
}

async function benchmark(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  try {
    await page.goto(baseUrl);
    await applicationFields(page, personal, sample);
    await page.locator('#next').press('Enter');
    await applicationFields(page, financial, sample);
    await page.locator('#next').press('Enter');
    await applicationFields(page, loan, sample);
    for (const mode of ['baseline', 'all']) {
      await page.locator('#prediction-model').selectOption(mode);
      const samples = [];
      for (let index = 0; index < 70; index++) {
        const elapsed = await page.evaluate(() => new Promise((resolve, reject) => {
          const form = document.querySelector('#loan-form');
          const status = document.querySelector('#result-status');
          const observer = new MutationObserver(() => {
            if (!status.textContent.startsWith('Prediction complete')) return;
            observer.disconnect();
            clearTimeout(timeout);
            resolve(performance.now() - start);
          });
          const timeout = setTimeout(() => {
            observer.disconnect();
            reject(new Error(status.textContent));
          }, 7000);
          observer.observe(status, { childList: true, subtree: true });
          const start = performance.now();
          form.requestSubmit();
        }));
        if (index >= 10) samples.push(elapsed);
      }
      console.log(JSON.stringify({ mode, ...summarize(samples) }));
    }
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({
  executablePath: process.env.SMART_LOAN_CHROME || undefined,
  headless: true,
});
try {
  if (process.argv.includes('--benchmark')) {
    await benchmark(browser);
  } else {
    const roundCount = Number(process.env.SMART_LOAN_ROUNDS || '5');
    for (let round = 0; round < roundCount; round++) {
      const cases = sizes.flatMap((size) => ['en', 'fa'].map((language) =>
        verifyCase(browser, size, language, round).catch((error) => {
          throw new Error(`Round ${round + 1}, ${size.name} ${language}`, { cause: error });
        })));
      const outcomes = await Promise.allSettled(cases);
      const errors = outcomes.filter((outcome) => outcome.status === 'rejected');
      if (errors.length) throw new AggregateError(errors.map(({ reason }) => reason), 'Browser checks failed');
      const induced = outcomes.reduce((sum, outcome) => sum + outcome.value, 0);
      console.log(`Round ${round + 1}: PASS, 6 viewport/language combinations, 0 unexpected browser errors, ${induced} expected HTTP 503 console entries`);
    }
  }
} finally {
  await browser.close();
}
