import { useEffect, useRef, useState } from 'react';
import { getMenuItems, getSession, submitOrder, logout } from '../api/cashierApi.js';
import { money, toCents } from '../utils/cashierMoney.js';
import '../styles/cashier.css';
import RecentOrders from './RecentOrders.jsx';
import { hasPermission } from '../utils/staffPermissions.js';

export default function CashierPage() {
    const [menu, setMenu] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('');
    const [user, setUser] = useState(null);
    const [token, setToken] = useState('');
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [cart, setCart] = useState([]);
    const [customizingItem, setCustomizingItem] = useState(null);
    const CASHIER_TOPPINGS = [
    { name: 'Tapioca Pearls', priceCents: 50 },
    { name: 'Popping Boba', priceCents: 75 },
    { name: 'Coffee Jelly', priceCents: 50 }
];

    const [customization, setCustomization] = useState({
        ice: 'Regular ice',
        sugar: 'Medium',
        temperature: 'Cold',
        toppings: []
    });
    const [tip, setTip] = useState('0.00');
    const [status, setStatus] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [ordersVersion, setOrdersVersion] = useState(0);
    const pending = useRef(false);
    const addButtons = useRef(new Map());

    useEffect(() => {
        const controller = new AbortController();
        Promise.all([getMenuItems(controller.signal), getSession(controller.signal)])
            .then(([items, session]) => {
                if (controller.signal.aborted) return;
                if (!Array.isArray(items) || !session.user) throw new Error('Invalid menu data.');
                setMenu(items);
                setUser(session.user);
                setToken(session.csrfToken);
            })
            .catch(error => {
                if (!controller.signal.aborted) setLoadError(error.message);
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [attempt]);

    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const tax = Math.round(subtotal * 8 / 100);
    const tipCents = toCents(tip || '0');
    const canCharge = !loading && !loadError && cart.length > 0 &&
        hasPermission(user, 'cashier') && tipCents !== null && !submitting;
    const normalizedSearch = searchQuery.trim().toLowerCase();
    const categories = [...new Set(menu.map(item => item.category || 'Other'))]
        .sort((left, right) => left.localeCompare(right, undefined, { sensitivity: 'base' }));
    const filteredMenu = menu
        .filter(item => !selectedCategory || (item.category || 'Other') === selectedCategory)
        .filter(item => String(item.item_name || '').toLowerCase().includes(normalizedSearch))
        .sort((left, right) => String(left.item_name || '').replace(/^[^\p{L}\p{N}]+/u, '').localeCompare(
            String(right.item_name || '').replace(/^[^\p{L}\p{N}]+/u, ''), undefined, { sensitivity: 'base' }
        ));


function addCustomizedItem() {
    if (!customizingItem || pending.current) return;

    const basePrice = toCents(customizingItem.base_price);
    if (basePrice === null) return;

    const selectedToppings = [...customization.toppings].sort();

    const toppingPrice = selectedToppings.reduce((total, name) => {
        const topping = CASHIER_TOPPINGS.find(
            option => option.name === name
        );
        return total + (topping?.priceCents || 0);
    }, 0);

    const cartKey = [
        customizingItem.menu_item_id,
        customization.ice,
        customization.sugar,
        customization.temperature,
        ...selectedToppings
    ].join('|');

    const existing = cart.find(entry => entry.cartKey === cartKey);

    if (existing?.quantity >= 999 || (!existing && cart.length >= 100)) {
        setStatus('Order limit reached: up to 100 distinct items and 999 of each.');
        return;
    }

    setCart(current => {
        if (current.some(entry => entry.cartKey === cartKey)) {
            return current.map(entry =>
                entry.cartKey === cartKey
                    ? { ...entry, quantity: entry.quantity + 1 }
                    : entry
            );
        }

        return [
            ...current,
            {
                cartKey,
                itemId: customizingItem.menu_item_id,
                name: customizingItem.item_name,
                price: basePrice + toppingPrice,
                quantity: 1,
                customization: {
                    ...customization,
                    toppings: selectedToppings
                }
            }
        ];
    });

    setStatus(`Added customized ${customizingItem.item_name}.`);
    setCustomizingItem(null);
}


function increaseItem(item) {
    if (pending.current || submitting) return;

    if (item.quantity >= 999) {
        setStatus('Maximum quantity of 999 reached.');
        return;
    }

    setCart(current =>
        current.map(entry =>
            entry.cartKey === item.cartKey
                ? { ...entry, quantity: entry.quantity + 1 }
                : entry
        )
    );

    setStatus(`Added one ${item.name}.`);
}

function removeItem(item) {
    if (pending.current) return;

    setCart(current =>
        current.flatMap(entry =>
            entry.cartKey !== item.cartKey
                ? [entry]
                : entry.quantity > 1
                    ? [{ ...entry, quantity: entry.quantity - 1 }]
                    : []
        )
    );

    setStatus(`Removed one ${item.name}.`);

    if (item.quantity === 1) {
        addButtons.current.get(item.itemId)?.focus();
    }
}


    async function checkout(event) {
        event.preventDefault();
        if (!canCharge || pending.current) return;
        pending.current = true;
        setSubmitting(true);
        setStatus('Saving order…');
        try {
            const result = await submitOrder({
                tip: tip || '0',
            items: cart.map((item) => ({
                itemId: item.itemId,
                quantity: item.quantity,
                ice: item.customization.ice,
                sugar: item.customization.sugar,
                temperature: item.customization.temperature,
                toppings: item.customization.toppings
            }))

            }, token);
            setCart([]);
            setTip('0.00');
            setStatus(`Order #${result.orderId} saved. Total: $${result.total}.`);
        } catch (error) {
            setStatus(`${error.message} Your cart has been kept. If the connection was interrupted, check whether the order saved before charging again.`);
        } finally {
            pending.current = false;
            setSubmitting(false);
            setOrdersVersion(version => version + 1);
        }
    }

    return (
        <div className="cashier-page">
            <header><h1>Cashier</h1><a href="/">Return to Portal Hub</a><button type="button" disabled={submitting || !token} onClick={async () => { try { await logout(token); window.location.replace("/login"); } catch (error) { setStatus(error.message); } }}>Sign out</button></header>
            <p className="cashier-status" role="status" aria-live="polite">{status}</p>
            {loading && <p className="cashier-message" role="status">Loading menu and cashiers…</p>}
            {loadError && <div className="cashier-message" role="alert">
                <p>{loadError}</p>
                <button type="button" onClick={() => { setLoadError(''); setLoading(true); setAttempt(value => value + 1); }}>Retry loading</button>
            </div>}
            <main className="cashier-layout" aria-busy={loading || submitting}>
                <section className="cashier-menu" aria-label="Menu">
                    <div className="cashier-menu-search">
                        <span aria-hidden="true">🔍</span>
                        <input
                            type="search"
                            aria-label="Search drinks"
                            placeholder="Search drinks..."
                            value={searchQuery}
                            onChange={event => setSearchQuery(event.target.value)}
                        />
                        {searchQuery && <button
                            type="button"
                            className="cashier-menu-search-clear"
                            aria-label="Clear search"
                            onClick={() => setSearchQuery('')}
                        >✕</button>}
                    </div>
                    {!loading && !loadError && menu.length > 0 && <nav className="cashier-category-nav" aria-label="Menu categories">
                        <button type="button" className={!selectedCategory ? 'active' : ''}
                            aria-pressed={!selectedCategory} onClick={() => setSelectedCategory('')}>All</button>
                        {categories.map(category => <button type="button" key={category}
                            className={selectedCategory === category ? 'active' : ''}
                            aria-pressed={selectedCategory === category}
                            onClick={() => setSelectedCategory(category)}>{category}</button>)}
                    </nav>}
                    {!loading && !loadError && !menu.length && <p>No menu items available.</p>}
                    {!loading && !loadError && menu.length > 0 && !filteredMenu.length && <p>No drinks match the selected category and search.</p>}
                    {filteredMenu.length > 0 && <div className="cashier-product-grid" aria-label="Available menu items">
                            {filteredMenu.map(item => <article className="menu-card" key={item.menu_item_id}>
                                <h3>{item.item_name}</h3>
                                <p className="menu-card-category">{item.category || 'Other'}</p>
                                <p>{toCents(item.base_price) === null ? 'Price unavailable' : money(toCents(item.base_price))}</p>
                                <button type="button" ref={node => { if (node) addButtons.current.set(item.menu_item_id, node); else addButtons.current.delete(item.menu_item_id); }}
                                    disabled={loading || submitting || Boolean(loadError) || toCents(item.base_price) === null}
                                    aria-label={`Add ${item.item_name}`} onClick={() => {
                                    setCustomizingItem(item);
                                    setCustomization({
                                        ice: 'Regular ice',
                                        sugar: 'Medium',
                                        temperature: 'Cold',
                                        toppings: []
                                    });
                                }}>Add</button>
                            </article>)}
                        </div>}
                </section>
                <form className="order-panel" aria-label="Current order" onSubmit={checkout}>
                    <h2>Current order</h2>
                    <p>Signed in as {user?.cashier_name || user?.username}</p>
                    <ul className="order-items" aria-label="Order items">
                        {!cart.length && <li>No items in the current order.</li>}
                        {cart.map(item => <li key={item.cartKey}>
                    <div>
                        <strong>{item.quantity}x {item.name}</strong>
                        <p>
                            Ice: {item.customization.ice} |
                            Sugar: {item.customization.sugar} |
                            Temperature: {item.customization.temperature}
                        </p>

                        {item.customization.toppings.length > 0 && (
                            <p>
                                Toppings: {item.customization.toppings.join(', ')}
                            </p>
                        )}
                    </div>

                            <button type="button" disabled={submitting} aria-label={`Remove one ${item.name}`} onClick={() => removeItem(item)}>−</button>

<button
    type="button"
    disabled={submitting || item.quantity >= 999}
    aria-label={`Add one ${item.name}`}
    onClick={() => increaseItem(item)}
>
    +
</button>

                        </li>)}
                    </ul>
                    <dl><div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div><div><dt>Tax (8%)</dt><dd>{money(tax)}</dd></div></dl>
                    <label htmlFor="tip">Tip ($)</label>
                    <input id="tip" type="text" inputMode="decimal" value={tip} disabled={submitting}
                        aria-invalid={tipCents === null} aria-describedby="tip-error" onChange={event => setTip(event.target.value)} />
                    <p id="tip-error" role="status">{tipCents === null ? 'Enter a tip from $0.00 to $999,999.99 with at most two decimal places.' : ''}</p>
                    <dl className="total"><div><dt>Total</dt><dd>{tipCents === null ? '—' : money(subtotal + tax + tipCents)}</dd></div></dl>
                    <button className="charge" type="submit" disabled={!canCharge}>{submitting ? 'Saving order…' : 'Charge'}</button>
                    <p className="note">Final prices are verified at checkout. Charge records the sale; it does not process a card payment. Unsaved items are cleared when you leave or reload this page.</p>
                </form>
            </main>
            {user && <RecentOrders token={token} refreshKey={ordersVersion} />}

{customizingItem && (
    <div
        className="cashier-customization-overlay"
        onClick={() => setCustomizingItem(null)}
    >
        <section
            className="cashier-customization-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cashier-customization-title"
            onClick={(event) => event.stopPropagation()}
        >
            <div className="cashier-customization-header">
                <div>
                    <h2 id="cashier-customization-title">
                        Customize {customizingItem.item_name}
                    </h2>
                    <p>Choose your drink preferences.</p>
                </div>

                <button
                    type="button"
                    onClick={() => setCustomizingItem(null)}
                    aria-label="Close customization"
                >
                    ✕
                </button>
            </div>

            <div className="cashier-customization-options">
                <fieldset>
                    <legend>Ice Preference</legend>
                    {['No ice', 'Less ice', 'Regular ice', 'More ice'].map(option => (
                        <label key={option}>
                            <input
                                type="radio"
                                name="cashier-ice"
                                checked={customization.ice === option}
                                onChange={() => setCustomization(previous => ({
                                    ...previous,
                                    ice: option
                                }))}
                            />
                            {option}
                        </label>
                    ))}
                </fieldset>

                <fieldset>
                    <legend>Sugar Level</legend>
                    {['No sugar', 'Low', 'Medium', 'High'].map(option => (
                        <label key={option}>
                            <input
                                type="radio"
                                name="cashier-sugar"
                                checked={customization.sugar === option}
                                onChange={() => setCustomization(previous => ({
                                    ...previous,
                                    sugar: option
                                }))}
                            />
                            {option}
                        </label>
                    ))}
                </fieldset>

                <fieldset>
                    <legend>Temperature</legend>
                    {['Hot', 'Cold'].map(option => (
                        <label key={option}>
                            <input
                                type="radio"
                                name="cashier-temperature"
                                checked={customization.temperature === option}
                                onChange={() => setCustomization(previous => ({
                                    ...previous,
                                    temperature: option
                                }))}
                            />
                            {option}
                        </label>
                    ))}
                </fieldset>
                
                <fieldset>
                    <legend>Cup Size</legend>
                    {['Small', 'Medium', 'Large'].map(option => (
                        <label key={option}>
                            <input
                                type="radio"
                                name="cashier-size"
                                checked={customization.size === option}
                                onChange={() =>
                                    setCustomization(previous => ({
                                        ...previous,
                                        size: option
                                    }))
                                }
                            />
                            {option}
                        </label>
                    ))}
                </fieldset>

                <fieldset>
                    <legend>Toppings (Extra Charge)</legend>
                    {[
                        { name: 'Tapioca Pearls', price: 0.50 },
                        { name: 'Popping Boba', price: 0.75 },
                        { name: 'Coffee Jelly', price: 0.50 }
                    ].map(topping => (
                        <label key={topping.name}>
                            <input
                                type="checkbox"
                                checked={customization.toppings.includes(topping.name)}
                                onChange={(event) => {
                                    const checked = event.target.checked;

                                    setCustomization(previous => ({
                                        ...previous,
                                        toppings: checked
                                            ? [...previous.toppings, topping.name]
                                            : previous.toppings.filter(
                                                name => name !== topping.name
                                            )
                                    }));
                                }}
                            />
                            {topping.name} (+${topping.price.toFixed(2)})
                        </label>
                    ))}
                </fieldset>
            </div>

            <div className="cashier-customization-footer">
                <button
                    type="button"
                    onClick={() => setCustomizingItem(null)}
                >
                    Cancel
                </button>

                <button
                    type="button"
                    onClick={addCustomizedItem}
                >
                    Add to Order
                </button>
            </div>
        </section>
    </div>
)}

        </div>
    );
}
