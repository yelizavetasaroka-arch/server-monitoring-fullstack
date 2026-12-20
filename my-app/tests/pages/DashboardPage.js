import { BasePage } from "./BasePage.js";

export class DashboardPage extends BasePage {
  constructor(page) {
    super(page);

    this.shell = page.locator(".app-shell");
    this.roleBadge = page.locator(".user-role-badge");
    this.userEmail = page.locator(".user-email");

    this.metricsSection = page.locator(".dashboard-container");
    this.metricsTitle = page.locator(".dashboard-title");
    this.metricsTable = page.locator(".data-table");
    this.searchInput = page.locator("input.search-input");
    this.sortSelect = page.locator("select.sort-select");

    this.metricsTabButton = page.locator("button.nav-tab-btn", {
      hasText: "Метрики",
    });
    this.analyticsTabButton = page.locator("button.nav-tab-btn", {
      hasText: "Графики",
    });
    this.incidentsTabButton = page.locator("button.nav-tab-btn", {
      hasText: "Инциденты",
    });
    this.logoutButton = page.locator("button.btn-logout");

    // Форма добавления метрики (видна при role === 'admin')
    this.serverIdInput = page.locator('input[placeholder="ID Сервера"]');
    this.cpuInput = page.locator('input[placeholder="CPU %"]');
    this.ramInput = page.locator('input[placeholder="RAM %"]');
    this.diskInput = page.locator('input[placeholder="Диск %"]');
    this.networkInput = page.locator('input[placeholder="Kbps"]');
    this.addMetricButton = page.locator('button[type="submit"]', {
      hasText: "Добавить метрику",
    });
  }

  async waitForLoaded() {
    await this.metricsSection.waitFor({ state: "visible", timeout: 10000 });
  }

  async filterByServer(serverId) {
    await this.type(this.searchInput, serverId);
  }

  async openIncidentsTab() {
    await this.click(this.incidentsTabButton);
  }

  async openAnalyticsTab() {
    await this.click(this.analyticsTabButton);
  }

  async openMetricsTab() {
    await this.click(this.metricsTabButton);
  }

  async logout() {
    await this.click(this.logoutButton);
  }
}
