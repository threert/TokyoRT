// The player opens the unrestricted project. Never pass an asset pack or a preview boundary.
import { appFunnel, type AppLinks, type Copy } from "@threert/demo-kit";

const project: AppLinks = { open: "threert://github.com/threert/TokyoRT", download: "https://threert.dev/download/", testflight: "https://testflight.apple.com/join/txC8NUBS", testflightApp: "https://apps.apple.com/app/testflight/id899247664" };
const copy: Partial<Copy> = { macNote: "Free. Ray tracing needs an M3 or later.", windowsNote: "Free preview. Needs a GPU with DirectX 12 ray tracing.", androidNote: "ThreeRT for Android is a preview." };
const chinese: Partial<Copy> = {
  macNote: "可免费下载。光线追踪需要 M3 或更新的芯片。",
  windowsNote: "免费预览版。需要支持 DirectX 12 光线追踪的显卡。",
  androidNote: "Android 客户端目前为预览版。",
  iosNote: "已安装 ThreeRT 可以直接打开本作品。",
  otherNote: "在支持的设备上安装客户端后打开 TokyoRT。",
  missed: "没有打开？请先安装 ThreeRT，然后再试一次。",
  iosMissed: "没有打开？请先在 TestFlight 安装 ThreeRT。"
};
/** Keep the platform detection, launch fallback and installation state in demo-kit. */
export function ways(zh: boolean, key: string) {
  const app = { ...project, open: project.open + "/open/threert/tokyo/" + key };
  const root = appFunnel({ app, copy: zh ? chinese : copy, storage: "tokyort" });
  if (zh) {
    root.querySelectorAll<HTMLAnchorElement>("a.dk-btn").forEach(a => {
      a.textContent = a.href === app.open ? "在 ThreeRT 中打开" : "下载 ThreeRT";
    });
    root.querySelectorAll<HTMLAnchorElement>(".dk-steps a").forEach(a => {
      const [title, note, action] = a.href === app.open ? ["打开东京", "在 ThreeRT 中体验", "打开"]
        : a.href === app.testflight ? ["加入 ThreeRT 测试", "然后在 TestFlight 安装", "加入"]
        : ["安装 TestFlight", "Apple 的免费测试应用", "获取"];
      a.querySelector("b")!.textContent = title;
      a.querySelector("em")!.textContent = note;
      a.querySelector("i")!.textContent = action;
    });
  }
  return root;
}
