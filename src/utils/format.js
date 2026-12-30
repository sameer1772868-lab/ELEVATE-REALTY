export function formatPrice(value) {
  return value >= 10000000
    ? `₹${(value / 10000000).toFixed(2)} Cr`
    : `₹${(value / 100000).toFixed(1)} L`;
}
