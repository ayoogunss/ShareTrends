import { useState, useEffect, useCallback, useId, useRef } from 'react';
import { getSession, logout } from '../api/cashierApi.js';
import { hasPermission } from '../utils/staffPermissions.js';
import '../styles/managerTabs.css';
import '../styles/managerNewDrink.css';

import {
    ResponsiveContainer,
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip
} from 'recharts';


export default function ManagerPage() {
    const [session, setSession] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        getSession(controller.signal).then(data => {
            if (controller.signal.aborted) return;
            if (!data.user) return window.location.replace('/login?role=manager');
            setSession(data);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, []);
    async function signOut() {
        try { await logout(session.csrfToken); window.location.replace('/login?role=manager'); }
        catch (err) { setError(err.message); }
    }
    if (!session) return <main><p role="status">Checking manager access?</p>{error && <p role="alert">{error}</p>}</main>;
    if (!hasPermission(session.user, 'manager')) return <main><p role="alert">Manager access required.</p><button onClick={signOut}>Sign out</button>{error && <p role="alert">{error}</p>}</main>;
    const isNewDrinkPage = window.location.pathname.replace(/\/+$/, '') === '/manager/menu/new';
    return <><div><span>Signed in as {session.user.username}</span> <button onClick={signOut}>Sign out</button>{error && <p role="alert">{error}</p>}</div>{isNewDrinkPage ? <NewDrinkForm csrfToken={session.csrfToken} /> : <ManagerDashboard csrfToken={session.csrfToken} />}</>;
}

function ManagerDashboard({ csrfToken }) {
    const managerFetch = useCallback(async (url, options = {}) => {
        const response = await fetch(url, { ...options, headers: { ...options.headers, 'X-CSRF-Token': csrfToken } });
        if (response.status === 401) {
            window.location.replace('/login?role=manager');
            throw new Error('Please sign in again.');
        }
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || 'Unable to complete manager request. Check your access and try again.');
        }
        return response;
    }, [csrfToken]);
    const [inventory, setInventory] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [menuItems, setMenuItems] = useState([]);
    const [alerts, setAlerts] = useState([]);

    const [menuSearch, setMenuSearch] = useState('')
    const [selectedCategory, setSelectedCategory] = useState('');
    const [employeeSearch, setEmployeeSearch] = useState('');
    const [inventorySearch, setInventorySearch] = useState('');
    
    const [selectedReport, setSelectedReport] = useState('Order Trends');
