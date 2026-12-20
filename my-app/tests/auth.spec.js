import { test, expect } from "@playwright/test";
import { LoginPage } from "./pages/LoginPage.js";
import { DashboardPage } from "./pages/DashboardPage.js";

const ADMIN_EMAIL = process.env.TEST_EMAIL || "admin@example.com";
const ADMIN_PASSWORD = process.env.TEST_PASSWORD || "AdminPass123!";
const USE_REAL_API = process.env.USE_REAL_API === "1";

test.describe("ЛР №4: Автоматизированное тестирование server-monitoring-docker", () => {
  test.beforeEach(async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "domcontentloaded" });
  });

  // 1. Позитивный сценарий
  test("Позитивный: вход администратора и отображение дашборда метрик", async ({
    page,
  }) => {
    if (!USE_REAL_API) {
      await page.route("**/auth/login", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            token: "real-shape-mock-jwt",
            user: { email: ADMIN_EMAIL, role: "admin" },
          }),
        });
      });

      await page.route("**/metrics**", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: [
              {
                id: 1,
                serverId: "srv-db-01",
                cpuUsagePercent: 91.5,
                ramUsagePercent: 84.0,
                diskUsagePercent: 60.2,
                networkTrafficKbps: 3400,
                createdAt: new Date().toISOString(),
              },
            ],
          }),
        });
      });
    }

    const loginPage = new LoginPage(page);
    const dashboardPage = new DashboardPage(page);

    await loginPage.login(ADMIN_EMAIL, ADMIN_PASSWORD);

    await dashboardPage.waitForLoaded();
    await expect(dashboardPage.metricsTitle).toContainText("Метрики серверов");
    await expect(page.locator(".user-role-badge")).toContainText(
      "Администратор",
    );
    await expect(dashboardPage.serverIdInput).toBeVisible();
    await expect(dashboardPage.logoutButton).toBeVisible();
  });

  // 2. Негативный сценарий №1: неверный пароль
  test("Негативный 1: вход с неверным паролем показывает ошибку", async ({
    page,
  }) => {
    if (!USE_REAL_API) {
      await page.route("**/auth/login", async (route) => {
        await route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Неверный email или пароль",
          }),
        });
      });
    }

    const loginPage = new LoginPage(page);
    await loginPage.login(ADMIN_EMAIL, "WrongPass999!");

    await expect(loginPage.errorMessage).toBeVisible();
    await expect(loginPage.errorMessage).toContainText(
      "Неверный email или пароль",
    );
    await expect(loginPage.submitButton).toBeVisible();
  });

  // 3. Негативный сценарий №2: пустые поля
  test("Негативный 2: отправка пустой формы не авторизует пользователя", async ({
    page,
  }) => {
    const loginPage = new LoginPage(page);

    await loginPage.submitEmpty();

    const isEmailInvalid = await loginPage.emailInput.evaluate(
      (el) => !el.checkValidity(),
    );
    expect(isEmailInvalid).toBe(true);
    await expect(loginPage.submitButton).toBeVisible();
  });

  // 4. Негативный сценарий №3: несовпадение паролей при регистрации
  test("Негативный 3: регистрация с разными паролями показывает ошибку", async ({
    page,
  }) => {
    const loginPage = new LoginPage(page);

    await loginPage.register(
      "user4@example.com",
      "UserPass123!",
      "DifferentPass123!",
    );

    await expect(loginPage.errorMessage).toBeVisible();
    await expect(loginPage.errorMessage).toHaveText("Пароли не совпадают");
  });
});
