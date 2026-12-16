(() => {
    // This cart belongs to this page only; checkout sends IDs and quantities.
    const cart = new Map();
    const orderItems = document.getElementById('order-items');
    const tipInput = document.getElementById('tip');
    const tipError = document.getElementById('tip-error');
    const status = document.getElementById('status');
    const cashier = document.getElementById('cashier');
    const charge = document.getElementById('charge');
    const addButtons = [];
    let submitting = false;
    const money = cents => `$${(cents / 100).toFixed(2)}`;

    // Keep amounts in whole cents so repeated additions do not accumulate decimals.
    function toCents(value) {
        const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
        if (!match) return null;
        const amount = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
        return Number.isSafeInteger(amount) && amount <= 99999999 ? amount : null;
    }

    function updateTotals() {
        let subtotal = 0;
        for (const item of cart.values()) subtotal += item.price * item.quantity;
        const tax = Math.round(subtotal * 8 / 100);
        // An empty tip means no tip; invalid input is reported rather than charged.
        const tip = tipInput.validity.badInput ? null : toCents(tipInput.value || '0');
        const valid = tip !== null;
        charge.disabled = submitting || !cart.size || !cashier.value || !valid;
        tipInput.setAttribute('aria-invalid', String(!valid));
        tipError.textContent = valid ? '' : 'Enter a tip from $0.00 to $999,999.99 with at most two decimal places.';
        document.getElementById('subtotal').textContent = money(subtotal);
        document.getElementById('tax').textContent = money(tax);
        document.getElementById('total').textContent = valid ? money(subtotal + tax + tip) : '—';
    }

    function renderCart() {
        orderItems.replaceChildren();
        for (const [id, item] of cart) {
            const row = document.createElement('li');
            const name = document.createElement('span');
            name.textContent = `${item.quantity}x ${item.name}`;
            const price = document.createElement('span');
            price.textContent = money(item.price * item.quantity);
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.textContent = '−';
            remove.setAttribute('aria-label', `Remove one ${item.name}`);
            remove.disabled = submitting;
            remove.addEventListener('click', () => {
                if (submitting) return;
                if (--item.quantity === 0) cart.delete(id);
                renderCart();
                status.textContent = `Removed one ${item.name}.`;
                // Rendering replaces the clicked button; keep keyboard focus in the cart.
                const nextButton = orderItems.querySelector('button');
                if (nextButton) nextButton.focus();
                else item.addButton.focus();
            });
            row.append(name, price, remove);
            orderItems.append(row);
        }
        if (!cart.size) {
            const empty = document.createElement('li');
            empty.textContent = 'No items in the current order.';
            orderItems.append(empty);
        }
        updateTotals();
    }

    document.querySelectorAll('.add-item').forEach(button => {
        const id = Number(button.dataset.id);
        const price = toCents(button.dataset.price);
        if (!Number.isSafeInteger(id) || id <= 0 || price === null) return;
        button.disabled = false;
        addButtons.push(button);
        button.addEventListener('click', () => {
            if (submitting) return;
            const item = cart.get(id) || { name: button.dataset.name, price, quantity: 0, addButton: button };
            if (!cart.has(id) && cart.size >= 100) {
                status.textContent = 'You can add up to 100 distinct items.';
                return;
            }
            if (item.quantity >= 999) {
                status.textContent = 'You can add up to 999 of each item.';
                return;
            }
            item.quantity++;
            cart.set(id, item);
            renderCart();
            status.textContent = `Added ${item.name}. Quantity: ${item.quantity}.`;
        });
    });
    tipInput.disabled = false;
    tipInput.addEventListener('input', updateTotals);
    cashier.addEventListener('change', updateTotals);
    function setSubmitting(value) {
        submitting = value;
        tipInput.disabled = value;
        cashier.disabled = value;
        addButtons.forEach(button => { button.disabled = value; });
        charge.textContent = value ? 'Saving order…' : 'Charge';
        renderCart();
    }
    charge.addEventListener('click', async () => {
        if (submitting || charge.disabled) return;
        const order = {
            cashierId: Number(cashier.value),
            tip: tipInput.value || '0',
            items: [...cart].map(([itemId, item]) => ({ itemId, quantity: item.quantity }))
        };
        setSubmitting(true);
        status.textContent = 'Saving order…';
        try {
            const response = await fetch('/cashier/orders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(order)
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Unable to confirm the order.');
            if (!Number.isInteger(result.orderId) || typeof result.total !== 'string') {
                throw new Error('Unexpected checkout response. Check order history before retrying.');
            }
            cart.clear();
            tipInput.value = '0.00';
            status.textContent = `Order #${result.orderId} saved. Total: $${result.total}.`;
        } catch (error) {
            status.textContent = `${error.message} Your cart has been kept. If the connection was interrupted, check whether the order saved before charging again.`;
        } finally {
            setSubmitting(false);
        }
    });
    renderCart();
})();
