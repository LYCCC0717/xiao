# Our Little World

第一次使用时，在仓库根目录打开终端。安装 Node.js 22 或更新的 LTS、Git for Windows、Python 和 FFmpeg，然后运行：

~~~powershell
npm install
npx playwright install chromium
python -m pip install fonttools brotli
winget install ffmpeg
~~~

安装后重开终端，用 node、git、python 和 ffmpeg 的版本命令确认能运行。首次构建需要以下 OFL 字体源，下载后放进仓库内的 .build-tools/font-source；网站运行时不访问 Google：

| Google Fonts 官方目录 | 下载文件及本地文件名 |
| --- | --- |
| [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc) | 可变 TTF → noto.ttf；OFL.txt → noto-OFL.txt |
| [Playfair Display](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | 常规可变 TTF → playfair.ttf；斜体可变 TTF → playfair-italic.ttf；OFL.txt → playfair-OFL.txt |
| [Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng) | 常规 TTF → mashan.ttf；OFL.txt → mashan-OFL.txt |

1. 加照片：在 private/photos-raw 内按“年份-月份 空格 城市”建文件夹，把原片放进去。精选图的文件名前加 ★。在 private/data.js 对应条目里用原始相对路径引用照片。
2. 加小事或信件：编辑 private/data.js 的 things 或 letters。信件编号不要重复；修改界面文案用 private/copy.js。
3. 加歌：原音频和封面放进 private/music-raw，并在 playlist 写上文件名、标题和演唱者。
4. 双击预览网站.bat。浏览器只打开本机副本，输入窗口显示的测试密码；预览文件存在 .preview，关闭窗口停止。
5. 确认内容后双击更新网站.bat，输入两次自己的六位密码，查看文件统计，再选 Y 发布。选 N 会保留产物，不提交。改密码时输入新密码，确认更换后，之前记住本站的设备需要重新解锁。

出错先看窗口里停在哪一步。数据问题会列出文件和字段，可以先运行 node tools/validate.mjs 检查。HEIC 无法读取时，先在本机把这张图另存为 JPEG，再按需要更新引用。Git 报冲突、网络错误或远端更新时，先处理原因；脚本不会自动拉取或强推。只用 HTTPS 正式地址或 localhost 预览。

六位数字只有一百万种组合；知道站点地址的人可能下载加密文件并在本地试密码。迭代能减慢猜测，不能消除风险。照片和音频处理后使用匿名文件名，静态主机仍然可以直接提供被知道地址的媒体文件。字体子集也可能暴露一些用到的字。不要把私有目录、原片、密码或截图上传。

在微信里，可能需要每次输密码；分享图可长按保存。微信提示非官方网页、拦截或不能安装到桌面时，复制链接到系统浏览器打开。
