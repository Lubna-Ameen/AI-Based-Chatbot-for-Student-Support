function creditProgressPercentage(earnedUnits, remainingUnits) {
  const total = earnedUnits + remainingUnits;
  if (!Number.isSafeInteger(earnedUnits) || earnedUnits < 0 || !Number.isSafeInteger(remainingUnits) ||
      remainingUnits < 0 || !Number.isSafeInteger(total) || total <= 0) return null;
  return remainingUnits === 0 ? 100 : Math.min(99.99, Math.round(earnedUnits / total * 10000) / 100);
}

module.exports = { creditProgressPercentage };
