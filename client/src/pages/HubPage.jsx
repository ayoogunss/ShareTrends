import '../styles/hub.css';

function HubPage() {
    return (
        <main className="hub-container">
            <h1>POS System</h1>
            <p>Select a portal to continue</p>

            <div className="portal-options">

                <a href="/cashier" className="portal-card">
                    <h2>Cashier Screen</h2>
                    <p>Process customer orders</p>
                </a>

                <a href="/manager" className="portal-card">
                    <h2>Manager Dashboard</h2>
                    <p>Manage restaurant operations</p>
                </a>

                <a href="/kiosk" className="portal-card">
                    <h2>Customer Kiosk</h2>
                    <p>Self-service ordering</p>
                </a>

            </div>
        </main>
    );
}

export default HubPage;