// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import KioskPage from './KioskPage.jsx';
import { getCustomerSession } from '../api/customerAuthApi.js';

vi.mock('../api/customerAuthApi.js', () => ({
    getCustomerSession: vi.fn(() => new Promise(() => {})),
    logoutCustomer: vi.fn()
}));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
    getCustomerSession.mockImplementation(() => new Promise(() => {}));
});

it('toggles WCAG large text independently of high contrast', () => {
    const { container } = render(<KioskPage />);
    const kiosk = container.querySelector('.kiosk-app');
    const largeTextButton = screen.getByRole('button', { name: 'A+ Large Text' });
    const contrastButton = screen.getByRole('button', { name: /Mocha High Contrast/ });

    expect(kiosk.classList.contains('large-text')).toBe(false);
    expect(largeTextButton.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(largeTextButton);

    expect(kiosk.classList.contains('large-text')).toBe(true);
    expect(screen.getByRole('button', { name: 'A− Standard Text' }).getAttribute('aria-pressed')).toBe('true');
    expect(contrastButton.getAttribute('aria-pressed')).toBe('false');
});

it('translates both states of the accessibility controls', async () => {
    const translations = {
        'Default Purple': 'Morado predeterminado',
        'Mocha High Contrast': 'Alto contraste moka',
        'Standard Text': 'Texto estándar',
        'Large Text': 'Texto grande'
    };
    const translationRequests = [];
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
        if (url.endsWith('/kiosk/menu-items')) {
            return { ok: true, json: async () => ({ success: true, menuItems: [] }) };
        }
        if (url.endsWith('/kiosk/translate')) {
            const body = JSON.parse(options.body);
            translationRequests.push(body);
            return { ok: true, json: async () => ({
                translations: body.texts.map((text) => translations[text] || text)
            }) };
        }
        throw new Error(`Unexpected URL: ${url}`);
    }));

    render(<KioskPage />);
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'ES' } });

    fireEvent.click(await screen.findByRole('button', { name: '☕ Alto contraste moka' }));
    expect(screen.getByRole('button', { name: '☀ Morado predeterminado' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'A+ Texto grande' }));
    expect(screen.getByRole('button', { name: 'A− Texto estándar' })).toBeTruthy();
    expect(translationRequests.some(({ texts }) =>
        Object.keys(translations).every((text) => texts.includes(text))
    )).toBe(true);
});

it('shows each option once and disables incompatible customizations', async () => {
    getCustomerSession.mockResolvedValue({ customer: null, csrfToken: 'test-token' });
    vi.stubGlobal('fetch', vi.fn(async (url) => {
        if (url.endsWith('/kiosk/menu-items')) {
            return { ok: true, json: async () => ({
                success: true,
                menuItems: [
                    { menu_item_id: 1, item_name: 'Milk Tea', base_price: '4.00', category: 'Tea' },
                    { menu_item_id: 2, item_name: 'Smoothie', base_price: '5.00', category: 'Ice-Blended' },
                    { menu_item_id: 3, item_name: 'Cookie', base_price: '2.00', category: 'Food' }
                ]
            }) };
        }
        throw new Error(`Unexpected URL: ${url}`);
    }));

    render(<KioskPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Continue as Guest' }));
    fireEvent.change(screen.getByLabelText('Customer Name'), { target: { value: 'Guest' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start Ordering' }));

    const milkTeaCard = (await screen.findByRole('heading', { name: 'Milk Tea' })).closest('article');
    fireEvent.click(within(milkTeaCard).getByRole('button', { name: '+ Add' }));

    const iceGroup = screen.getByRole('group', { name: 'Ice Preference' });
    for (const option of ['No ice', 'Less ice', 'Regular ice', 'More ice']) {
        expect(within(iceGroup).getAllByText(option)).toHaveLength(1);
    }
    const sugarGroup = screen.getByRole('group', { name: 'Sugar Level' });
    for (const option of ['No sugar', 'Low', 'Medium', 'High']) {
        expect(within(sugarGroup).getAllByText(option)).toHaveLength(1);
    }

    fireEvent.click(screen.getByLabelText('Hot'));
    expect(iceGroup.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Close customization' }));

    const smoothieCard = screen.getByRole('heading', { name: 'Smoothie' }).closest('article');
    fireEvent.click(within(smoothieCard).getByRole('button', { name: '+ Add' }));
    expect(screen.getByRole('group', { name: 'Ice Preference' }).disabled).toBe(true);
    expect(screen.getByRole('group', { name: 'Temperature' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Close customization' }));

    const foodCard = screen.getByRole('heading', { name: 'Cookie' }).closest('article');
    fireEvent.click(within(foodCard).getByRole('button', { name: '+ Add' }));
    expect(screen.queryByRole('dialog', { name: 'Customize Your Drink' })).toBeNull();
    expect(screen.getAllByRole('heading', { name: 'Cookie' })).toHaveLength(2);
});
