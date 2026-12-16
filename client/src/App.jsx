import HubPage from './pages/HubPage.jsx';
import CashierPage from './pages/CashierPage.jsx';
import ManagerPage from './pages/ManagerPage.jsx';
import KioskPage from './pages/KioskPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import StaffPage from './pages/StaffPage.jsx';

function App() {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';

    switch (path) {
        case '/staff':
            return <StaffPage />;
        case '/login':
            return <LoginPage />;
        case '/':
            return <HubPage />;

        case '/cashier':
            return <CashierPage />;

        case '/manager':
        case '/manager/reports':
        case '/manager/menu/new':
            return <ManagerPage />;

        case '/kiosk':
            return <KioskPage />;

        default:
            return <h1>Page Not Found</h1>;
    }
}

export default App;
