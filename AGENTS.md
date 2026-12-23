# Smart Loan Prediction Dashboard

## Protected branches

Do not change the remote `main` or `develop` branches, their files, or their settings without first explaining the proposed action and obtaining the user's explicit permission. This includes pushes, merges, renames, and deletions. Reading them is allowed.

## Scope

Build the dashboard in `frontend/` for the existing Smart Loan Prediction project.
Inspect the current frontend and model input contract before implementing it.
Keep changes focused on the dashboard. Preserve the training code, datasets, and
saved models unless the user requests changes to them.

## Current phase

- Implement and run only the frontend dashboard for now.
- Use clearly labeled mock data for predictions. Keep the mock data and
  prediction provider in a separate JavaScript module so they can later be
  replaced by an API client.
- Define the expected request and response shapes for future integration.
  Do not implement or modify the backend or connect to a live API in this phase.
- Verify that the dashboard runs locally with the mock prediction flow,
  responsive layouts, and both languages. Document how to start it.
- Wait for a new user request before starting backend implementation.

## Technology

- Use semantic HTML and Tailwind CSS for layout, spacing, typography, colors,
  states, and responsive styles.
- Use custom CSS only where Tailwind utilities are insufficient or unclear,
  such as specific RTL behavior and Chart.js container styling. Keep it small
  and document unusual rules.
- Use JavaScript ES modules with `type="module"`. Separate initialization,
  form handling, validation, translations, charts, and API communication into
  focused modules under `frontend/js/` as needed.
- Use Chart.js for data visualizations. Install dependencies locally and provide
  reproducible build instructions for Tailwind and JavaScript dependencies.
  Avoid relying on development CDN scripts in the finished dashboard.
- Use the existing HTML, CSS, and JavaScript structure. Add tooling only when
  needed for the chosen build workflow.

## Icons

- Select icons from [Icônes](https://icones.js.org/). Prefer one consistent
  collection, such as Lucide, and match stroke weight and size across the UI.
- Download each selected SVG into `frontend/assets/icons/<collection>/` with
  a descriptive filename, such as `lucide/arrow-left.svg`.
- Icônes documents the individual SVG endpoint at
  `https://api.iconify.design/{prefix}/{name}.svg`. Verify the icon name and
  collection license before downloading. Keep source and license information
  with the assets and include attribution where required.
- Reference the local assets in the UI. Do not depend on a remote icon API at
  runtime. Use inline local SVG or a CSS mask when an icon needs to inherit
  the surrounding text color.
- Give icon-only buttons accessible names. Hide decorative icons from
  assistive technology.

## Visual design

- Create a coherent financial dashboard with a clear hierarchy between the
  page title, application form, and prediction result.
- Avoid repetitive AI-style layouts made of identical cards. Use sections,
  aligned fields, whitespace, dividers, and typography to group related
  content. Reserve bordered panels for areas that need separation.
- Use a restrained color palette with one primary accent. Keep status colors
  readable and pair them with text. Avoid decorative gradients, oversized
  icons, excessive shadows, and filler statistics.
- Make the prediction action clear. Show loading, validation, error, and
  result states when applicable. Label sample data and simulated results
  explicitly.

## Responsive layout

- Design for mobile, tablet, and desktop. Use Tailwind breakpoints to reflow
  form fields and move the result below the form on narrow screens.
- Avoid horizontal page overflow. Keep controls readable and touch targets
  comfortably sized. Charts should resize with their containers.
- Support keyboard navigation, visible focus states, associated field labels,
  and sufficient text contrast.

## English and Persian

- Support English and Persian throughout the interface, including labels,
  options, validation messages, status text, chart labels, and accessible names.
- Provide a language switch. Update the document's `lang` and `dir` attributes
  to `en` / `ltr` or `fa` / `rtl`. Keep translations in a shared module.
- Use logical spacing and alignment utilities such as `start`, `end`,
  `ms-*`, and `me-*` where appropriate. Verify the layout in both directions.
- Mirror directional icons such as back and next arrows when direction
  changes. Keep non-directional icons, such as search and user, unchanged.
- Keep numeric values and API field names unambiguous in both languages.
  Format displayed numbers with `Intl.NumberFormat` and send numeric values
  to the API in the expected format.

## Form and prediction

- The model uses 18 raw features. Check `src/main.ipynb` and
  `src/tuning.py` for the current preprocessing and feature order.
  Keep API field names separate from translated labels.
- Group fields into personal and employment details, financial and credit
  details, and loan details. Use select controls for the known categories.
- Compute debt-to-income and loan-to-income ratios from current debt or loan
  amount divided by annual income. Handle zero or missing income. Keep the
  payment-to-income ratio editable until its calculation is documented.
- Validate required fields and numeric ranges. Treat observed dataset ranges
  as guidance, and clearly flag values outside the model's training range.
- Inspect the backend before choosing an endpoint. Keep requests in an API
  module and handle failures without showing a fabricated prediction.
- Display approval probability and the predicted class using the model's
  threshold. Explain that the result is decision support and does not
  constitute a formal lending decision.
- Avoid logging applicant financial data.

## Chart.js

- Use charts to explain meaningful values, such as approval probability or
  financial ratios. Do not invent historical series or dashboard metrics.
- Update existing chart instances when values or language change. Destroy
  instances when their canvas is removed.
- Use responsive containers and provide a text equivalent for chart values.
  Check chart labels, number formatting, and legend placement in both
  languages.

## Verification

- Check the dashboard at mobile, tablet, and desktop widths in both English
  and Persian.
- Verify field validation, ratio calculations, language switching, icon
  direction, chart updates, and prediction error handling.
- Check keyboard navigation and the browser console. Document the commands
  needed to build and serve the frontend.
