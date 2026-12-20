const personalFields = [
  { name: 'age', type: 'number', min: 18, integer: true, observed: [18, 70] },
  {
    name: 'occupation_status',
    type: 'select',
    options: ['Employed', 'Self-Employed', 'Student'].map((value) => ({ value, label: value })),
  },
  { name: 'years_employed', type: 'number', min: 0, observed: [0, 39.9] },
  { name: 'credit_score', type: 'number', min: 300, max: 850, integer: true, observed: [348, 850] },
  { name: 'credit_history_years', type: 'number', min: 0, observed: [0, 30] },
];

const financialFields = [
  { name: 'annual_income', type: 'number', min: 0, positive: true, observed: [15000, 250000] },
  { name: 'savings_assets', type: 'number', min: 0, observed: [0, 300000] },
  { name: 'current_debt', type: 'number', min: 0, observed: [60, 163344] },
  {
    name: 'defaults_on_file',
    type: 'radio',
    options: [{ value: 1, label: 'yes' }, { value: 0, label: 'no' }],
  },
  { name: 'delinquencies_last_2yrs', type: 'number', min: 0, integer: true, observed: [0, 9] },
  { name: 'derogatory_marks', type: 'number', min: 0, integer: true, observed: [0, 4] },
];

export const stages = [
  { key: 'personal', icon: 'user-round', fields: personalFields },
  { key: 'financial', icon: 'wallet', fields: financialFields },
  {
    key: 'loanRequest',
    icon: 'file-text',
    pendingFields: ['product_type', 'loan_intent', 'loan_amount', 'interest_rate', 'payment_to_income_ratio'],
    derived: ['debt_to_income_ratio', 'loan_to_income_ratio'],
  },
];
