
document.addEventListener("DOMContentLoaded", () => {
    // Stores the items currently in the customer's cart
    const cart = [];

    // Get elements from kiosk.ejs
    const addButtons = document.querySelectorAll(".add-to-cart");
    const cartItems = document.getElementById("cart-items");
    const subtotalDisplay = document.getElementById("subtotal");
    const taxDisplay = document.getElementById("tax");
    const totalDisplay = document.getElementById("total");
    const checkoutButton = document.getElementById("checkout-button");

    // Filter the displayed drinks by category
    const categoryButtons = document.querySelectorAll(".category-button");
    const menuCards = document.querySelectorAll(".menu-item");

    categoryButtons.forEach((button) => {
        button.addEventListener("click", () => {
            const selectedCategory = button.dataset.category;

            // Highlight the selected category
            categoryButtons.forEach((categoryButton) => {
                const isActive = categoryButton === button;

                categoryButton.classList.toggle("active", isActive);
                categoryButton.setAttribute(
                    "aria-pressed",
                    String(isActive)
                );
            });

            // Show only drinks matching the selected category
            menuCards.forEach((card) => {
                const drinkCategory =
                    (card.dataset.category || "").toLowerCase();

                let shouldShow = selectedCategory === "all";

                if (selectedCategory === "milk") {
                    shouldShow = drinkCategory.includes("milk") ||
                                 drinkCategory.includes("matcha");
                } else if (selectedCategory === "fruit") {
                    shouldShow = drinkCategory.includes("fruit");
                } else if (selectedCategory === "coffee") {
                    shouldShow = drinkCategory.includes("coffee");
                }

                card.hidden = !shouldShow;
            });
        });
    });

    // Add menu items to the cart
    addButtons.forEach((button) => {
        button.addEventListener("click", () => {
            const id = button.dataset.id;
            const name = button.dataset.name;
            const price = Number(button.dataset.price);

            if (!id || !name || !Number.isFinite(price) || price < 0) {
                console.error("Invalid menu item information.");
                return;
            }

            // Check if this item is already in the cart
            const existingItem = cart.find((item) => item.id === id);

            if (existingItem) {
                existingItem.quantity += 1;
            } else {
                cart.push({
                    id: id,
                    name: name,
                    price: price,
                    quantity: 1
                });
            }

            updateCart();
        });
    });

    // Handles quantity changes and removal
    cartItems.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;
        const item = cart.find((product) => product.id === id);

        if (!item) return;

        if (action === "increase") {
            item.quantity += 1;
        } else if (action === "decrease") {
            item.quantity -= 1;
        } else if (action === "remove") {
            item.quantity = 0;
        }

        // Remove items with a quantity of zero
        if (item.quantity <= 0) {
            const index = cart.indexOf(item);
            cart.splice(index, 1);
        }

        updateCart();
    });

    // Rebuilds the cart display and calculates totals
    function updateCart() {
        cartItems.replaceChildren();

        let subtotal = 0;

        if (cart.length === 0) {
            const message = document.createElement("p");
            message.textContent = "Your cart is currently empty.";
            cartItems.appendChild(message);
        }

        cart.forEach((item) => {
            subtotal += item.price * item.quantity;

            const cartRow = document.createElement("div");
            cartRow.className = "cart-item";

            const itemInfo = document.createElement("div");
            itemInfo.className = "cart-item-info";

            const itemName = document.createElement("strong");
            itemName.textContent = item.name;

            const itemPrice = document.createElement("p");
            itemPrice.textContent =
                `$${(item.price * item.quantity).toFixed(2)}`;

            itemInfo.append(itemName, itemPrice);

            const controls = document.createElement("div");
            controls.className = "cart-controls";

            // Buttons for quantity adjustments
            const actions = [
                { action: "decrease", text: "−" },
                { action: "increase", text: "+" },
                { action: "remove", text: "Remove" }
            ];

            actions.forEach(({ action, text }) => {
                const control = document.createElement("button");
                control.type = "button";
                control.dataset.action = action;
                control.dataset.id = item.id;
                control.textContent = text;
                control.setAttribute(
                    "aria-label",
                    `${action} ${item.name}`
                );
                controls.appendChild(control);
            });

            const quantity = document.createElement("span");
            quantity.textContent = `Qty: ${item.quantity}`;

            cartRow.append(itemInfo, quantity, controls);
            cartItems.appendChild(cartRow);
        });

        const subtotalCents = Math.round(subtotal * 100);
const taxCents = Math.round(subtotalCents * 0.08);
const totalCents = subtotalCents + taxCents;

subtotalDisplay.textContent = `$${(subtotalCents / 100).toFixed(2)}`;
taxDisplay.textContent = `$${(taxCents / 100).toFixed(2)}`;
totalDisplay.textContent = `$${(totalCents / 100).toFixed(2)}`;

        // Checkout will be implemented in a later commit
        checkoutButton.disabled = cart.length === 0;
    }

    
    // Submit the customer's order to the backend
    checkoutButton.addEventListener("click", async () => {
        if (cart.length === 0) {
            alert("Your cart is empty.");
            return;
        }

        // Only send item IDs and quantities.
        // The server calculates prices using PostgreSQL.
        const orderItems = cart.map((item) => ({
            menuItemId: Number(item.id),
            quantity: item.quantity
        }));

        checkoutButton.disabled = true;
        checkoutButton.textContent = "Processing...";

        try {
            const response = await fetch("/kiosk/checkout", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    items: orderItems
                })
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message || "Checkout failed."
                );
            }

            // Show confirmation after successful checkout
            alert(
                `Order #${result.order.orderId} confirmed!\n` +
                `Total: $${result.order.totalAmount}`
            );

            // Clear cart after successful checkout
            cart.length = 0;
            updateCart();

        } catch (error) {
            console.error("Checkout error:", error);
            alert(error.message || "Unable to process order.");
        } finally {
            checkoutButton.textContent = "Checkout";
            checkoutButton.disabled = cart.length === 0;
        }
    });

    // Initialize the cart
    updateCart();
});
