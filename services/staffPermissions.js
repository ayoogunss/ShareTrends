function permissions(account) {
    if (!account) return [];
    const roles = new Set([account.role, ...(account.additional_permissions || [])]);
    return ['cashier', 'manager'].filter(role => roles.has(role) && (role !== 'cashier' || account.cashier_id));
}
function destination(account, preferredRole) {
    const roles = permissions(account);
    if (roles.includes(preferredRole)) return `/${preferredRole}`;
    return roles.length === 2 ? '/staff' : roles.includes('manager') ? '/manager' : '/cashier';
}
module.exports = { permissions, destination };
