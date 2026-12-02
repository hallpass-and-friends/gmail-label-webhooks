export const storageKeys = {
  container: "webhook-deliveries",
  deliveriesFolder,
  deliveryRecord,
  deliveryMarker,
} as const;

function deliveriesFolder(endpoint?: string): string {
  return endpoint ? `deliveries/${endpoint}` : "deliveries";
}

// ISO timestamps sort as text, so a folder listing is already in time order.
function deliveryRecord(endpoint: string, receivedAt: string, deliveryId: string): string {
  return `${deliveriesFolder(endpoint)}/${receivedAt}_${deliveryId}.json`;
}

// A .json name so the Azure blob service's accepted-extension check allows it too.
function deliveryMarker(deliveryId: string): string {
  return `by-id/${deliveryId}.json`;
}
