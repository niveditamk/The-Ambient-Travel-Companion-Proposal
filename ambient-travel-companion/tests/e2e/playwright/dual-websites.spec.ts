import { test, expect } from '@playwright/test';

const CUSTOMER_URL = 'http://127.0.0.1:5173';
const ADMIN_URL = 'http://127.0.0.1:5174';
const API_URL = 'http://127.0.0.1:3000';

test.describe('Dual-Website Independent Isolation & Full Customer/Admin E2E', () => {
  test('verifies public homepage, customer signup & sandbox booking, cross-portal 403 block, and admin sync', async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000);
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    const shotDir = process.env.ATC_SCREENSHOT_DIR;
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Public Customer Homepage at http://127.0.0.1:5173/
    await page.goto(`${CUSTOMER_URL}/`);
    await expect(page.getByText(/Your Journey, Intelligently Managed/i)).toBeVisible();
    await expect(page.getByText(/Admin Operations/i)).toHaveCount(0);
    const ivoryBg = await page.evaluate(() => {
      const container = document.querySelector('div.min-h-screen') || document.body;
      return getComputedStyle(container).backgroundColor;
    });
    expect(ivoryBg).toBe('rgb(255, 249, 241)');
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/customer-01-public-home.png`, fullPage: true });
    }

    // 2. Public Flight Search -> Live Sandbox Offers inline on Homepage
    await page.getByRole('button', { name: /Search Flights/i }).click();
    await expect(page.getByText(/Available Sandbox Offers/i)).toBeVisible({ timeout: 15_000 });
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/customer-02-flight-search.png`, fullPage: true });
    }

    // 3. Customer Registration (No role selector -> TRAVELLER automatically)
    const custEmail = `e2e-cust-${Date.now()}@example.com`;
    await page.goto(`${CUSTOMER_URL}/register`);
    await expect(page.locator('select')).toHaveCount(0);
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/customer-03-register.png`, fullPage: true });
    }
    await page.getByLabel(/Full Name/i).fill('Ananya Sharma');
    await page.getByLabel(/Email Address/i).fill(custEmail);
    await page.getByLabel(/^Password/i).fill('CustomerPass99!');
    await page.getByLabel(/Confirm Password/i).fill('CustomerPass99!');
    await page.getByRole('button', { name: /Create Account/i }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: /Welcome back, Ananya Sharma/i })).toBeVisible();

    // 4. Sandbox Booking Workflow on /flights
    await page.goto(`${CUSTOMER_URL}/flights`);
    await page.getByRole('button', { name: /Search Offers/i }).click();
    await expect(page.getByRole('button', { name: /Select Flight|Selected/i }).first()).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Select Flight|Selected/i }).first().click();
    await page.locator('input[type="checkbox"]').last().check();
    await page.getByRole('button', { name: /Confirm & Save Sandbox Booking/i }).click();
    await expect(page.getByText(/Booking Confirmed in Sandbox Mode/i)).toBeVisible({ timeout: 15_000 });

    // Customer Dashboard now displays upcoming flight & AI insights
    await page.goto(`${CUSTOMER_URL}/dashboard`);
    await expect(page.getByText(/AI Travel Companion Guidance/i)).toBeVisible();
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/customer-04-dashboard.png`, fullPage: true });
    }

    // Customer AI Assistant & Preferences
    await page.goto(`${CUSTOMER_URL}/assistant`);
    await page.getByRole('button', { name: /What is my next flight\?/i }).click();
    await expect(page.getByText(/ATC Travel Concierge/i).last()).toBeVisible({ timeout: 15_000 });
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/customer-05-assistant.png`, fullPage: true });
    }

    await page.goto(`${CUSTOMER_URL}/approvals`);
    await expect(page.getByRole('heading', { name: /Human Approval Centre/i })).toBeVisible();
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/customer-06-approvals.png`, fullPage: true });
    }

    await page.goto(`${CUSTOMER_URL}/preferences`);
    await page.getByRole('button', { name: /Automated Monitoring Mode/i }).click();
    await expect(page.getByText(/AUTOMATED/i).first()).toBeVisible();

    // 5. Cross-Site Isolation: Customer token blocked from Admin Website & Admin API
    const custToken = await page.evaluate(() => localStorage.getItem('atc_customer_token'));
    expect(custToken).toBeTruthy();
    const adminApiCheck = await request.get(`${API_URL}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${custToken}`, 'X-ATC-Portal': 'admin' },
    });
    expect([401, 403]).toContain(adminApiCheck.status());

    await page.goto(`${ADMIN_URL}/dashboard`);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText(/Create account|Register/i)).toHaveCount(0);

    // Attempting customer credentials on Admin Login fails with HTTP 403 block
    await page.getByLabel(/Email Address/i).fill(custEmail);
    await page.getByLabel(/^Password$/i).fill('CustomerPass99!');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page.getByRole('alert')).toBeVisible({ timeout: 10_000 });
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/admin-01-login-blocked.png`, fullPage: true });
    }

    // 6. Admin Staff Login on http://127.0.0.1:5174/login -> Admin Operations Portal
    await page.getByLabel(/Email Address/i).fill('admin@acme.com');
    await page.getByLabel(/^Password$/i).fill('atc-admin-2026');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/admin-02-dashboard.png`, fullPage: true });
    }

    // Admin sees newly registered Customer & Booking across websites
    await page.goto(`${ADMIN_URL}/customers`);
    await expect(page.getByText(custEmail).first()).toBeVisible({ timeout: 15_000 });
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/admin-03-customers-bookings.png`, fullPage: true });
    }

    await page.goto(`${ADMIN_URL}/evaluation`);
    await expect(page.getByText(/Research/i).first()).toBeVisible({ timeout: 15_000 });
    if (shotDir) {
      await page.screenshot({ path: `${shotDir}/admin-04-evaluation.png`, fullPage: true });
    }

    // Admin Logout blocks browser back navigation
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);

    // Customer Logout blocks browser back navigation
    await page.goto(`${CUSTOMER_URL}/dashboard`);
    await page.getByRole('button', { name: /Ananya Sharma/i }).click();
    await page.getByRole('button', { name: /^Logout$/i }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goBack();
    await expect(page).toHaveURL(/\/login/);

    expect(consoleErrors).toEqual([]);
  });
});
