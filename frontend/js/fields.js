export const ratioRanges = {
  debt_to_income_ratio: [0.002, 0.8],
  loan_to_income_ratio: [0.008, 2.001],
  payment_to_income_ratio: [0.003, 0.667],
};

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
  { name: 'current_debt', type: 'number', min: 0, observed: [76, 163344] },
  {
    name: 'defaults_on_file',
    type: 'radio',
    options: [{ value: 1, label: 'yes' }, { value: 0, label: 'no' }],
  },
  { name: 'delinquencies_last_2yrs', type: 'number', min: 0, integer: true, observed: [0, 9] },
  { name: 'derogatory_marks', type: 'number', min: 0, integer: true, observed: [0, 4] },
];

const loanRequestFields = [
  {
    name: 'product_type',
    type: 'select',
    options: ['Credit Card', 'Line of Credit', 'Personal Loan'].map((value) => ({ value, label: value })),
  },
  {
    name: 'loan_intent',
    type: 'select',
    options: ['Business', 'Debt Consolidation', 'Education', 'Home Improvement', 'Medical', 'Personal']
      .map((value) => ({ value, label: value })),
  },
  { name: 'loan_amount', type: 'number', min: 0, positive: true, observed: [500, 100000] },
  { name: 'interest_rate', type: 'number', min: 0, observed: [6.02, 23] },
  { name: 'payment_to_income_ratio', type: 'computed', min: 0, observed: ratioRanges.payment_to_income_ratio },
];

export const stages = [
  { key: 'personal', icon: 'user-round', fields: personalFields },
  { key: 'financial', icon: 'wallet', fields: financialFields },
  { key: 'loanRequest', icon: 'file-text', fields: loanRequestFields },
];
