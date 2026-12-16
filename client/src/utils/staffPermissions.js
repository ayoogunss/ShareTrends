export const hasPermission = (user, role) => Boolean(user && (user.permissions || [user.role]).includes(role));
export function staffDestination(user) {
    if (hasPermission(user, 'cashier') && hasPermission(user, 'manager')) return '/staff';
    return hasPermission(user, 'manager') ? '/manager' : '/cashier';
}
