const fs = require("node:fs");
const path = require("node:path");
const { createKioskOrder } = require("../services/createKioskOrder");
const getAllMenuItems = require("../database/getAllMenuItems");

// Display the kiosk page with live menu data

async function showKiosk(req, res) {
    try {
        const manifestPath = path.join(
            __dirname,
            "../public/react/.vite/manifest.json"
        );

        const manifest = JSON.parse(
            fs.readFileSync(manifestPath, "utf8")
        );

        const entry = manifest["src/main.jsx"];

        if (!entry || !entry.file) {
            throw new Error("React entry point not found.");
        }

        const reactScript = `/react/${entry.file}`;
        const reactStyles = (entry.css || []).map(
            (stylesheet) => `/react/${stylesheet}`
        );

        res.render("kiosk", {
            reactScript,
            reactStyles
        });
    } catch (error) {
        console.error("Error loading React Kiosk:", error);

        res.status(500).send(
            "Unable to load the kiosk. Please try again later."
        );
    }
}



/**
 * Return menu items as JSON for the React Customer Kiosk.
 */
async function getMenuItems(req, res) {
    try {
        const menuItems = await getAllMenuItems();

        return res.status(200).json({
            success: true,
            menuItems
        });
    } catch (error) {
        console.error("Error fetching kiosk menu:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to load the menu."
        });
    }
}


/**
 * Process a customer kiosk checkout request.
 */
async function checkout(req, res) {
    try {
        const {
            items,
            customerName,
            pointsToRedeem = 0
        } = req.body || {};


if (
    typeof customerName !== 'string' ||
    !customerName.trim() ||
    customerName.trim().length > 80
) {
    return res.status(400).json({
        success: false,
        message: "Please enter a valid customer name."
    });
}

const validatedCustomerName = customerName.trim();

        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Your cart is empty or invalid."
            });
        }

        // Kiosk orders need a dedicated cashier ID.
        // Do not accept this ID from the customer's browser.
        const cashierId = Number(process.env.KIOSK_CASHIER_ID);

        if (!Number.isSafeInteger(cashierId) || cashierId <= 0) {
            return res.status(503).json({
                success: false,
                message: "Kiosk checkout is not configured yet."
            });
        }

const order = await createKioskOrder({
    cashierId,
    customerId: req.customer?.customer_id ?? null,
    customerName: validatedCustomerName,
    pointsToRedeem,
    items
});
        return res.status(201).json({
            success: true,
            message: "Order created successfully.",
            order
        });

        } catch (error) {
        console.error("Kiosk checkout error:", error);

        const status = Number.isInteger(error.status)
            ? error.status
            : 500;

        return res.status(status).json({
            success: false,
            message:
                status === 500
                    ? "Unable to process your order."
                    : error.message
        });
    }
}

module.exports = {
    showKiosk,
    getMenuItems,
    checkout
};
