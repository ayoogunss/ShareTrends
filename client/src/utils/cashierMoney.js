// Browser estimates use whole cents; the server verifies all prices at checkout.
export function toCents(value) {
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
    if (!match) return null;
    const cents = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
    return Number.isSafeInteger(cents) && cents <= 99999999 ? cents : null;
}

export const money = cents => `$${(cents / 100).toFixed(2)}`;
