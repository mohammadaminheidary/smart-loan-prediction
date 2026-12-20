# Smart Loan Prediction Frontend

Use Node.js 20.19+ on the 20.x line or Node.js 22.12 or newer. Install the frontend
dependencies once from the project root.

```sh
cd frontend
npm ci
```

To start the frontend and open it in your default browser, run
`python3 run.py` from the project root. On Windows, use `py run.py`.
Press Ctrl+C in the terminal to stop the server.

To start Vite manually, run the following from `frontend/` and open the local
URL printed in the terminal.

```sh
npm run dev
```

To build and preview the production output, run the following from `frontend/`.

```sh
npm run build
npm run preview
```

Vite uses the [Tailwind CSS plugin](https://tailwindcss.com/docs/installation/using-vite)
to compile `css/style.css`. The JavaScript entry point is `js/main.js`.
`js/charts.js` registers and exports the [Chart.js doughnut chart components](https://www.chartjs.org/docs/latest/getting-started/integration.html).
