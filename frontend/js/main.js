
const root = document.documentElement;
const themeToggle = document.querySelector('#theme-toggle');

const information = document.querySelector('#information');
const predictionLink = document.querySelector('nav [href="#prediction"]');
const dialogTitle = document.querySelector('#dialog-title');
const dialogCopy = document.querySelector('#dialog-copy');
let dialogTrigger;

function renderTheme() {
  const light = root.dataset.theme === 'light';
  themeToggle.setAttribute('aria-label', (light ? 'Switch to dark mode' : 'Switch to light mode'));
}
themeToggle.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('smart-loan-theme', root.dataset.theme); } catch {}
  renderTheme();
});

document.querySelectorAll('[data-dialog]').forEach((button) => {
  button.addEventListener('click', () => {
    dialogTrigger = button;
    const key = button.dataset.dialog;
    dialogTitle.textContent = (key === 'insights' ? 'Model Insights' : 'About');
    dialogCopy.textContent = (key === 'insights' ? 'Model details are under development.' : 'Smart Loan is a loan eligibility dashboard.');
    predictionLink.removeAttribute('aria-current');
    button.dataset.active = '';
    information.showModal();
  });
});
document.querySelector('#close-dialog').addEventListener('click', () => information.close());
information.addEventListener('close', () => {
  dialogTrigger.removeAttribute('data-active');
  predictionLink.setAttribute('aria-current', 'page');
});

renderTheme();
