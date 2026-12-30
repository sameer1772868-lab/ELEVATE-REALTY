export function formatPrice(value) {
  return value >= 10000000
    ? `₹${(value / 10000000).toFixed(2)} Cr`
    : `₹${(value / 100000).toFixed(1)} L`;
}

export function formatRupeeAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
