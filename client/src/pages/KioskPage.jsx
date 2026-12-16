import { useEffect, useRef, useState } from 'react';
import CustomerAuthPanel from '../components/customerAuthPanel';
import CUSTOMER_AUTH_TEXT from '../constants/customerAuthText';
import {
    getCustomerSession,
    logoutCustomer
} from '../api/customerAuthApi';
import '../styles/kiosk.css';
import { WeatherDisplay } from './WeatherDisplay';

const KIOSK_API_BASE = import.meta.env.DEV
    ? 'http://localhost:3000'
    : '';

const KIOSK_PREFERENCES = {
    mochaMode: 'kiosk-mocha-mode',
    largeText: 'kiosk-large-text'
};

const normalizeCategory = value => String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');

function readPreference(key) {
    try {
        return window.localStorage.getItem(key) === 'true';
    } catch {
        return false;
    }
}

function savePreference(key, value) {
    try {
        window.localStorage.setItem(key, String(value));
    } catch {
        // The kiosk remains usable when browser storage is unavailable.
    }
}


const TOPPING_OPTIONS = [
    {
        name: 'Tapioca Pearls',
        inventoryId: 21,
        price: 0.50,
        quantityOz: 2
    },
    {
        name: 'Popping Boba',
        inventoryId: 30,
        price: 0.75,
        quantityOz: 2
    },
    {
        name: 'Coffee Jelly',
        inventoryId: 29,
        price: 0.50,
        quantityOz: 2
    },
    {
        name: 'Pudding',
        inventoryId: 25,
        price: 2.00,
        quantityOz: 2
    },
    {
        name: 'Cheese Foam',
        inventoryId: 60,
        price: 2.00,
        quantityOz: 2
    }
];


const KIOSK_LABELS = {
    brandName: 'ShareTrends',
    tagline: 'Self-Service Ordering',
    defaultPurple: 'Default Purple',
    mochaHighContrast: 'Mocha High Contrast',
    standardText: 'Standard Text',
    largeText: 'Large Text',
    returnHub: 'Return to Portal Hub',
    languageLabel: 'Language',
    freshLabel: 'FRESHLY MADE FOR YOU',
    cravingHeading: 'What are you craving today?',
    cravingSubtext: 'Pick a drink below to start your order.',
    exploreHeading: 'Explore Our Menu',
    exploreSubtext: "Choose something you'll love to drink.",
    drinksAvailableSuffix: 'Drinks Available',
    allDrinks: 'All Drinks',
    searchPlaceholder: 'Search for your favorite drink...',
    searchAria: 'Search drinks',
    clearSearchAria: 'Clear search',
    loadingDrinks: 'Loading drinks...',
    loadError: 'Unable to load the menu. Please try again.',
    noMenuItems: 'No menu items are currently available.',
    noSearchMatches: 'No drinks found. Try another search!',
    addButton: '+ Add',
    orderHeading: 'Your Order',
    orderSubtext: 'Review your drinks before checkout.',
    emptyCart: 'No drinks added yet.',
    iceLabel: 'Ice',
    sugarLabel: 'Sugar',
    temperatureLabel: 'Temperature',
    toppingsLabel: 'Toppings',
    eachSuffix: 'each',
    decreaseAriaPrefix: 'Decrease',
    increaseAriaPrefix: 'Increase',
    quantityAriaSuffix: 'quantity',
    removeAriaPrefix: 'Remove',
    removeButton: 'Remove',
    subtotalLabel: 'Subtotal',
    taxLabel: 'Tax (8%)',
    totalLabel: 'Total',
    processingButton: 'Processing...',
    checkoutButton: 'Checkout',
    confirmCheckoutTitle: 'Are you sure?',
    confirmCheckoutMessage: 'Submit this order now?',
    orderMoreButton: 'Order More',
    confirmOrderButton: 'Yes',
    checkoutFailed: 'Checkout failed. Please try again.',
    checkoutNote: 'Your order is prepared fresh after checkout.',
    customizeTitle: 'Customize Your Drink',
    closeCustomizationAria: 'Close customization',
    icePreferenceLegend: 'Ice Preference',
    sugarLevelLegend: 'Sugar Level',
    temperatureLegend: 'Temperature',
    toppingsLegend: 'Toppings (Extra Charge)',
    addToOrderButton: 'Add to Order',
    iceRegular: 'Regular ice',
    iceNone: 'No ice',
    iceLess: 'Less ice',
    iceMore: 'More ice',
    sugarHigh: 'High',
    sugarMedium: 'Medium',
    sugarLow: 'Low',
    sugarNone: 'No sugar',
    tempHot: 'Hot',
    tempCold: 'Cold',
    unavailableForCategory: 'Not available for this category.',
    iceUnavailableHot: 'Not available for hot items.',
    preparingKiosk: 'Preparing the customer kiosk…',
    rewardsPoints: 'rewards points',
    signingOut: 'Signing Out…',
    signOutGuestMode: 'Sign Out / Use Guest Mode',
    guestLabel: 'Guest',
    endingCustomerSession: 'Ending Customer Session…',
    rewardsSessionExpired: 'Your rewards session expired. You can continue ordering as a guest.',
    rewardsUnavailable: 'Rewards sign-in is temporarily unavailable. You can still continue as a guest.',
    rewardsSessionActive: 'The rewards session is still active. Please try again.',
    signedOutGuest: 'You are now signed out and ordering as a guest.',
    signOutFailed: 'Unable to sign out. Please try again.',
    redeemRewards: 'Redeem rewards',
    doNotRedeemPoints: 'Do not redeem points',
    points: 'points',
    off: 'off',
    available: 'Available',
    maximumDiscount: 'Maximum discount',
    redemptionRequirement: 'At least 2,500 points and a $5.00 eligible subtotal are required.',
    originalSubtotal: 'Original subtotal',
    rewardsDiscount: 'Rewards discount',
    originalEligibleSubtotal: 'Original eligible subtotal',
    taxReceipt: 'Tax',
    tip: 'Tip',
    finalTotal: 'Final total',
    pointsRedeemed: 'Points redeemed',
    pointsEarned: 'Points earned',
    updatedRewardsBalance: 'Updated rewards balance',
    order: 'Order',
    thankYou: 'Thank you',
    orderConfirmed: 'Your order is confirmed.',
    returningToSignIn: 'Returning to customer sign-in in',
    second: 'second',
    seconds: 'seconds',
    doneSignOut: 'Done - Sign Out Now',
    done: 'Done'
};

