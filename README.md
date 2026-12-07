# Cube

一个面向 Web、原生 Android、原生 iOS 和原生 Windows 的魔方工具库。目标是让每个可查证的型号都有配套教程、公式演示、互动练习、计时、本地成绩，以及从实物局面还原或拧到自定义目标的步骤。

[阅读完整开发计划与手机验收清单](docs/plan/roadmap.md)

**首个交付里程碑**　完成二阶、三阶和金字塔的 Web 审查版，直接引用 [DeepShawn/liquid-glass](https://github.com/DeepShawn/liquid-glass)。功能验收后合并到 `main`，发布 GitHub Pages 供 DeepShawn 审查。三个桌面或移动客户端均采用各平台的原生界面，并在安装包内提供离线核心功能。

## W1 · 三阶 Web 版本

练习台包含三维手势转层、撤销与重做、七阶段中文教学、双状态点色求解、实物与虚拟计时、本地排行榜和成绩导入导出。三阶求解在设备本地运行。二阶、金字塔及正式 Pages 审查发布列入 W2。

使用 Node.js 24，在仓库目录运行以下命令。组件子模块固定到 DeepShawn/liquid-glass 的具体提交。

```sh
git submodule update --init
npm ci
npm test
npm run dev
```

开发入口为终端显示地址的 `/Cube/`。运行 `npm run build` 生成可部署到 `/Cube/` 的 `dist/` 和单文件离线版 `portable/Cube-W1.html`。安装支持 JavaScript 的浏览器后即可打开单文件，成绩保存在当前浏览器的本地存储中。GitHub Actions 将两种构建一起上传为 `cube-web` 产物。
