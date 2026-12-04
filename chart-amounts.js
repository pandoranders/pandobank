const compactAmounts = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, useGrouping: false });

export function formatChartAmount(amount) {
  const magnitude = Math.abs(amount);
  const units = [
    { divisor: 1e9, suffix: 'B' },
    { divisor: 1e6, suffix: 'M' },
    { divisor: 1e3, suffix: 'k' }
  ];
  const unit = units.find(({ divisor }) => magnitude >= divisor);
  return unit ? compactAmounts.format(amount / unit.divisor) + unit.suffix : compactAmounts.format(amount);
}
