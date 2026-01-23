/**
 * Calculate days difference between two dates
 */
function daysBetween(date1, date2) {
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.round((date2 - date1) / oneDay);
}

/**
 * Check if action is needed based on days before due date
 */
function shouldCheckBill(dueDate, lastCheckedAt, daysBeforeDue) {
  // If no due date, we should check the bill
  if (!dueDate) return true;

  const now = new Date();
  const due = new Date(dueDate);
  const daysUntilDue = daysBetween(now, due);

  // If due date is too far in the future, no need to check
  if (daysUntilDue > daysBeforeDue) {
    console.log(`Return false: Due date (${daysUntilDue} days away) is further than the threshold (${daysBeforeDue} days).`);
    return false;
  }

  // If never checked before, should check now
  if (!lastCheckedAt) return true;

  // Check if 24 hours have passed since last check
  const lastChecked = new Date(lastCheckedAt);
  const hoursSinceCheck = (now - lastChecked) / (1000 * 60 * 60);

  const isExpired = hoursSinceCheck >= 24;
  if (!isExpired) {
    console.log(`Return false: Only ${hoursSinceCheck.toFixed(2)} hours passed since last check (24h required).`);
  }

  return isExpired;
}

/**
 * Check if alert should be sent based on days before due date
 */
function shouldSendAlert(dueDate, lastAlertSentAt, daysBeforeDue) {
  const now = new Date();
  const due = new Date(dueDate);
  const daysUntilDue = daysBetween(now, due);

  if (daysUntilDue !== daysBeforeDue) return false;
  if (!lastAlertSentAt) return true;

  return false; // Already sent for this cycle
}

/**
 * Format date for display
 */
function formatDate(date) {
  return new Date(date).toLocaleDateString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
}

module.exports = {
  daysBetween,
  shouldCheckBill,
  shouldSendAlert,
  formatDate
};
