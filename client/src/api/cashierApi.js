export async function request(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', ...options });
    const result = await response.json();
    if (!response.ok) {
        if (response.status === 401 && !url.endsWith('/login')) window.location.assign('/login');
        throw new Error(result.error || 'Unable to complete the request.');
    }
    return result;
}
export const getSession = signal => request('/auth/me', { signal });
export const getMenuItems = signal => request('/cashier/menu', { signal });
export const login = (username, password, token) => request('/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: JSON.stringify({ username, password })
});
export const logout = token => request('/auth/logout', {
    method: 'POST', headers: { 'X-CSRF-Token': token }
});
export async function submitOrder(order, token) {
    const result = await request('/cashier/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
        body: JSON.stringify(order)
    });
    if (!Number.isInteger(result.orderId) || typeof result.total !== 'string') throw new Error('Unable to confirm the saved order.');
    return result;
}
