export class BasePage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page;
  }

  async open(path = "/") {
    await this.page.goto(path, { waitUntil: "domcontentloaded" });
  }

  async type(locator, text) {
    await locator.waitFor({ state: "visible" });
    await locator.fill("");
    await locator.fill(text);
  }

  async click(locator) {
    await locator.waitFor({ state: "visible" });
    await locator.click();
  }

  async getText(locator) {
    await locator.waitFor({ state: "visible" });
    return (await locator.textContent())?.trim() || "";
  }

  async isVisible(locator) {
    return locator.isVisible();
  }
}
