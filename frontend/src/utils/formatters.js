const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  CAD: 'CA$',
  EUR: '€'
};

export function formatMoney(amount, currency = 'INR') {
  const num = Number(amount || 0);
  const symbol = CURRENCY_SYMBOLS[currency] || '₹';
  const absFormatted = Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
  return `${num < 0 ? '-' : ''}${symbol}${absFormatted}`;
}

export function formatDate(dateInput) {
  if (!dateInput) return '-';
  return new Date(dateInput).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export const EXPENSE_CATEGORIES = [
  { value: 'food', label: 'Food & Dining', color: '#f97316' },
  { value: 'travel', label: 'Travel & Stay', color: '#3b82f6' },
  { value: 'rent', label: 'Rent & Housing', color: '#8b5cf6' },
  { value: 'utilities', label: 'Utilities & Bills', color: '#06b6d4' },
  { value: 'shopping', label: 'Shopping', color: '#ec4899' },
  { value: 'entertainment', label: 'Entertainment', color: '#eab308' },
  { value: 'other', label: 'Other', color: '#64748b' }
];

export const GROUP_CATEGORIES = [
  { value: 'trip', label: 'Trip' },
  { value: 'home', label: 'Home / Flat' },
  { value: 'friends', label: 'Friends' },
  { value: 'office', label: 'Office' },
  { value: 'other', label: 'Other' }
];

export function getCategoryMeta(cat) {
  return EXPENSE_CATEGORIES.find((c) => c.value === cat) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}
