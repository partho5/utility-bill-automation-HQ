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
  const now = new Date();
  const due = new Date(dueDate);
  const daysUntilDue = daysBetween(now, due);

  if (daysUntilDue > daysBeforeDue) return false;
  if (!lastCheckedAt) return true;

  const lastChecked = new Date(lastCheckedAt);
  const hoursSinceCheck = (now - lastChecked) / (1000 * 60 * 60);

  return hoursSinceCheck >= 24;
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
