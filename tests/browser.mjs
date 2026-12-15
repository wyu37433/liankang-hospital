import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
const watch = (p) => {
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
};
watch(page);
const click = (t, p = page) => p.getByText(t, { exact: true }).first().click();
const see = (t, p = page) => p.getByText(t, { exact: false }).first().waitFor();
const close = () => page.keyboard.press("Escape");
try {
  await page.goto(process.env.URL || "http://localhost:3000");
  await click("皮肤科", page.locator(".filters"));
  await see("李婉清");
  await click("立即问诊");
  await page.locator("textarea").fill("这是一条测试消息");
  await click("发起问诊");
  await page.getByRole("link", {name:/打开医生端/}).waitFor();
  await click("授权资料");
  await page.locator("dialog .outline").first().click();
  await page.locator(".talk-info summary").waitFor();
  const [doc] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("link",{name:/打开医生端/}).click(),
  ]);
  watch(doc);
  await click("接诊", doc);
  await doc.locator(".talk-info summary").waitFor();
  await doc.locator(".composer textarea").fill("已收到测试消息");
  await click("发送", doc);
  await page.locator(".talk-log").getByText("已收到测试消息").waitFor();
  await click("新增报告", doc);
  await doc.fill("input[name=title]", "测试报告");
  await doc.fill("textarea", "仅作演示");
  await click("确认存证", doc);
  await see("报告已生成", doc);
  await click("结诊归档", doc);
  await doc.locator("textarea").first().fill("测试小结");
  await doc.locator("textarea").last().fill("测试处方");
  await click("确认结诊", doc);
  await see("病历已归档", doc);
  await doc.close();
  await click("查看病历存证");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByText("导出含个人信息").click(),
  ]);
  assert.match(download.suggestedFilename(), /^record-.*json$/);
  await click("验证存证");
  await see("验证通过");
  await see("对话记录摘要一致");
  await close();
  console.log("chat + record verified");
  await page.locator("nav").getByText("预约挂号").click();
  await page.locator(".doctor .outline").first().click();
  await click("10:30");
  await page.locator("dialog .btn").click();
  await click("去缴费");
  await click("确认模拟支付");
  await see("缴费成功");
  await click("取消预约");
  await click("确认取消");
  await see("已退款");
  console.log("booking + refund verified");
  await page.setViewportSize({ width: 375, height: 830 });
  await click("便民服务");
  await click("就诊人管理");
  await click("添加就诊人");
  await page.fill("input[name=name]", "测试家人");
  await click("保存");
  await see("测试家人");
  await click("便民服务");
  await click("体检预约");
  await click("预约");
  await click("提交并去缴费");
  await see("基础体检");
  await click("便民服务");
  await click("电子处方");
  await page.locator(".entry").first().click();
  await click("申请取药");
  await click("提交申请");
  await see("已提交申请");
  for (const w of [320, 390, 768, 980, 1140, 1440]) {
    await page.setViewportSize({ width: w, height: 830 });
    for (const path of [
      "首页",
      "我的预约",
      "便民服务",
      "联盟链存证",
      "消息中心",
      "我的问诊",
      "在线问诊",
    ]) {
      await page.evaluate((p) => (location.hash = p), path);
      await page.waitForTimeout(100);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        path + " " + w,
      );
    }
  }
  assert.deepEqual(errors, []);
  console.log("services + responsive verified");
} catch (e) {
  console.log(errors, await page.locator("body").innerText());
  throw e;
} finally {
  await browser.close();
}