const [activeTab, setActiveTab] = useState(() => {
    const savedTab = new URLSearchParams(window.location.search).get('tab');

    return ['inventory', 'reports', 'employees', 'menu'].includes(savedTab)
        ? savedTab
        : 'inventory';
});

    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [salesReportRows, setSalesReportRows] = useState([]);
    const [orderTrendsRows, setOrderTrendsRows] = useState([]);

    const [invName, setInvName] = useState('');
    const [invAmount, setInvAmount] = useState('');
    const [invUnit, setInvUnit] = useState('');

    const [empName, setEmpName] = useState('');
    const [empPay, setEmpPay] = useState('');

    const [feedback, setFeedback] = useState('');

    const showFeedback = (message) => {
        setFeedback(message);
        setTimeout(() => setFeedback(''), 4000);
    };

    useEffect(() => {
        managerFetch('/manager' + window.location.search, { headers: { 'Accept': 'application/json' } })
            .then(async res => {
                const text = await res.text();
                try {
                    return JSON.parse(text);
                } catch (e) {
                    return {};
                }
            })
            .then(data => {
                setInventory(data.inventory || []);
                setEmployees(data.employees || []);
                setMenuItems(data.menuItems || []);
                setAlerts(data.alerts || []);
                setSelectedReport(data.selectedReport || 'Order Trends');
                setStartDate(data.startDate || '');
                setEndDate(data.endDate || '');
                setSalesReportRows(data.salesReportRows || []);
                setOrderTrendsRows(data.orderTrendsRows || []);
            })
            .catch(err => setFeedback(err.message));
    }, [managerFetch]);

    const handleUpdateInventory = async (id, amount, e) => {
        e.preventDefault();
        try {
            const res = await managerFetch('/manager/inventory/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ id, amount })
            });
            const data = await res.json();
            if (data.success) {
                setInventory(data.inventory);
                setAlerts(data.alerts || []);
                showFeedback('Successfully updated inventory item level.');
            }
        } catch (err) { showFeedback(err.message); }
    };

    const handleAddInventory = async (e) => {
        e.preventDefault();
        try {
            const res = await managerFetch('/manager/inventory/add', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ name: invName, amount: invAmount, unit: invUnit })
            });
            const data = await res.json();
            if (data.success) {
                setInventory(data.inventory);
                setInvName(''); setInvAmount(''); setInvUnit('');
                showFeedback('Successfully added new inventory item.');
            }
        } catch (err) { showFeedback(err.message); }
    };

    const handleRemoveInventory = async (id) => {
        try {
            const res = await managerFetch('/manager/inventory/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ id })
            });
            const data = await res.json();
            if (data.success) {
                setInventory(data.inventory);
                showFeedback('Successfully removed inventory item.');
            }
        } catch (err) { showFeedback(err.message); }
    };

    const handleAddEmployee = async (e) => {
        e.preventDefault();
        try {
            const res = await managerFetch('/manager/employee/add', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ name: empName, pay: empPay })
            });
            const data = await res.json();
            if (data.success) {
                setEmployees(data.employees);
                setEmpName(''); setEmpPay('');
                showFeedback('Successfully added new cashier.');
            }
        } catch (err) { showFeedback(err.message); }
    };

    const handleUpdateEmployeePay = async (id, pay, e) => {
        e.preventDefault();
        try {
            const res = await managerFetch('/manager/employee/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ id, pay })
            });
            const data = await res.json();
            if (data.success) {
                setEmployees(data.employees);
                showFeedback('Successfully updated employee pay rate.');
            }
        } catch (err) { showFeedback(err.message); }
    };

    const handleRemoveEmployee = async (id) => {
        try {
            const res = await managerFetch('/manager/employee/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ id })
            });
            const data = await res.json();
            if (data.success) {
                setEmployees(data.employees);
                showFeedback('Successfully removed cashier.');
            }
        } catch (err) { showFeedback(err.message); }
    };

    const handleUpdateMenuPrice = async (id, price, e) => {
        e.preventDefault();
        try {
            const res = await managerFetch('/manager/menu/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ id, price })
            });
            const data = await res.json();
            if (data.success) {
                setMenuItems(data.menuItems);
                showFeedback('Successfully updated menu item price.');
            }
        } catch (err) { showFeedback(err.message); }
    };

    const handleMenuItemAvailability = async (id, isActive) => {
        const action = isActive ? 'restore' : 'retire';
        try {
            const res = await managerFetch(`/manager/menu/${action}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ id })
            });
            const data = await res.json();
            if (data.success) {
                setMenuItems(data.menuItems);
                showFeedback(`Successfully ${isActive ? 'restored' : 'retired'} menu item.`);
            }
        } catch (err) { showFeedback(err.message); }
    };

const triggerReport = async () => {
    const params = new URLSearchParams({
        reportType: selectedReport,
        startDate,
        endDate
    });

    try {
        const response = await managerFetch(
            `/manager?${params.toString()}`,
            { headers: { Accept: 'application/json' } }
        );

        if (!response.ok) {
            throw new Error('Unable to generate report.');
        }

        const data = await response.json();

        setSalesReportRows(data.salesReportRows || []);
        setOrderTrendsRows(data.orderTrendsRows || []);
        setActiveTab('reports');
    } catch (error) {
        showFeedback(error.message || 'Unable to generate report.');
    }
};



    // Filter inventory items based on the search input
    const filteredInventory = inventory.filter(item =>
        item.name.toLowerCase().includes(inventorySearch.trim().toLowerCase())
    );

    // Filter employees based on the search input
    const filteredEmployees = employees.filter(emp =>
        emp.name.toLowerCase().includes(employeeSearch.trim().toLowerCase()) ||
        String(emp.id).includes(employeeSearch.trim())
    );

    // Get all unique menu categories
    const menuCategories = [...new Set(
        menuItems
            .map(item => String(item.category ?? '').trim())
            .filter(category => category !== '')
    )].sort();

    // Filter menu items by name and selected category
    const filteredMenuItems = menuItems.filter(item => {
        const matchesName = String(item.name ?? '')
            .toLowerCase()
            .includes(menuSearch.trim().toLowerCase());

        const matchesCategory =
            selectedCategory === '' ||
            String(item.category ?? '').toLowerCase() === selectedCategory.toLowerCase();

        return matchesName && matchesCategory;
    });

    return (
        <div className="manager-body">
            <style>{`
                .manager-body {
                    background-color: #f4f0f7;
                    font-family: Arial, sans-serif;
                    margin: 0;
                    padding: 15px;
                    color: #333;
                    min-height: 100vh;
                    box-sizing: border-box;
                }
                .portal-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    background-color: #ffffff;
                    border: 1.5px solid #d1c4e9;
                    border-radius: 6px;
                    padding: 12px 20px;
                    margin-bottom: 15px;
                }
                .portal-header h1 {
                    font-size: 20px;
                    color: #4a148c;
                    margin: 0;
                    font-weight: bold;
                }
                .dashboard-grid {
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 15px;
                }

                .card {
                    background-color: #ffffff;
                    border: 1.5px solid #d1c4e9;
                    border-radius: 6px;
                    padding: 12px;
                    box-sizing: border-box;
                }
                .card h2 {
                    font-size: 14px;
                    font-weight: bold;
                    color: #4a148c;
                    margin-top: 0;
                    margin-bottom: 10px;
                }
                .card h3 {
                    font-size: 12px;
                    font-weight: bold;
                    color: #333;
                    margin: 10px 0 5px 0;
                }
                .alert-box {
                    margin-bottom: 8px;
                }
                .alert-banner {
                    padding: 6px 8px;
                    border-radius: 4px;
                    font-weight: bold;
                    font-size: 12px;
                    margin-bottom: 4px;
                }
                .alert-banner.warning, .alert-banner.danger {
                    background-color: #ffe0b2;
                    color: #e65100;
                }
                .alert-banner.success {
                    background-color: #c8e6c9;
                    color: #1b5e20;
                }
                .scrollable-container {
                    max-height: 140px;
                    overflow-y: auto;
                    border: 1px solid #eee;
                    padding: 4px;
                    background: #fff;
                }
                .item-list {
                    list-style: none;
                    padding: 0;
                    margin: 0;
                }
                .item-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 4px 0;
                    font-size: 13px;
                    border-bottom: 1px solid #f0f0f0;
                }
                .data-table {
                    width: 100%;
                    border-collapse: collapse;
                    font-size: 13px;
                    margin-bottom: 10px;
                }
                .data-table th, .data-table td {
                    border: 1px solid #d1c4e9;
                    padding: 6px 8px;
                    text-align: left;
                }
                .data-table th {
                    background-color: #f4f0f7;
                    color: #4a148c;
                    font-weight: bold;
                }
                input[type="text"], input[type="number"], input[type="date"], select {
                    padding: 5px;
                    border: 1px solid #ccc;
                    border-radius: 4px;
                    font-size: 12px;
                }
                .form-group {
                    display: flex;
                    gap: 8px;
                    align-items: center;
                    flex-wrap: wrap;
                }
                .inline-form {
                    display: flex;
                    gap: 4px;
                    align-items: center;
                }
                .report-controls {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                    margin-bottom: 10px;
                }
                .control-row {
                    display: flex;
                    gap: 8px;
                    align-items: center;
                }
                .form-row {
                    display: flex;
                    gap: 6px;
                    margin-bottom: 5px;
                }
                .btn {
                    padding: 6px 12px;
                    border: none;
                    border-radius: 4px;
                    font-weight: bold;
                    cursor: pointer;
                    font-size: 12px;
                    text-decoration: none;
                    display: inline-block;
                    text-align: center;
                }
                .btn-purple {
                    background-color: #6a1b9a;
                    color: white;
                }
                .btn-purple:hover {
                    background-color: #4a148c;
                }
                .btn-secondary {
                    background-color: #7b1fa2;
                    color: white;
                }
                .btn-danger {
                    background-color: #c62828;
                    color: white;
                }
                .btn-cancel {
                    background-color: #757575;
                    color: white;
                }
                .btn-cancel:hover {
                    background-color: #616161;
                }
                .chart-placeholder {
                    border: 1px dashed #7b1fa2;
                    padding: 20px;
                    text-align: center;
                    background: #faf8fc;
                    border-radius: 4px;
                    color: #4a148c;
                }
            `}</style>

            <header className="portal-header">
                <h1>POS - Manager Portal</h1>
                <a href="/" className="btn btn-secondary">← Back to Portal Hub</a>
            </header>

            {feedback && (
                <div className="alert-banner success" role="status" aria-live="polite">
                    {feedback}
                </div>
            )}

<nav className="manager-tabs" aria-label="Manager dashboard sections">
    {[
        { id: 'inventory', label: 'Inventory' },
        { id: 'reports', label: 'Reports' },
        { id: 'employees', label: 'Employees' },
        { id: 'menu', label: 'Menu' }
    ].map(tab => (
        <button
            key={tab.id}
            type="button"
            className={`manager-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
            aria-current={activeTab === tab.id ? 'page' : undefined}
        >
            {tab.label}
        </button>
    ))}