function LanguageSelector({ id, lang, onChange, label }) {
    return (
        <div className="kiosk-language-selector">
            <label htmlFor={id}>{label}{' '}</label>
            <select
                id={id}
                value={lang}
                onChange={(event) => onChange(event.target.value)}
            >
                <option value="EN">English</option>
                <option value="ES">Español</option>
                <option value="FR">Français</option>
                <option value="DE">Deutsch</option>
                <option value="ZH">中文</option>
            </select>
        </div>
    );
}

function KioskPage() {
    const [menuItems, setMenuItems] = useState([]);
    const [mochaMode, setMochaMode] = useState(() =>
        readPreference(KIOSK_PREFERENCES.mochaMode)
    );
    const [largeText, setLargeText] = useState(() =>
        readPreference(KIOSK_PREFERENCES.largeText)
    );
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [cart, setCart] = useState([]);
    const [confirmingCheckout, setConfirmingCheckout] = useState(false);
    const [checkingOut, setCheckingOut] = useState(false);
    const [checkoutMessage, setCheckoutMessage] = useState('');
    const [lang, setLang] = useState('EN');
    const [tMap, setTMap] = useState({});
    const [pointsToRedeem, setPointsToRedeem] = useState(0);
    const [orderCompleted, setOrderCompleted] = useState(false);
    const [completedOrder, setCompletedOrder] = useState(null);
    const [completionSeconds, setCompletionSeconds] = useState(60);
    const [checkedInName, setCheckedInName] = useState('');
    const [customer, setCustomer] = useState(null);
    const [csrfToken, setCsrfToken] = useState('');
    const [authLoading, setAuthLoading] = useState(true);
    const [authMessage, setAuthMessage] = useState('');
    const [endingCustomerSession, setEndingCustomerSession] = useState(false);
    const customerRef = useRef(null);
    const completionFinishRef = useRef(null);
    const [customizingItem, setCustomizingItem] = useState(null);

    
const [customization, setCustomization] = useState({
    ice: 'Regular ice',
    sugar: 'Medium',
    temperature: 'Cold',
    size: 'Medium',
    toppings: []
});


    const t = (str) => {
        if (!str || lang === 'EN') return str;
        return tMap[str] || str;
    };

    const toppingsTotal = customization.toppings.reduce(
    (total, toppingName) => {
        const topping = TOPPING_OPTIONS.find(
            (option) => option.name === toppingName
        );

        return total + (topping?.price || 0);
    },
    0
    );

    const customizedDrinkPrice = customizingItem
    ? Number(customizingItem.base_price) + toppingsTotal
    : 0;

useEffect(() => {
    savePreference(KIOSK_PREFERENCES.mochaMode, mochaMode);
}, [mochaMode]);

useEffect(() => {
    savePreference(KIOSK_PREFERENCES.largeText, largeText);
}, [largeText]);

useEffect(() => {
    const controller = new AbortController();

    async function synchronizeCustomerSession(isInitialLoad) {
        try {
            const result = await getCustomerSession(
                controller.signal
            );

            if (controller.signal.aborted) {
                return;
            }

            const previouslyAuthenticated =
                Boolean(customerRef.current);

            customerRef.current = result.customer;
            setCustomer(result.customer);
            setCsrfToken(result.csrfToken);

            if (isInitialLoad && result.customer) {
                setCheckedInName(
                    `${result.customer.first_name} ${result.customer.last_name}`
                );
            }

            if (
                !isInitialLoad &&
                previouslyAuthenticated &&
                !result.customer
            ) {
                setAuthMessage(
                    KIOSK_LABELS.rewardsSessionExpired
                );
            }
        } catch (requestError) {
            if (requestError.name !== 'AbortError') {
                setAuthMessage(
                    KIOSK_LABELS.rewardsUnavailable
                );
            }
        } finally {
            if (
                isInitialLoad &&
                !controller.signal.aborted
            ) {
                setAuthLoading(false);
            }
        }
    }

    synchronizeCustomerSession(true);

    const sessionCheck = window.setInterval(() => {
        synchronizeCustomerSession(false);
    }, 60 * 1000);

    return () => {
        controller.abort();
        window.clearInterval(sessionCheck);
    };
}, []);

useEffect(() => {
    const controller = new AbortController();

    async function loadMenu() {
        try {
           const response = await fetch(`${KIOSK_API_BASE}/kiosk/menu-items`, {
    signal: controller.signal
                });

            if (!response.ok) {
                throw new Error('Unable to load menu items.');
            }

            const data = await response.json();

            if (!data.success || !Array.isArray(data.menuItems)) {
                throw new Error('Invalid menu response.');
            }

            setMenuItems(data.menuItems);
        } catch (err) {
            if (err.name !== 'AbortError') {
                    setError(KIOSK_LABELS.loadError);
            }
        } finally {
            if (!controller.signal.aborted) {
                setLoading(false);
            }
        }
    }

    loadMenu();

    return () => controller.abort();
    }, []);

    useEffect(() => {
        if (lang === 'EN') {
            setTMap({});
            return;
        }

        const dynamicStrings = menuItems.flatMap((item) => [
            item.item_name,
            item.category,
        ]);
        const toppingNames = TOPPING_OPTIONS.map((option) => option.name);

        const uniqueTexts = [
            ...new Set([
                ...Object.values(KIOSK_LABELS),
                ...Object.values(CUSTOMER_AUTH_TEXT),
                ...dynamicStrings,
                ...toppingNames,
            ]),
        ].filter((str) => typeof str === 'string' && str.trim().length > 0);

        if (uniqueTexts.length === 0) return;

        let cancelled = false;

        (async () => {
            try {
                const response = await fetch(`${KIOSK_API_BASE}/kiosk/translate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ texts: uniqueTexts, targetLang: lang }),
                });

                const data = await response.json();
                if (!response.ok || !Array.isArray(data.translations) || cancelled) {
                    return;
                }

                const nextMap = {};
                uniqueTexts.forEach((orig, idx) => {
                    nextMap[orig] = data.translations[idx] ?? orig;
                });
                setTMap(nextMap);
            } catch (err) {
                console.error('Failed to translate kiosk text:', err);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [lang, menuItems]);

    const menuCategories = [...new Set(
        menuItems
            .map((item) => String(item.category || '').trim())
            .filter(Boolean)
    )];

    const filteredMenuItems = menuItems.filter((item) => {
    const category = String(item.category || '').trim();
    const itemName = String(item.item_name || '').toLowerCase();
    const search = searchQuery.trim().toLowerCase();

    const matchesCategory =
        selectedCategory === 'all' || category === selectedCategory;

    const matchesSearch = itemName.includes(search);

    return matchesCategory && matchesSearch;
    });


const previousFocusRef = useRef(null);

function storeCustomer(nextCustomer) {
    customerRef.current = nextCustomer;
    setCustomer(nextCustomer);
}

function resetForNewCustomer() {
    setCheckedInName('');
    setCart([]);
    setSearchQuery('');
    setSelectedCategory('all');
    setCheckoutMessage('');
    setConfirmingCheckout(false);
    setPointsToRedeem(0);
    setOrderCompleted(false);
    setCompletedOrder(null);
    setCustomizingItem(null);
    setAuthMessage('');
}

function handleAuthenticated(
    authenticatedCustomer,
    nextCsrfToken,
    message
) {
    storeCustomer(authenticatedCustomer);
    setCsrfToken(nextCsrfToken);
    setCheckedInName(
        `${authenticatedCustomer.first_name} ${authenticatedCustomer.last_name}`
    );
    setAuthMessage(message);
}

function handleContinueAsGuest(name) {
    storeCustomer(null);
    setCheckedInName(name);
    setAuthMessage('');
}

async function leaveCustomerSession({ resetOrder = false } = {}) {
    if (endingCustomerSession) {
        return false;
    }

    if (!customer) {
        if (resetOrder) {
            resetForNewCustomer();
        }

        return true;
    }

    setEndingCustomerSession(true);
    setAuthMessage('');

    try {
        let anonymousSession;

        try {
            await logoutCustomer(csrfToken);
        } catch (requestError) {
            /*
             * A 403 can mean the fixed-duration session expired before
             * logout. Recheck the server before deciding whether another
             * logout request is necessary.
             */
            if (requestError.status !== 403) {
                throw requestError;
            }

            const refreshedSession =
                await getCustomerSession();

            if (refreshedSession.customer) {
                await logoutCustomer(
                    refreshedSession.csrfToken
                );
            } else {
                anonymousSession = refreshedSession;
            }
        }

        if (!anonymousSession) {
            anonymousSession = await getCustomerSession();
        }

        if (anonymousSession.customer) {
            throw new Error(
                KIOSK_LABELS.rewardsSessionActive
            );
        }

        storeCustomer(null);
        setCsrfToken(anonymousSession.csrfToken);

        // Do not expose the previous customer's order or rewards details
        // after their authenticated session ends.
        setCheckoutMessage('');
        setOrderCompleted(false);
        setCompletedOrder(null);
        setPointsToRedeem(0);

        if (resetOrder) {
            resetForNewCustomer();
        } else {
            setAuthMessage(
                KIOSK_LABELS.signedOutGuest
            );
        }

        return true;
    } catch (requestError) {
        setAuthMessage(
            requestError.message ||
                KIOSK_LABELS.signOutFailed
        );

        return false;
    } finally {
        setEndingCustomerSession(false);
    }
}

async function handleNewCustomer() {
    if (customer) {
        await leaveCustomerSession({ resetOrder: true });
        return;
    }

    resetForNewCustomer();
}

completionFinishRef.current = handleNewCustomer;

useEffect(() => {
    if (!orderCompleted || !completedOrder) {
        return undefined;
    }

    setCompletionSeconds(60);

    const countdown = window.setInterval(() => {
        setCompletionSeconds((previousSeconds) =>
            Math.max(previousSeconds - 1, 0)
        );
    }, 1000);

    const automaticFinish = window.setTimeout(() => {
        completionFinishRef.current?.();
    }, 60000);

    return () => {
        window.clearInterval(countdown);
        window.clearTimeout(automaticFinish);
    };
}, [orderCompleted, completedOrder]);

async function handleReturnToHub(event) {
    event.preventDefault();

    if (customer) {
        const signedOut = await leaveCustomerSession();

        if (!signedOut) {
            return;
        }
    }

    window.location.assign('/');
}

function openCustomization(item, event) {
    previousFocusRef.current = event.currentTarget;

    if (normalizeCategory(item.category) === 'food') {
        addToCart(item, null);
        return;
    }

    setCustomizingItem(item);

        
setCustomization({
    ice: 'Regular ice',
    sugar: 'Medium',
    temperature: 'Cold',
    size: 'Medium',
    toppings: []
});

    }

    function closeCustomization() {
    setCustomizingItem(null);

    requestAnimationFrame(() => {
        previousFocusRef.current?.focus();
    });
}



useEffect(() => {
    if (!customizingItem) return;

    function handleKeyDown(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            closeCustomization();
            return;
        }

        if (event.key !== 'Tab') return;

        const modal = document.querySelector('.customization-modal');
        if (!modal) return;

        const focusable = Array.from(
            modal.querySelectorAll(
                'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'
            )
        ).filter(element => element.getClientRects().length > 0);

        if (focusable.length === 0) {
            event.preventDefault();
            modal.focus();
            return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (!modal.contains(document.activeElement)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
        document.removeEventListener('keydown', handleKeyDown);
    };
}, [customizingItem]);




function addToCart(item, preferences) {
    const selectedToppings = preferences ? [...preferences.toppings].sort() : [];

    const toppingPrice = selectedToppings.reduce(
        (total, toppingName) => {
            const topping = TOPPING_OPTIONS.find(
                (option) => option.name === toppingName
            );

            return total + (topping?.price || 0);
        },
        0
    );

    const cartKey = [
    item.menu_item_id,
    preferences?.ice,
    preferences?.sugar,
    preferences?.temperature,
    preferences?.size,
    ...selectedToppings
].join('|');

    setCart((previousCart) => {
        const existingItem = previousCart.find(
            (cartItem) => cartItem.cartKey === cartKey
        );

        if (existingItem) {
            return previousCart.map((cartItem) =>
                cartItem.cartKey === cartKey
                    ? {
                        ...cartItem,
                        quantity: cartItem.quantity + 1
                    }
                    : cartItem
            );
        }

        return [
            ...previousCart,
            {
                cartKey,
                menu_item_id: item.menu_item_id,
                item_name: item.item_name,
                base_price: Number(item.base_price),
                toppingPrice,
                quantity: 1,
                category: item.category,
                customization: preferences ? {
                    ...preferences,
                    toppings: selectedToppings
                } : null
            }
        ];
    });
    }

    function changeQuantity(cartKey, amount) {
    setCart((previousCart) =>
        previousCart
            .map((item) =>
                item.cartKey === cartKey
                    ? {
                        ...item,
                        quantity: item.quantity + amount
                    }
                    : item
            )
            .filter((item) => item.quantity > 0)
    );
    }

    function removeFromCart(cartKey) {
    setCart((previousCart) =>
        previousCart.filter(
            (item) => item.cartKey !== cartKey
        )
    );
    }

    async function handleCheckout() {
    if (checkingOut || cart.length === 0) {
        return;
    }

    setCheckingOut(true);
    setCheckoutMessage('');
    setOrderCompleted(false);
    setCompletedOrder(null);

    try {
        const response = await fetch(`${KIOSK_API_BASE}/kiosk/checkout`, {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': csrfToken
            },


body: JSON.stringify({
    customerName: checkedInName,
    pointsToRedeem: previewPointsToRedeem,
    items: cart.map((item) => ({
        menuItemId: Number(item.menu_item_id),
        quantity: item.quantity,
        ice: item.customization?.ice ?? 'Regular ice',
        sugar: item.customization?.sugar ?? 'Medium',
        temperature: item.customization?.temperature ?? 'Cold',
        toppings: item.customization?.toppings ?? []
    }))
                })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(
                data.message ||
                data.error ||
                'Unable to process your order.'
            );
        }

        setCart([]);
        setPointsToRedeem(0);
        setCompletedOrder(data.order);

        if (
            customer &&
            data.order.updatedPointsBalance !== null
        ) {
            const nextPointsBalance =
                Number(data.order.updatedPointsBalance);

            if (
                Number.isSafeInteger(nextPointsBalance) &&
                nextPointsBalance >= 0
            ) {
                storeCustomer({
                    ...customer,
                    points_balance: nextPointsBalance
                });
            }
        }

        setCheckoutMessage(
            `${t(KIOSK_LABELS.thankYou)}, ${checkedInName}! ${t(KIOSK_LABELS.orderConfirmed)}`
        );
        setConfirmingCheckout(false);
        setOrderCompleted(true);

    } catch (err) {
        setCheckoutMessage(
                err.message || t(KIOSK_LABELS.checkoutFailed)
        );
    } finally {
        setCheckingOut(false);
    }
    }

    // Calculate the original item subtotal in cents.
    const subtotalCents = cart.reduce((total, item) => {
        const basePriceCents =
            Math.round(Number(item.base_price) * 100);

        const toppingPriceCents =
            Math.round(Number(item.toppingPrice || 0) * 100);

        return total +
            (basePriceCents + toppingPriceCents) *
            item.quantity;
    }, 0);

    const availablePoints = customer
        ? Number(customer.points_balance)
        : 0;

    const validAvailablePoints =
        Number.isSafeInteger(availablePoints) &&
        availablePoints >= 0
            ? availablePoints
            : 0;

    const maximumByBalance =
        Math.floor(validAvailablePoints / 2500) * 2500;

    const maximumBySubtotal =
        Math.floor(subtotalCents / 500) * 2500;

    const maximumRedeemablePoints = customer
        ? Math.min(maximumByBalance, maximumBySubtotal)
        : 0;

    const previewPointsToRedeem = customer
        ? Math.min(
            pointsToRedeem,
            maximumRedeemablePoints
        )
        : 0;

    const rewardsDiscountCents =
        (previewPointsToRedeem / 2500) * 500;

    const discountedSubtotalCents =
        subtotalCents - rewardsDiscountCents;

    // Preserve the existing 8% tax calculation after discount.
    const taxCents = Math.round(
        discountedSubtotalCents * 8 / 100
    );

    const totalCents =
        discountedSubtotalCents + taxCents;

    useEffect(() => {
        if (pointsToRedeem !== previewPointsToRedeem) {
            setPointsToRedeem(previewPointsToRedeem);
        }
    }, [
        pointsToRedeem,
        previewPointsToRedeem
    ]);

    const formatPrice = (cents) => {
        return `$${(cents / 100).toFixed(2)}`;
    };

    const getIceLabel = (val) => {
        if (val === 'No ice') return t(KIOSK_LABELS.iceNone);
        if (val === 'Less ice') return t(KIOSK_LABELS.iceLess);
        if (val === 'More ice') return t(KIOSK_LABELS.iceMore);
        return t(KIOSK_LABELS.iceRegular);
    };

    const getSugarLabel = (val) => {
        if (val === 'High') return t(KIOSK_LABELS.sugarHigh);
        if (val === 'Low') return t(KIOSK_LABELS.sugarLow);
        if (val === 'No sugar') return t(KIOSK_LABELS.sugarNone);
        return t(KIOSK_LABELS.sugarMedium);
    };

    const getTempLabel = (val) =>
        val === 'Hot' ? t(KIOSK_LABELS.tempHot) : t(KIOSK_LABELS.tempCold);

    const isIceBlended = normalizeCategory(customizingItem?.category) === 'ice-blended';
    const iceDisabled = isIceBlended || customization.temperature === 'Hot';

    const getCustomizationSummary = (item) => {
        const itemIsIceBlended = normalizeCategory(item.category) === 'ice-blended';
        const details = [];

        if (!itemIsIceBlended && item.customization.temperature !== 'Hot') {
            details.push(`${t(KIOSK_LABELS.iceLabel)}: ${getIceLabel(item.customization.ice)}`);
        }
        details.push(`${t(KIOSK_LABELS.sugarLabel)}: ${getSugarLabel(item.customization.sugar)}`);
        if (!itemIsIceBlended) {
            details.push(`${t(KIOSK_LABELS.temperatureLabel)}: ${getTempLabel(item.customization.temperature)}`);
        }

        return details.join(' | ');
    };

    return (
        <div
            className={`kiosk-app ${mochaMode ? 'mocha-mode' : ''} ${largeText ? 'large-text' : ''}`}
        >
            <div className="kiosk-accessibility-bar">
                <button
                    type="button"
                    className="kiosk-theme-toggle"
                    onClick={() => setMochaMode((previous) => !previous)}
                    aria-pressed={mochaMode}
                >
                    {mochaMode ? <>{'☀ '}{t(KIOSK_LABELS.defaultPurple)}</> : <>{'☕ '}{t(KIOSK_LABELS.mochaHighContrast)}</>}
                </button>

                <button
                    type="button"
                    className="kiosk-theme-toggle"
                    onClick={() => setLargeText((previous) => !previous)}
                    aria-pressed={largeText}
                >
                    {largeText ? <>{'A− '}{t(KIOSK_LABELS.standardText)}</> : <>{'A+ '}{t(KIOSK_LABELS.largeText)}</>}
                </button>
            </div>

            {/* Customer Kiosk Header */}
            <header className="kiosk-header">
                <div className="header-brand">
                    <div className="brand-icon">🧋</div>

                    <div>
                        <h1>{t(KIOSK_LABELS.brandName)}</h1>
                        <p>{t(KIOSK_LABELS.tagline)}</p>
                    </div>
                </div>

                <WeatherDisplay />

                <LanguageSelector
                    id="kiosk-language-select"
                    lang={lang}
                    onChange={setLang}
                    label={t(KIOSK_LABELS.languageLabel)}
                />

                <div className="kiosk-header-actions">
                    {checkedInName && (customer ? (
                        <div className="customer-profile">
                            <div>
                                <strong>
                                    {customer.first_name} {customer.last_name}
                                </strong>

                                <span>
                                    {Number(
                                        customer.points_balance
                                    ).toLocaleString()} {t(KIOSK_LABELS.rewardsPoints)}
                                </span>
                            </div>

                            <button
                                type="button"
                                className="guest-mode-button"
                                onClick={() => leaveCustomerSession()}
                                disabled={endingCustomerSession}
                            >
                                {endingCustomerSession
                                    ? t(KIOSK_LABELS.signingOut)
                                    : t(KIOSK_LABELS.signOutGuestMode)}
                            </button>
                        </div>
                    ) : (
                        <span className="guest-customer-label">
                            {t(KIOSK_LABELS.guestLabel)}: {checkedInName}
                        </span>
                    ))}

                    <a
                        href="/"
                        className="hub-button"
                        onClick={handleReturnToHub}
                        aria-disabled={endingCustomerSession}
                    >
                        {endingCustomerSession
                            ? t(KIOSK_LABELS.endingCustomerSession)
                            : t(KIOSK_LABELS.returnHub)}
                    </a>
                </div>
            </header>
{authLoading ? (
    <main className="customer-checkin">
        <section className="customer-checkin-card">
            <div
                className="customer-checkin-icon"
                aria-hidden="true"
            >
                🧋
            </div>

            <h1>{t(CUSTOMER_AUTH_TEXT.welcomeTitle)}</h1>

            <p role="status">
                {t(KIOSK_LABELS.preparingKiosk)}
            </p>
        </section>
    </main>
) : !checkedInName ? (
    <>
        {authMessage && (
            <p
                className="auth-status-message"
                role="alert"
            >
                {t(authMessage)}
            </p>
        )}

        <CustomerAuthPanel
            csrfToken={csrfToken}
            onAuthenticated={handleAuthenticated}
            onContinueAsGuest={handleContinueAsGuest}
            translate={t}
        />
    </>
) : (
    <>

            {authMessage && (
                <p
                    className="auth-status-message"
                    role="status"
                    aria-live="polite"
                >
                    {t(authMessage)}
                </p>
            )}

            <main className="kiosk-container">
                {/* Drink Menu */}
                <section className="menu-section">
                    <div className="welcome-banner">
                        <div>
                            <span className="welcome-label">
                                {t(KIOSK_LABELS.freshLabel)}
                            </span>

                            <h2>{t(KIOSK_LABELS.cravingHeading)}</h2>

                            <p>{t(KIOSK_LABELS.cravingSubtext)}</p>
                        </div>

                        <div className="welcome-emoji" aria-hidden="true">
                            🧋
                        </div>
                    </div>

                    <div className="menu-heading">
                        <div>
                            <h2>{t(KIOSK_LABELS.exploreHeading)}</h2>
                            <p>{t(KIOSK_LABELS.exploreSubtext)}</p>
                        </div>

                        <span className="menu-count">
                            {menuItems.length} {t(KIOSK_LABELS.drinksAvailableSuffix)}
                        </span>
                    </div>

                    {/* Drink Categories */}
                    <nav
    className="menu-categories"
    aria-label="Drink categories"
                    >
    {[
                            { label: KIOSK_LABELS.allDrinks, value: 'all' },
                            ...menuCategories.map((category) => ({
                                label: category,
                                value: category
                            }))
    ].map((category) => (
        <button
            key={category.value}
            type="button"
            className={
                selectedCategory === category.value
                    ? 'category-button active'
                    : 'category-button'
            }
            aria-pressed={selectedCategory === category.value}
            onClick={() => setSelectedCategory(category.value)}
        >
                                {t(category.label)}
        </button>
    ))}
                    </nav>

                    {/* Search drinks */}
                    <div className="menu-search">
    <span className="search-icon" aria-hidden="true">
        🔍
    </span>

    <input
        type="search"
        className="menu-search-input"
                            placeholder={t(KIOSK_LABELS.searchPlaceholder)}
                            aria-label={t(KIOSK_LABELS.searchAria)}
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
    />

    {searchQuery && (
        <button
            type="button"
            className="menu-search-clear"
            onClick={() => setSearchQuery('')}
                                aria-label={t(KIOSK_LABELS.clearSearchAria)}
        >
            ✕
        </button>
    )}
                    </div>

                    {/* Menu items loaded from API */}
                    <div className="menu-grid">
    {loading ? (
        <div className="empty-menu">
                                <p>{t(KIOSK_LABELS.loadingDrinks)}</p>
        </div>
    ) : error ? (
        <div className="empty-menu">
                                <p role="alert">{t(error)}</p>
        </div>
    ) : menuItems.length === 0 ? (
        <div className="empty-menu">
                                <p>{t(KIOSK_LABELS.noMenuItems)}</p>
        </div>
    ) : filteredMenuItems.length === 0 ? (
        <div className="empty-menu">
                                <p>{t(KIOSK_LABELS.noSearchMatches)}</p>
        </div>
    ) : (
        filteredMenuItems.map((item) => (
            <article
                key={item.menu_item_id}
                className="menu-item"
                data-category={item.category}
            >
                <div className="drink-visual" aria-hidden="true">
                    <span className="drink-emoji">🧋</span>
                </div>

                <div className="drink-info">
                                        <h3>{t(item.item_name)}</h3>
                                        <p className="drink-category">{t(item.category)}</p>
                    <p className="drink-price">
                        ${Number(item.base_price).toFixed(2)}
                    </p>
                </div>

                <button
                    type="button"
                    className="add-to-cart"
                    onClick={(event) => openCustomization(item, event)}
                >
                                        {t(KIOSK_LABELS.addButton)}
                </button>
            </article>
        ))
    )}
                    </div>
                </section>

                {/* Shopping Cart */}
                <aside className="cart-section">
                    <div className="cart-header">
                        <div>
                            <h2>{t(KIOSK_LABELS.orderHeading)}</h2>
                            <p>{t(KIOSK_LABELS.orderSubtext)}</p>
                        </div>

                        <span className="cart-icon" aria-hidden="true">
                            🛒
                        </span>
                    </div>

                    <div id="cart-items">
    {cart.length === 0 ? (
                            <p>{t(KIOSK_LABELS.emptyCart)}</p>
    ) : (
        cart.map((item) => (
    <div
        key={item.cartKey}
        className="cart-item"
    >
                <div className="cart-item-info">
                                        <h3>{t(item.item_name)}</h3>

                                        {item.customization && (
    <p className="cart-customization">
        {getCustomizationSummary(item)}
    </p>
                                        )}

                                        {item.customization?.toppings?.length > 0 && (
    <p className="cart-toppings">
                                                {t(KIOSK_LABELS.toppingsLabel)}:{' '}
                                                {item.customization.toppings.map((tp) => t(tp)).join(', ')}
        {' '}
        (+${Number(item.toppingPrice || 0).toFixed(2)})
    </p>
                                        )}

                                        <p>
                                            ${(Number(item.base_price) + Number(item.toppingPrice || 0)).toFixed(2)}{' '}
                                            {t(KIOSK_LABELS.eachSuffix)}
                                        </p>
                </div>

                                    <div className="cart-item-controls">
    <div className="quantity-controls">
        <button
            type="button"
            onClick={() => changeQuantity(item.cartKey, -1)}
                                                aria-label={`${t(KIOSK_LABELS.decreaseAriaPrefix)} ${t(item.item_name)} ${t(KIOSK_LABELS.quantityAriaSuffix)}`}
        >
            −
        </button>

        <span>{item.quantity}</span>

        <button
            type="button"
            onClick={() => changeQuantity(item.cartKey, 1)}
                                                aria-label={`${t(KIOSK_LABELS.increaseAriaPrefix)} ${t(item.item_name)} ${t(KIOSK_LABELS.quantityAriaSuffix)}`}
        >
            +
        </button>
    </div>

                                        <strong>
    ${(
        (Number(item.base_price) + Number(item.toppingPrice || 0)) *
        item.quantity
    ).toFixed(2)}
                                        </strong>

    <button
        type="button"
        className="remove-item"
        onClick={() => removeFromCart(item.cartKey)}
                                            aria-label={`${t(KIOSK_LABELS.removeAriaPrefix)} ${t(item.item_name)}`}
    >
                                            {t(KIOSK_LABELS.removeButton)}
    </button>
                                    </div>
            </div>
        ))
    )}
                    </div>

                    <div className="cart-summary">
                        {customer && (
                            <div className="rewards-redemption">
                                <label htmlFor="points-to-redeem">
                                    {t(KIOSK_LABELS.redeemRewards)}
                                </label>

                                <select
                                    id="points-to-redeem"
                                    value={previewPointsToRedeem}
                                    onChange={(event) =>
                                        setPointsToRedeem(
                                            Number(event.target.value)
                                        )
                                    }
                                    disabled={maximumRedeemablePoints === 0}
                                >
                                    {Array.from(
                                        {
                                            length:
                                                maximumRedeemablePoints / 2500 + 1
                                        },
                                        (_, index) => index * 2500
                                    ).map((points) => (
                                        <option key={points} value={points}>
                                            {points === 0
                                                ? t(KIOSK_LABELS.doNotRedeemPoints)
                                                : `${points.toLocaleString()} ${t(KIOSK_LABELS.points)} — $${(
                                                    (points / 2500) * 5
                                                ).toFixed(2)} ${t(KIOSK_LABELS.off)}`}
                                        </option>
                                    ))}
                                </select>

                                <p>
                                    {t(KIOSK_LABELS.available)}:{' '}
                                    {validAvailablePoints.toLocaleString()} {t(KIOSK_LABELS.points)}
                                </p>

                                <p>
                                    {t(KIOSK_LABELS.maximumDiscount)}:{' '}
                                    {formatPrice(
                                        (maximumRedeemablePoints / 2500) * 500
                                    )}
                                </p>

                                {maximumRedeemablePoints === 0 && (
                                    <p>
                                        {t(KIOSK_LABELS.redemptionRequirement)}
                                    </p>
                                )}
                            </div>
                        )}

                        <div className="summary-row">
                            <span>{t(KIOSK_LABELS.originalSubtotal)}</span>
                            <span id="subtotal">
                                {formatPrice(subtotalCents)}
                            </span>
                        </div>

                        {rewardsDiscountCents > 0 && (
                            <div className="summary-row">
                                <span>{t(KIOSK_LABELS.rewardsDiscount)}</span>
                                <span>
                                    −{formatPrice(rewardsDiscountCents)}
                                </span>
                            </div>
                        )}

                        <div className="summary-row">
                            <span>{t(KIOSK_LABELS.taxLabel)}</span>
                            <span id="tax">{formatPrice(taxCents)}</span>
                        </div>

                        <div className="summary-row total-row">
                            <strong>{t(KIOSK_LABELS.totalLabel)}</strong>
                            <strong id="total">{formatPrice(totalCents)}</strong>
                        </div>

                        <button
    type="button"
    id="checkout-button"
    onClick={() => {
        setCheckoutMessage('');
        setConfirmingCheckout(true);
    }}
    disabled={cart.length === 0 || checkingOut}
>
    {checkingOut
        ? t(KIOSK_LABELS.processingButton)
        : t(KIOSK_LABELS.checkoutButton)}
</button>
{/* Completion details appear in the blocking modal. */}
                        <p className="checkout-note">
                            {t(KIOSK_LABELS.checkoutNote)}
                        </p>
                    </div>
                </aside>
            </main>

{confirmingCheckout && !orderCompleted && (
    <div className="completion-overlay">
        <section
            className="completion-modal checkout-review-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-review-title"
            aria-describedby="checkout-review-description"
        >
            <h2 id="checkout-review-title">
                {t(KIOSK_LABELS.confirmCheckoutTitle)}
            </h2>
            <p id="checkout-review-description">
                {t(KIOSK_LABELS.confirmCheckoutMessage)}
            </p>

            {checkoutMessage && (
                <p className="checkout-review-error" role="alert">
                    {checkoutMessage}
                </p>
            )}

            <div className="checkout-review-actions">
                <button
                    type="button"
                    className="completion-finish-button checkout-review-secondary"
                    onClick={() => {
                        setCheckoutMessage('');
                        setConfirmingCheckout(false);
                    }}
                    disabled={checkingOut}
                    autoFocus
                >
                    {t(KIOSK_LABELS.orderMoreButton)}
                </button>
                <button
                    type="button"
                    className="completion-finish-button"
                    onClick={handleCheckout}
                    disabled={checkingOut}
                >
                    {checkingOut
                        ? t(KIOSK_LABELS.processingButton)
                        : t(KIOSK_LABELS.confirmOrderButton)}
                </button>
            </div>
        </section>
    </div>
)}

{orderCompleted && completedOrder && (
    <div className="completion-overlay">
        <section
            className="completion-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="completion-title"
            aria-describedby="completion-countdown"
        >
            <p
                className="checkout-message"
                role="status"
                aria-live="polite"
            >
                {checkoutMessage}
            </p>

            <div className="checkout-confirmation">
                <h3 id="completion-title">
                    {t(KIOSK_LABELS.order)} #{completedOrder.orderId}
                </h3>

                <dl>
                    <div>
                        <dt>{t(KIOSK_LABELS.originalEligibleSubtotal)}</dt>
                        <dd>
                            ${completedOrder.originalEligibleSubtotal}
                        </dd>
                    </div>

                    <div>
                        <dt>{t(KIOSK_LABELS.rewardsDiscount)}</dt>
                        <dd>
                            -${completedOrder.rewardsDiscount}
                        </dd>
                    </div>

                    <div>
                        <dt>{t(KIOSK_LABELS.taxReceipt)}</dt>
                        <dd>${completedOrder.tax}</dd>
                    </div>

                    <div>
                        <dt>{t(KIOSK_LABELS.tip)}</dt>
                        <dd>${completedOrder.tip}</dd>
                    </div>

                    <div>
                        <dt>{t(KIOSK_LABELS.finalTotal)}</dt>
                        <dd>${completedOrder.total}</dd>
                    </div>

                    <div>
                        <dt>{t(KIOSK_LABELS.pointsRedeemed)}</dt>
                        <dd>
                            {Number(
                                completedOrder.pointsRedeemed
                            ).toLocaleString()}
                        </dd>
                    </div>

                    <div>
                        <dt>{t(KIOSK_LABELS.pointsEarned)}</dt>
                        <dd>
                            +{Number(
                                completedOrder.pointsEarned
                            ).toLocaleString()}
                        </dd>
                    </div>

                    {completedOrder.updatedPointsBalance !== null && (
                        <div>
                            <dt>{t(KIOSK_LABELS.updatedRewardsBalance)}</dt>
                            <dd>
                                {Number(
                                    completedOrder.updatedPointsBalance
                                ).toLocaleString()}
                            </dd>
                        </div>
                    )}
                </dl>
            </div>

            <p
                id="completion-countdown"
                className="completion-countdown"
                aria-live="polite"
            >
                {t(KIOSK_LABELS.returningToSignIn)}{' '}
                <strong>{completionSeconds}</strong>{' '}
                {completionSeconds === 1
                    ? t(KIOSK_LABELS.second)
                    : t(KIOSK_LABELS.seconds)}.
            </p>

            <button
                type="button"
                className="completion-finish-button"
                onClick={() =>
                    completionFinishRef.current?.()
                }
                disabled={endingCustomerSession}
                autoFocus
            >
                {endingCustomerSession
                    ? t(KIOSK_LABELS.signingOut)
                    : customer
                        ? t(KIOSK_LABELS.doneSignOut)
                        : t(KIOSK_LABELS.done)}
            </button>
        </section>
    </div>
)}

{/* Drink Customization Popup */}
{customizingItem && (
    <div
        className="customization-overlay"
        onClick={closeCustomization}
    >
        <section
            className="customization-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customization-title"
            onClick={(event) => event.stopPropagation()}
        >
            <div className="customization-header">
                <div>
                    <h2 id="customization-title">
                                    {t(KIOSK_LABELS.customizeTitle)}
                    </h2>
                                <p>{t(customizingItem.item_name)}</p>
                </div>

                <button
                    type="button"
                    autoFocus
                    onClick={closeCustomization}
                    aria-label={t(KIOSK_LABELS.closeCustomizationAria)}
                >
                    ✕
                </button>
            </div>

            <div className="customization-options">
                <fieldset disabled={iceDisabled}>
                                <legend>{t(KIOSK_LABELS.icePreferenceLegend)}</legend>

                    {iceDisabled && (
                        <p className="customization-unavailable">
                            {t(isIceBlended
                                ? KIOSK_LABELS.unavailableForCategory
                                : KIOSK_LABELS.iceUnavailableHot)}
                        </p>
                    )}

                    {['No ice', 'Less ice', 'Regular ice', 'More ice'].map((option) => (
                        <label key={option}>
                            <input
                                type="radio"
                                name="ice"
                                checked={customization.ice === option}
                                onChange={() =>
                                    setCustomization((prev) => ({
                                        ...prev,
                                        ice: option
                                    }))
                                }
                            />
                                        {getIceLabel(option)}
                        </label>
                    ))}
                </fieldset>

                <fieldset>
                                <legend>{t(KIOSK_LABELS.sugarLevelLegend)}</legend>

                    {['No sugar', 'Low', 'Medium', 'High'].map((option) => (
                        <label key={option}>
                            <input
                                type="radio"
                                name="sugar"
                                checked={customization.sugar === option}
                                onChange={() =>
                                    setCustomization((prev) => ({
                                        ...prev,
                                        sugar: option
                                    }))
                                }
                            />
                                        {getSugarLabel(option)}
                        </label>
                    ))}
                </fieldset>

                <fieldset disabled={isIceBlended}>
                                <legend>{t(KIOSK_LABELS.temperatureLegend)}</legend>

                    {isIceBlended && (
                        <p className="customization-unavailable">
                            {t(KIOSK_LABELS.unavailableForCategory)}
                        </p>
                    )}

                    {['Hot', 'Cold'].map((option) => (
                        <label key={option}>
                            <input
                                type="radio"
                                name="temperature"
                                checked={customization.temperature === option}
                                onChange={() =>
                                    setCustomization((prev) => ({
                                        ...prev,
                                        temperature: option,
                                        ice: option === 'Hot' ? 'Regular ice' : prev.ice
                                    }))
                                }
                            />
                                        {getTempLabel(option)}
                        </label>
                    ))}
                </fieldset>


<fieldset>
    <legend>{t('Cup Size')}</legend>

    {['Small', 'Medium', 'Large'].map((option) => (
        <label key={option}>
            <input
                type="radio"
                name="cup-size"
                checked={customization.size === option}
                onChange={() =>
                    setCustomization((previous) => ({
                        ...previous,
                        size: option
                    }))
                }
            />
            {t(option)}
        </label>
    ))}
</fieldset>


                            <fieldset className="customization-group">
                                <legend>{t(KIOSK_LABELS.toppingsLegend)}</legend>

    {TOPPING_OPTIONS.map((topping) => (
        <label key={topping.name}>
            <input
                type="checkbox"
                checked={customization.toppings.includes(topping.name)}
                onChange={(event) => {
                    const checked = event.target.checked;

                    setCustomization((previous) => ({
                        ...previous,
                        toppings: checked
                            ? [...previous.toppings, topping.name]
                            : previous.toppings.filter(
                                (name) => name !== topping.name
                            )
                    }));
                }}
            />

                                        {t(topping.name)} (+${topping.price.toFixed(2)})
        </label>
    ))}
                            </fieldset>
            </div>

            <div className="customization-footer">
                <strong>
                    ${customizedDrinkPrice.toFixed(2)}
                </strong>

                <button
                    type="button"
                    className="confirm-customization"
                    onClick={() => {
    addToCart(customizingItem, customization);
    closeCustomization();
                                }}
                >
                                {t(KIOSK_LABELS.addToOrderButton)}
                </button>
            </div>
        </section>
    </div>
            )}
        </>
        )}
    </div>
    );
}


export default KioskPage;
