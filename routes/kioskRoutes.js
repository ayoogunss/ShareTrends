const express = require("express");
const { Credentials, Translator } = require("@translated/lara");
const router = express.Router();

const {
    requireCustomerCsrf
} = require("../middleware/customerAuth");


const allowedOrigin = "http://localhost:5173";

// Allow the React Customer Kiosk to access its Express API
router.use((req, res, next) => {
    if (req.headers.origin === allowedOrigin) {
        res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
        res.setHeader("Vary", "Origin");
        res.setHeader(
            "Access-Control-Allow-Methods",
            "GET, POST, OPTIONS"
        );
        res.setHeader(
            "Access-Control-Allow-Headers",
            "Content-Type, X-CSRF-Token"
        );
        res.setHeader(
            "Access-Control-Allow-Credentials",
            "true"
        );
    }

    if (req.method === "OPTIONS") {
        return res.sendStatus(204);
    }

    next();
});

const kioskController = require("../controllers/kioskController");

const laraCredentials = new Credentials(
    process.env.LARA_ACCESS_KEY_ID,
    process.env.LARA_ACCESS_KEY_SECRET
);
const laraTranslator = new Translator(laraCredentials);
const translationCache = new Map();

const LARA_TARGET_MAP = {
    ES: "es-ES",
    FR: "fr-FR",
    DE: "de-DE",
    ZH: "zh-CN",
    IT: "it-IT",
    PT: "pt-PT",
    JA: "ja-JP",
};

// Display kiosk with menu items from PostgreSQL
router.get("/", kioskController.showKiosk);

// Return menu data to the React Customer Kiosk
router.get("/menu-items", kioskController.getMenuItems);

// Receive customer checkout requests
router.post(
    "/checkout",
    requireCustomerCsrf,
    kioskController.checkout
);

// Translate kiosk UI labels and menu strings via Lara
router.post("/translate", async (req, res) => {
    try {
        const { texts, targetLang } = req.body;

        if (!Array.isArray(texts) || typeof targetLang !== "string" || !targetLang.trim()) {
            return res.status(400).json({ error: "texts array and targetLang string are required" });
        }

        const code = targetLang.trim().toUpperCase();
        if (code === "EN" || code === "EN-US") {
            return res.json({ translations: texts });
        }

        if (!process.env.LARA_ACCESS_KEY_ID || !process.env.LARA_ACCESS_KEY_SECRET) {
            return res.status(500).json({ error: "Lara credentials are missing on server" });
        }

        const laraTarget = LARA_TARGET_MAP[code] || targetLang.trim();
        const results = new Array(texts.length);

        for (let idx = 0; idx < texts.length; idx++) {
            const str = texts[idx];
            if (typeof str !== "string" || str.trim().length === 0) {
                results[idx] = str;
                continue;
            }

            const cacheKey = `${laraTarget}::${str}`;
            if (translationCache.has(cacheKey)) {
                results[idx] = translationCache.get(cacheKey);
                continue;
            }

            const translated = await laraTranslator.translate(str, "en-US", laraTarget);
            const outputText =
                typeof translated === "string"
                    ? translated
                    : (translated?.translation ?? translated?.text ?? str);

            translationCache.set(cacheKey, outputText);
            results[idx] = outputText;
        }

        return res.json({ translations: results });
    } catch (err) {
        console.error("Error in POST /kiosk/translate:", err);
        return res.status(500).json({ error: "Translation failed" });
    }
});

module.exports = router;