</nav>

            <main className="dashboard-grid">
                
                {/* QUADRANT 1: INVENTORY */}
{activeTab === 'inventory' && (
    <section className="card">
                    <h2>INVENTORY & SYSTEM RECOMMENDATIONS</h2>
                    
                    <div className="alert-box" aria-live="polite">
                        {alerts.map((alert, idx) => (
                            <div key={idx} className={`alert-banner ${alert.type}`} role="alert">
                                {alert.message}
                            </div>
                        ))}
                    </div>

                    <h3>CURRENT INVENTORY LEVELS</h3>
                    <input
                        type="text"
                        placeholder="Search inventory items..."
                        value={inventorySearch}
                        onChange={e => setInventorySearch(e.target.value)}
                        aria-label="Search inventory items"
                    />
                    <div className="scrollable-container">
                        <ul className="item-list">
                            {filteredInventory.length > 0 ? (
                                filteredInventory.map(item => (
                                    <InventoryRow
                                        key={item.id}
                                        item={item}
                                        onUpdate={handleUpdateInventory}
                                        onRemove={handleRemoveInventory}
                                    />
                                ))
                            ) : (
                                <li className="item-row">
                                    {inventorySearch.trim()
                                        ? 'No matching inventory items found.'
                                        : 'No inventory items available.'}
                                </li>
                            )}
                        </ul>
                    </div>

                    <h3>ADD NEW INVENTORY ITEM</h3>
                    <form onSubmit={handleAddInventory} className="form-group">
                        <input type="text" value={invName} onChange={e => setInvName(e.target.value)} placeholder="Item Name" required />
                        <input type="number" step="0.1" value={invAmount} onChange={e => setInvAmount(e.target.value)} placeholder="Amount" required />
                        <input type="text" value={invUnit} onChange={e => setInvUnit(e.target.value)} placeholder="Unit" required />
                        <button type="submit" className="btn btn-purple">Add Item</button>
                        {(invName || invAmount || invUnit) && (
                            <button type="button" className="btn btn-cancel" onClick={() => { setInvName(''); setInvAmount(''); setInvUnit(''); }}>Cancel</button>
                        )}
                    </form>
                </section>
)}
                {/* QUADRANT 2: REPORTS */}
{activeTab === 'reports' && (
    <section className="card">
                    <h2>REPORTS & ORDER TRENDS</h2>
                    <div className="report-controls">
                        <div className="control-row">
                            <label htmlFor="reportType">Report Type:</label>
                            <select id="reportType" value={selectedReport} onChange={e => setSelectedReport(e.target.value)}>
                                <option value="Order Trends">Order Trends</option>
                                <option value="Sales Report">Sales Report</option>
                            </select>
                            <button type="button" className="btn btn-purple" onClick={triggerReport}>Generate Report</button>
                            <a href="/manager/x-report" className="btn btn-secondary">X-Report</a>
                        </div>
                        <div className="control-row">
                            <label htmlFor="startDate">Start Date:</label>
                            <input type="date" id="startDate" value={startDate} onChange={e => setStartDate(e.target.value)} />
                            <label htmlFor="endDate">End Date:</label>
                            <input type="date" id="endDate" value={endDate} onChange={e => setEndDate(e.target.value)} />
                        </div>
                    </div>

                    {selectedReport === 'Sales Report' && salesReportRows && salesReportRows.length > 0 ? (
                        <div className="scrollable-container" style={{maxHeight: '140px', marginTop: '10px'}}>
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Item Name</th>
                                        <th>Qty Sold</th>
                                        <th>Total Sales ($)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {salesReportRows.map(row => (
                                        <tr key={row.menuItemId}>
                                            <td>{row.menuItemId}</td>
                                            <td>{row.itemName}</td>
                                            <td>{row.quantitySold}</td>
                                            <td>${Number(row.totalSales).toFixed(2)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
) : selectedReport === 'Order Trends' ? (
    <div className="chart-placeholder">
        <h3 style={{ marginTop: 0 }}>DAILY ORDER TRENDS</h3>

        {orderTrendsRows.length > 0 ? (
            <>
                <div style={{ width: '100%', height: 280 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                            data={orderTrendsRows.map(row => ({
                                ...row,
                                date: String(row.date).slice(0, 10)
                            }))}
                        >
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" />
                            <YAxis allowDecimals={false} />
                            <Tooltip />
                            <Line
                                type="monotone"
                                dataKey="orderCount"
                                name="Orders"
                                stroke="#602195"
                                strokeWidth={3}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

                <p>
                    Total Orders:{' '}
                    <strong>
                        {orderTrendsRows.reduce(
                            (total, row) => total + Number(row.orderCount),
                            0
                        )}
                    </strong>
                </p>

                <p>
                    Total Sales:{' '}
                    <strong>
                        ${orderTrendsRows.reduce(
                            (total, row) => total + Number(row.totalSales),
                            0
                        ).toFixed(2)}
                    </strong>
                </p>
            </>
        ) : (
            <p>No order data found for the selected date range.</p>
        )}
    </div>
) : (
    <div className="chart-placeholder">
        <p>No sales data found for the selected date range.</p>
    </div>
)}

                </section>
)}
                {/* QUADRANT 3: EMPLOYEES */}
{activeTab === 'employees' && (
    <section className="card">
                    <h2>EMPLOYEE MANAGEMENT</h2>
                    <input
                        type="text"
                        placeholder="Search employees by name or ID..."
                        value={employeeSearch}
                        onChange={e => setEmployeeSearch(e.target.value)}
                        aria-label="Search employees"
                    />
                    <div className="scrollable-container">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>NAME</th>
                                    <th>PAY ($)</th>
                                    <th>ROLE</th>
                                    <th>ACTIONS</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredEmployees.length > 0 ? (
                                    filteredEmployees.map(emp => (
                                        <tr key={emp.id}>
                                            <td>{emp.id}</td>
                                            <td>{emp.name}</td>
                                            <td>{Number(emp.pay).toFixed(1)}</td>
                                            <td>{emp.role}</td>
                                            <td>
                                                <button
                                                    type="button"
                                                    className="btn btn-danger"
                                                    style={{padding: '2px 6px', fontSize: '11px'}}
                                                    onClick={() => handleRemoveEmployee(emp.id)}
                                                >
                                                    Remove
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={5}>
                                            {employeeSearch.trim()
                                                ? 'No matching employees found.'
                                                : 'No employees available.'}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <h3>ADD NEW CASHIER</h3>
                    <form onSubmit={handleAddEmployee} className="form-group">
                        <input type="text" value={empName} onChange={e => setEmpName(e.target.value)} placeholder="Cashier Name" required />
                        <input type="number" step="0.5" value={empPay} onChange={e => setEmpPay(e.target.value)} placeholder="Pay Rate" required />
                        <button type="submit" className="btn btn-purple">Add Cashier</button>
                        {(empName || empPay) && (
                            <button type="button" className="btn btn-cancel" onClick={() => { setEmpName(''); setEmpPay(''); }}>Cancel</button>
                        )}
                    </form>
                </section>
)}
                {/* QUADRANT 4: MENU */}
{activeTab === 'menu' && (
    <section className="card">
                    <h2>MENU MANAGEMENT</h2>
                    <input
                        type="text"
                        placeholder="Search menu items by name"
                        value={menuSearch}
                        onChange={e => setMenuSearch(e.target.value)}
                        aria-label="Search menu items"
                    />
                    <select
                        value={selectedCategory}
                        onChange={e => setSelectedCategory(e.target.value)}
                        aria-label="Filter menu items by category"
                    >
                        <option value="">All Categories</option>

                        {menuCategories.map(category => (
                            <option key={category} value={category}>
                                {category}
                            </option>
                        ))}
                    </select>
                    <div className="scrollable-container">
                        <ul className="item-list">
                            {filteredMenuItems.length > 0 ? (
                                filteredMenuItems.map(item => (
                                    <MenuRow
                                        key={item.id}
                                        item={item}
                                        onUpdate={handleUpdateMenuPrice}
                                        onSetActive={handleMenuItemAvailability}
                                    />
                                ))
                            ) : (
                                <li className="item-row">
                                    {menuItems.length === 0
                                        ? 'No menu items available.'
                                        : 'No menu items match your search or selected category.'}
                                </li>
                            )}
                        </ul>
                    </div>

                    <a href="/manager/menu/new" className="btn btn-purple">Add New Drink</a>
                </section>
)}
            </main>
        </div>
    );
}

function SearchableDropdown({ label, value, options, onChange, placeholder, action }) {
    const id = useId();
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);
    const selectedOption = options.find(option => option.value === value);
    const normalizedQuery = query.trim().toLowerCase();
    const filteredOptions = options.filter(option =>
        option.label.toLowerCase().includes(normalizedQuery)
    );

    function chooseOption(option) {
        onChange(option.value);
        setOpen(false);
    }

    return (
        <div
            className="searchable-dropdown"
            onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
            }}
        >
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                type="search"
                role="combobox"
                aria-expanded={open}
                aria-controls={`${id}-options`}
                aria-autocomplete="list"
                value={open ? query : selectedOption?.label || ''}
                placeholder={placeholder}
                onFocus={() => {
                    setQuery('');
                    setOpen(true);
                }}
                onChange={event => {
                    setQuery(event.target.value);
                    if (value) onChange('');
                    setOpen(true);
                }}
            />
            {open && (
                <div className="searchable-dropdown-menu" id={`${id}-options`} role="listbox">
                    {filteredOptions.length > 0 ? filteredOptions.map(option => (
                        <button
                            key={option.value}
                            type="button"
                            role="option"
                            aria-selected={option.value === value}
                            onClick={() => chooseOption(option)}
                        >
                            {option.label}
                        </button>
                    )) : <p>No matching options</p>}
                    {action && (
                        <button
                            type="button"
                            className="searchable-dropdown-action"
                            onClick={() => {
                                action.onSelect();
                                setOpen(false);
                            }}
                        >
                            {action.label}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

const initialIngredientRows = () => [1, 2, 3].map(key => ({
    key,
    inventoryId: '',
    quantity: ''
}));

export function NewDrinkForm({ csrfToken }) {
    const [inventory, setInventory] = useState([]);
    const [categories, setCategories] = useState([]);
    const [name, setName] = useState('');
    const [price, setPrice] = useState('');
    const [category, setCategory] = useState('');
    const [ingredients, setIngredients] = useState(initialIngredientRows);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const nextIngredientKey = useRef(4);

    useEffect(() => {
        const controller = new AbortController();

        fetch('/manager/menu/new', {
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'X-CSRF-Token': csrfToken
            }
        }).then(async response => {
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to load ingredients.');
            setInventory(Array.isArray(data.inventory) ? data.inventory : []);
            setCategories(Array.isArray(data.categories) ? data.categories : []);
        }).catch(requestError => {
            if (requestError.name !== 'AbortError') setError(requestError.message);
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });

        return () => controller.abort();
    }, [csrfToken]);

    function updateIngredient(key, changes) {
        setIngredients(current => current.map(row =>
            row.key === key ? { ...row, ...changes } : row
        ));
    }

    function addIngredientRow() {
        setIngredients(current => [...current, {
            key: nextIngredientKey.current++,
            inventoryId: '',
            quantity: ''
        }]);
    }

    function addNewCategory() {
        const enteredCategory = window.prompt('Enter a new category name:');
        if (enteredCategory === null) return;

        const normalizedCategory = enteredCategory.trim();
        if (!normalizedCategory || normalizedCategory.length > 80) {
            setError('Enter a category name of 80 characters or fewer.');
            return;
        }

        const existingCategory = categories.find(
            item => item.toLowerCase() === normalizedCategory.toLowerCase()
        );
        const nextCategory = existingCategory || normalizedCategory;
        if (!existingCategory) {
            setCategories(current => [...current, nextCategory].sort());
        }
        setCategory(nextCategory);
        setError('');
    }

    async function submitDrink(event) {
        event.preventDefault();
        setError('');
        setMessage('');

        const usedRows = ingredients.filter(row =>
            row.inventoryId || row.quantity.trim()
        );

        if (usedRows.length === 0) {
            setError('Add at least one ingredient.');
            return;
        }
        if (usedRows.some(row => !row.inventoryId || !row.quantity.trim() || Number(row.quantity) <= 0)) {
            setError('Choose an ingredient and enter a positive amount for every used row.');
            return;
        }

        const selectedIds = usedRows.map(row => row.inventoryId);
        if (new Set(selectedIds).size !== selectedIds.length) {
            setError('Each ingredient can only be added once.');
            return;
        }

        setSubmitting(true);
        try {
            const response = await fetch('/manager/menu/add', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrfToken
                },
                body: JSON.stringify({
                    name,
                    price,
                    category,
                    ingredients: usedRows.map(row => ({
                        inventoryId: Number(row.inventoryId),
                        quantity: Number(row.quantity)
                    }))
                })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Unable to add the drink.');

            setName('');
            setPrice('');
            setCategory('');
            setIngredients(initialIngredientRows());
            nextIngredientKey.current = 4;
            setMessage('Drink and ingredient recipe added successfully.');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <main className="new-drink-page">
            <header className="new-drink-header">
                <div>
                    <p className="new-drink-eyebrow">Menu Management</p>
                    <h1>Add New Drink</h1>
                    <p>Create the drink and its inventory recipe together.</p>
                </div>
                <a href="/manager?tab=menu" className="new-drink-back">Back to Menu</a>
            </header>

            <form className="new-drink-card" onSubmit={submitDrink} noValidate>
                <fieldset disabled={submitting}>
                    <legend>Drink details</legend>
                    <div className="new-drink-details">
                        <label>
                            Drink name
                            <input type="text" value={name} onChange={event => setName(event.target.value)} maxLength={120} required />
                        </label>
                        <label>
                            Cost
                            <input type="number" value={price} onChange={event => setPrice(event.target.value)} min="0" max="10000" step="0.01" required />
                        </label>
                        <SearchableDropdown
                            label="Category"
                            value={category}
                            options={categories.map(item => ({ value: item, label: item }))}
                            onChange={setCategory}
                            placeholder="Search categories"
                            action={{ label: 'New Category', onSelect: addNewCategory }}
                        />
                    </div>
                </fieldset>

                <fieldset disabled={loading || submitting}>
                    <legend>Ingredients</legend>
                    <p className="new-drink-help">Complete at least one row. Blank rows are ignored.</p>

                    <div className="ingredient-list">
                        {ingredients.map((row, index) => {
                            const selectedIngredient = inventory.find(item => String(item.id) === row.inventoryId);
                            const selectedElsewhere = new Set(ingredients
                                .filter(other => other.key !== row.key && other.inventoryId)
                                .map(other => other.inventoryId));
                            const availableInventory = inventory.filter(item =>
                                String(item.id) === row.inventoryId ||
                                !selectedElsewhere.has(String(item.id))
                            );

                            return (
                                <div className="ingredient-row" key={row.key}>
                                    <span className="ingredient-number">{index + 1}</span>
                                    <SearchableDropdown
                                        label={`Ingredient ${index + 1}`}
                                        value={row.inventoryId}
                                        options={availableInventory.map(item => ({
                                            value: String(item.id),
                                            label: `${item.name} (${item.unit})`
                                        }))}
                                        onChange={inventoryId => updateIngredient(row.key, { inventoryId })}
                                        placeholder="Search inventory"
                                    />
                                    <label>
                                        Amount
                                        <span className="ingredient-amount">
                                            <input
                                                type="number"
                                                value={row.quantity}
                                                onChange={event => updateIngredient(row.key, { quantity: event.target.value })}
                                                aria-label={`Amount for ingredient ${index + 1}`}
                                                min="0.0001"
                                                max="1000000"
                                                step="any"
                                                placeholder="0"
                                            />
                                            <span>{selectedIngredient?.unit || 'unit'}</span>
                                        </span>
                                    </label>
                                </div>
                            );
                        })}
                    </div>

                    <button type="button" className="new-drink-secondary" onClick={addIngredientRow}>Add Ingredient</button>
                </fieldset>

                {loading && <p role="status">Loading ingredients...</p>}
                {error && <p className="new-drink-error" role="alert">{error}</p>}
                {message && <p className="new-drink-success" role="status">{message}</p>}

                <div className="new-drink-actions">
                    <a href="/manager?tab=menu" className="new-drink-cancel">Cancel</a>
                    <button type="submit" disabled={loading || submitting}>
                        {submitting ? 'Adding Drink...' : 'Add Drink'}
                    </button>
                </div>
            </form>
        </main>
    );
}

function InventoryRow({ item, onUpdate }) {
    const [amount, setAmount] = useState(item.amountRemaining);
    const isModified = String(amount) !== String(item.amountRemaining);

    return (
        <li className="item-row">
            <span>{item.name} ({item.unit})</span>
            <div className="inline-form">
                <form onSubmit={(e) => onUpdate(item.id, amount, e)} className="inline-form" style={{margin: 0}}>
                    <input type="number" step="0.1" value={amount} onChange={e => setAmount(e.target.value)} style={{width: '90px'}} />
                    <button type="submit" className="btn btn-purple" style={{padding: '4px 8px'}}>Update</button>
                    {isModified && (
                        <button type="button" className="btn btn-cancel" style={{padding: '4px 8px'}} onClick={() => setAmount(item.amountRemaining)}>Cancel</button>
                    )}
                </form>
            </div>
        </li>
    );
}

function EmployeeRow({ emp, onUpdate, onRemove }) {
    const [pay, setPay] = useState(emp.pay);
    const isModified = Number(pay) !== Number(emp.pay);

    return (
        <tr>
            <td>{emp.id}</td>
            <td>{emp.name}</td>
            <td>
                <form onSubmit={(e) => onUpdate(emp.id, pay, e)} className="inline-form" style={{margin: 0}}>
                    <span>$</span>
                    <input type="number" step="0.5" value={pay} onChange={e => setPay(e.target.value)} style={{width: '60px'}} />
                    <button type="submit" className="btn btn-purple" style={{padding: '2px 6px', fontSize: '11px'}}>Update</button>
                    {isModified && (
                        <button type="button" className="btn btn-cancel" style={{padding: '2px 6px', fontSize: '11px'}} onClick={() => setPay(emp.pay)}>Cancel</button>
                    )}
                </form>
            </td>
            <td>{emp.role}</td>
            <td>
                <button 
                    type="button" 
                    className="btn btn-danger" 
                    style={{padding: '2px 6px', fontSize: '11px'}}
                    onClick={() => onRemove(emp.id)}
                >
                    Remove
                </button>
            </td>
        </tr>
    );
}

function MenuRow({ item, onUpdate, onSetActive }) {
    const [price, setPrice] = useState(item.price);
    const isModified = String(price) !== String(item.price);

    return (
        <li className="item-row">
            <span>{item.name} [{item.category}]{!item.isActive && ' (Retired)'}</span>
            <div className="inline-form">
                <form onSubmit={(e) => onUpdate(item.id, price, e)} className="inline-form" style={{margin: 0}}>
                    <span>$</span>
                    <input type="number" step="0.01" value={price} onChange={e => setPrice(e.target.value)} style={{width: '50px'}} />
                    <button type="submit" className="btn btn-purple" style={{padding: '4px 8px'}}>Update</button>
                    {isModified && (
                        <button type="button" className="btn btn-cancel" style={{padding: '4px 8px'}} onClick={() => setPrice(item.price)}>Cancel</button>
                    )}
                </form>
                <button
                    type="button"
                    className={`btn ${item.isActive ? 'btn-danger' : 'btn-purple'}`}
                    style={{padding: '4px 8px'}}
                    onClick={() => onSetActive(item.id, !item.isActive)}
                >
                    {item.isActive ? 'Retire' : 'Restore'}
                </button>
            </div>
        </li>
    );
}
