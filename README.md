# 俄语构词词典

[打开网页版](https://csyingui.github.io/russian-words/)

词典可以按课次、俄语、中文或词素查找。点击词头播放发音，点击词素查看相关词，用「返回原词」回到上一张词卡。名词和动词卡片可以展开看带重音的变格、变位和动词例句。

## 数词

[打开 1–40 数词对照表](https://csyingui.github.io/russian-words/?unit=A6#view=dict)。在「词典 → 数词」里可以分看数量数词、顺序数词，也可以并排比较。默认显示第一格和第二格，点数字展开六格、性和数的区别及例句。搜索支持 `23`、`第二十三`、`двадцати трех` 等写法。

在首页选择「词汇总表 · 数词」，再选「数词第二格」或「数词变格」练习。听音辨词仅使用已有录音的词条。

数词由 `numerals.js` 在原词表完成构词分析后补入，保留旧词条的发音索引和学习记录。修改词形后可运行 `node --test tests/numerals.test.cjs`。规则参考 [Грамота 的数词用法](https://gramota.ru/biblioteka/spravochniki/pismovnik/kak-pravilno-upotreblyat-chislitelnye)、[复合数量数词的第四格](https://gramota.ru/spravka/vopros/295320) 和 [russky.info 的数词变格表](https://russky.info/grammar/numerals)。

## 手机安装

- iPhone 用 Safari 打开，点「分享」→「添加到主屏幕」。
- Android 用 Chrome 打开，在菜单里选「安装应用」或「添加到主屏幕」。

首次打开会下载离线词典和发音包。随后可以离线查词和播放音频。联网重新打开时可获取新版本。

## 源码与许可

`index.html` 包含页面源码和词表，`word-audio/` 中是预生成发音，`dictionary-sw.js` 管理离线缓存。本项目可部署在其他静态网站服务上，保留目录结构即可。

- 页面代码使用 [MIT 许可证](LICENSE)。
- 补充的词形参考 [OpenRussian](https://en.openrussian.org/dictionary-data) 和 [维基词典重音数据](https://github.com/eugenysilin/russian-ukrainian-stress-data)，这些衍生词形数据按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 提供。
- 新版音频使用 [Silero V5 CIS Base](https://github.com/snakers4/silero-models#v5-cis-base-models) 的俄语女声生成，逐词传入词典的重音。模型采用 [MIT 许可证](https://github.com/snakers4/silero-models/blob/master/LICENSE_CIS)。
