const { formatDate } = require('../../utils/dateHelper');

/**
 * Generate tenant alert message
 */
function tenantAlertMessage(billData) {
  const { serviceType, balance, dueDate, propertyName } = billData;

  const serviceNames = {
    gas: 'Gas',
    electricity: 'Luz',
    water: 'Agua',
    phone: 'Teléfono'
  };

  return `Hola, su factura de ${serviceNames[serviceType] || serviceType} de ${propertyName} vence en 2 días.

Monto a pagar: $${balance} MXN
Fecha de vencimiento: ${formatDate(dueDate)}

Por favor, realice su pago a tiempo para evitar cargos adicionales.`;
}

/**
 * Generate manager alert message
 */
function managerAlertMessage(billData) {
  const { propertyName, serviceType, balance, dueDate } = billData;

  return `⚠️ Recordatorio de pago pendiente

Propiedad: ${propertyName}
Servicio: ${serviceType}
Monto: $${balance} MXN
Vence: ${formatDate(dueDate)} (mañana)

La factura aún no ha sido pagada.`;
}

module.exports = {
  tenantAlertMessage,
  managerAlertMessage
};
