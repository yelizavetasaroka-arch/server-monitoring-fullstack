import { BasePage } from "./BasePage.js";

export class LoginPage extends BasePage {
  constructor(page) {
    super(page);

    this.emailInput = page.locator('input[type="email"].login-input');
    this.passwordInput = page
      .locator('input[type="password"].login-input')
      .first();
    this.confirmPasswordInput = page
      .locator('input[type="password"].login-input')
      .nth(1);

    this.submitButton = page.locator("button.login-button");
    this.toggleModeButton = page.locator("button.login-toggle-btn");

    this.errorMessage = page.locator(".login-error");
    this.successMessage = page.locator(".login-success");
    this.title = page.locator(".login-title");
  }

  async goto() {
    await this.open("/");
  }

  async login(email, password) {
    await this.type(this.emailInput, email);
    await this.type(this.passwordInput, password);
    await this.click(this.submitButton);
  }

  async switchToRegister() {
    await this.click(this.toggleModeButton);
    await this.confirmPasswordInput.waitFor({ state: "visible" });
  }

  async register(email, password, confirmPassword = password) {
    await this.switchToRegister();
    await this.type(this.emailInput, email);
    await this.type(this.passwordInput, password);
    await this.type(this.confirmPasswordInput, confirmPassword);
    await this.click(this.submitButton);
  }

  async submitEmpty() {
    await this.click(this.submitButton);
  }

  async getErrorText() {
    return this.getText(this.errorMessage);
  }
}
