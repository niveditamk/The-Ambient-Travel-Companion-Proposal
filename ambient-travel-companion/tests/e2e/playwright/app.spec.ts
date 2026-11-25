import { test, expect } from '@playwright/test';

const PORTAL_ROUTES = [
  '/',
  '/trips',
  '/register',
  '/monitoring',
  '/agents',
  '/hybrid-workflow',
  '/research-evaluation',
  '/risk-probability-analytics',
  '/recovery-plan-comparison',
  '/decisions',
  '/approvals',
  '/notifications',
  '/verification-dashboard',
  '/system',
  '/account',
];

test.describe('ATC Portal Full-Stack Authentication, Redesigned Pages & Responsive E2E', () => {
  test('redirects unauthenticated requests to /login, supports signup, login, visits all redesigned routes, approves, and blocks back-button after logout', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Visiting protected route unauthenticated redirects to /login + Midnight Navy theme active
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: /atc executive portal/i })).toBeVisible();
    await expect(page.getByTestId('travel-backdrop')).toBeAttached();
    const loginBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(loginBg).toBe('rgb(11, 18, 32)');

    // 2. User registration flow via /signup -> redirects back to /login?registered=1
    const signupEmail = `playwright-${Date.now()}@acme.com`;
    await page.getByRole('link', { name: /register an account/i }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await page.getByLabel(/full name/i).fill('Playwright User');
    await page.getByLabel(/email address/i).fill(signupEmail);
    await page.getByLabel(/^password$/i).fill('securePass99');
    await page.getByLabel(/confirm password/i).fill('securePass99');
    await page.getByRole('button', { name: /create account/i }).click();

    await expect(page).toHaveURL(/\/login\?registered=1$/);
    await expect(page.getByText(/registration complete/i)).toBeVisible();

    // 3. Invalid login shows server error cleanly
    await page.getByLabel(/email address/i).fill('approver@acme.com');
    await page.getByLabel(/^password$/i).fill('bad-password');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByText(/invalid email or password/i)).toBeVisible();

    // 4. Valid login with seeded Executive Approver redirects to dashboard
    await page.getByLabel(/^password$/i).fill('atc-approver-2026');
    await page.getByLabel(/remember me/i).check();
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.locator('header')).toBeVisible();

    // 5. Visit every redesigned page & verify clean rendering + consistent Midnight Navy theme
    for (const route of PORTAL_ROUTES) {
      await page.goto(route);
      await expect(page.locator('main')).toBeVisible();
      await expect(page.getByTestId('travel-backdrop')).toBeAttached();
    }

    // 6. Verify mobile viewport drawer & zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await page.getByRole('button', { name: /open navigation menu/i }).click();
    await expect(page.getByRole('complementary')).toBeVisible();
    await page.getByRole('button', { name: /close navigation menu/i }).click();
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    // 7. Reset desktop viewport, test Hybrid Workflow Center (Mode A & Mode B + Tabs), check Approval Center, then Sign Out via Sidebar
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/hybrid-workflow');
    await expect(page.getByText(/Hybrid Human-in-the-Loop & Automated Agentic Workflow/i)).toBeVisible();
    await page.getByRole('button', { name: /Mode B: Fully Automated/i }).click();
    await expect(page.getByText(/Switched operating mode to FULLY_AUTOMATED/i)).toBeVisible();
    await page.getByRole('button', { name: /Run Mode A/i }).click();
    await expect(page.getByText(/AWAITING_HUMAN/i).first()).toBeVisible();
    await page.getByRole('button', { name: /Travel Inventory Intelligence/i }).click();
    await expect(page.getByText(/Live & Sandbox Travel Inventory Intelligence/i)).toBeVisible();
    await page.getByRole('button', { name: /Productivity, Lead-Time, ML & Security/i }).click();
    await expect(page.getByText(/Measured Productivity & Lead-Time Gain Analysis/i)).toBeVisible();

    await page.goto('/research-evaluation');
    await expect(page.getByText(/Research Evaluation Center/i)).toBeVisible();
    await page.getByRole('button', { name: /Run Benchmark Experiment/i }).click();
    await expect(page.getByText(/completed across all 3 benchmark systems/i)).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Commitment History & Constraint Violations/i }).click();
    await expect(page.getByText(/Constraint Feasibility Validations/i)).toBeVisible();
    await page.getByRole('button', { name: /Experiment History & Export Reports/i }).click();
    await expect(page.getByRole('link', { name: /MD/i }).first()).toBeVisible();

    await page.goto('/approvals');
    await expect(page.getByText(/Executive Approver/i).first()).toBeVisible();

    await page.getByRole('complementary').getByRole('button', { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText(/you have been logged out securely/i)).toBeVisible();

    // 8. Browser back navigation or direct access to protected route after logout remains blocked on /login
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/approvals');
    await expect(page).toHaveURL(/\/login$/);

    expect(consoleErrors).toEqual([]);
  });
});
