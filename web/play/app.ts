// The player opens the unrestricted project. Never pass an asset pack or a preview boundary.
import { appFunnel, type AppLinks, type Copy } from "@threert/demo-kit";

const project: AppLinks = { open: "threert://github.com/threert/TokyoRT", download: "https://threert.dev/download/", testflight: "https://testflight.apple.com/join/txC8NUBS", testflightApp: "https://apps.apple.com/app/testflight/id899247664" };
const copy: Partial<Copy> = { macNote: "Free. Ray tracing needs an M3 or later.", windowsNote: "Free preview. Needs a GPU with DirectX 12 ray tracing.", androidNote: "ThreeRT for Android is a preview." };
const chinese: Partial<Copy> = {
  macNote: "可免费下载。请在下载页查看光线追踪的硬件要求。",
  windowsNote: "免费预览版。请在下载页查看光线追踪的硬件要求。",
  androidNote: "ThreeRT 客户端目前为预览版。",
  iosNote: "已安装 ThreeRT 可以直接打开本作品。",
  otherNote: "在支持的设备上安装客户端后打开 TokyoRT。",
  missed: "没有打开？请先安装 ThreeRT，然后再试一次。",
  iosMissed: "没有打开？请先按上面的步骤安装 ThreeRT。"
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
        : a.href === app.testflight ? ["加入 ThreeRT 测试", "加入后安装测试版", "加入"]
        : ["安装测试应用", "用于获取免费测试版", "获取"];
      a.querySelector("b")!.textContent = title;
      a.querySelector("em")!.textContent = note;
      a.querySelector("i")!.textContent = action;
    });
  }
  // The kit can offer downloads alone. Keep the exact view reachable for
  // anyone whose browser has a registered handler for this link.
  if (!root.querySelector('a[href^="threert:"]')) {
    const open = document.createElement("a");
    open.href = app.open;
    open.className = "dk-btn";
    open.textContent = zh ? "在 ThreeRT 中打开" : "Open in ThreeRT";
    (root.querySelector(".dk-cta") ?? root).append(open);
  }
  return root;
}
